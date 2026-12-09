/**
 * Helpers for the Reassign Day workflow: selects tasks due on a target date
 * (respecting confidentiality) and ranks replacement candidates.
 */
import { rankCandidatesForTask, CandidateSuggestion, RebalanceMemberInput } from './rebalancer';

export interface DayReassignmentTaskInput {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string | Date;
  estimatedHours?: number | null;
  teamId?: string;
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string; profileImage?: string | null } | null;
  isConfidential?: boolean | null;
  isRollover?: boolean | null;
  isRecurring?: boolean | null;
  recurringTemplateId?: string | null;
  isProjectedRecurring?: boolean | null;
  collaborators?: Array<{
    id?: string;
    userId: string;
    status?: string;
  }>;
  requiredSkills?: Array<{
    skillId?: string;
    skill?: { id: string; name: string };
  }>;
}

export interface SelectedDayReassignmentTasks<T extends DayReassignmentTaskInput = DayReassignmentTaskInput> {
  assigned: T[];
  collaborating: T[];
  confidentialCount: number;
}

export interface DayReassignmentSuggestionItem {
  taskId: string;
  role: 'ASSIGNEE' | 'COLLABORATOR';
  suggestedToUserId: string | null;
  suggestedToUserName: string | null;
  candidateSuggestions: CandidateSuggestion[];
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

/**
 * Formats a Date or date string into a YYYY-MM-DD local calendar date string.
 * If already a plain YYYY-MM-DD string, returns it directly.
 */
export function toLocalDateKey(val: string | Date | null | undefined): string {
  if (!val) return '';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return '';
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '';
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

/**
 * Selects all reassignable tasks for a specific user and target calendar day (`dateKey`).
 * - Includes incomplete assigned tasks due on `dateKey`.
 * - Includes overdue / rollover tasks ONLY when `dateKey === todayKey`.
 * - Includes concrete recurring instances due on `dateKey`, excluding virtual projected occurrences.
 * - Includes tasks where `userId` is an active collaborator (not COMPLETE) into `collaborating`.
 * - Excludes confidential tasks from both arrays and counts them in `confidentialCount`.
 */
export function selectTasksForDayReassignment<T extends DayReassignmentTaskInput>({
  tasks,
  userId,
  dateKey,
  todayKey = toLocalDateKey(new Date()),
}: {
  tasks: T[];
  userId: string;
  dateKey: string;
  todayKey?: string;
}): SelectedDayReassignmentTasks<T> {
  const assigned: T[] = [];
  const collaborating: T[] = [];
  let confidentialCount = 0;

  const isTargetToday = dateKey === todayKey;

  for (const task of tasks) {
    if (!task || task.status === 'COMPLETE') continue;
    if (task.isProjectedRecurring) continue;

    const taskDateKey = toLocalDateKey(task.dueDate);
    if (!taskDateKey) continue;

    const isDueOnTargetDay = taskDateKey === dateKey;
    const isOverdueOrRolloverForToday =
      isTargetToday && (Boolean(task.isRollover) || taskDateKey < todayKey);

    if (!isDueOnTargetDay && !isOverdueOrRolloverForToday) {
      continue;
    }

    const isPrimaryAssignee = task.assignedToId === userId;
    const collabEntry = (task.collaborators || []).find((c) => c.userId === userId);
    const isActiveCollaborator =
      !isPrimaryAssignee && Boolean(collabEntry && collabEntry.status !== 'COMPLETE');

    if (!isPrimaryAssignee && !isActiveCollaborator) {
      continue;
    }

    if (task.isConfidential) {
      confidentialCount += 1;
      continue;
    }

    if (isPrimaryAssignee) {
      assigned.push(task);
    } else if (isActiveCollaborator) {
      collaborating.push(task);
    }
  }

  return {
    assigned,
    collaborating,
    confidentialCount,
  };
}

/**
 * Computes smart recipient suggestions for a list of tasks being reassigned away from `excludeUserId`.
 * Updates running allocations as each task is matched so capacity is distributed across eligible team members.
 */
export function suggestRecipients({
  tasks,
  members,
  excludeUserId,
  skillsEnabled = true,
}: {
  tasks: Array<DayReassignmentTaskInput & { role: 'ASSIGNEE' | 'COLLABORATOR' }>;
  members: RebalanceMemberInput[];
  excludeUserId: string;
  skillsEnabled?: boolean;
}): DayReassignmentSuggestionItem[] {
  const workingMembers = members
    .filter((m) => m.userId !== excludeUserId)
    .map((m) => ({
      ...m,
      currentAllocated: m.allocatedHours,
    }));

  // Order tasks by priority (URGENT first), then by due date ascending
  const orderedTasks = [...tasks].sort((a, b) => {
    const pDiff = (PRIORITY_WEIGHTS[b.priority] || 2) - (PRIORITY_WEIGHTS[a.priority] || 2);
    if (pDiff !== 0) return pDiff;
    const dA = new Date(a.dueDate).getTime() || 0;
    const dB = new Date(b.dueDate).getTime() || 0;
    return dA - dB;
  });

  const resultByTaskId = new Map<string, DayReassignmentSuggestionItem>();

  for (const task of orderedTasks) {
    const taskHours =
      typeof task.estimatedHours === 'number' && task.estimatedHours > 0
        ? task.estimatedHours
        : 0.5;

    // For COLLABORATOR tasks, exclude members who are already the primary assignee or an existing collaborator
    const existingCollabUserIds = new Set(
      (task.collaborators || []).map((c) => c.userId)
    );

    const eligiblePool =
      task.role === 'COLLABORATOR'
        ? workingMembers.filter(
            (m) => m.userId !== task.assignedToId && !existingCollabUserIds.has(m.userId)
          )
        : workingMembers;

    const ranked = rankCandidatesForTask({
      task: {
        estimatedHours: taskHours,
        requiredSkills: task.requiredSkills,
      },
      members: eligiblePool,
      skillsEnabled,
    });

    // Pick top candidate who is not on leave and has positive available hours
    const topPick = ranked.find((c) => !c.isOnLeave && c.availableHours > 0) || null;

    if (topPick) {
      const targetMember = workingMembers.find((m) => m.userId === topPick.userId);
      if (targetMember) {
        targetMember.currentAllocated =
          Math.round((targetMember.currentAllocated + taskHours) * 10) / 10;
      }
    }

    resultByTaskId.set(task.id, {
      taskId: task.id,
      role: task.role,
      suggestedToUserId: topPick ? topPick.userId : null,
      suggestedToUserName: topPick ? topPick.userName : null,
      candidateSuggestions: ranked,
    });
  }

  return tasks.map(
    (t) =>
      resultByTaskId.get(t.id) || {
        taskId: t.id,
        role: t.role,
        suggestedToUserId: null,
        suggestedToUserName: null,
        candidateSuggestions: [],
      }
  );
}
