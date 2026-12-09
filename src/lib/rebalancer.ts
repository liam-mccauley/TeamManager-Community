/**
 * Smart Rebalancer engine: ranks candidate assignees by skills and capacity
 * and proposes intraday task transfers to relieve overloaded team members.
 */
export interface RebalanceMemberInput {
  userId: string;
  userName: string;
  availableHours: number;
  allocatedHours: number;
  isOnLeave: boolean;
  skillIds: string[];
}

export interface RebalanceTaskInput {
  id: string;
  title: string;
  priority: string;
  status: string;
  estimatedHours: number;
  assignedToId?: string | null;
  isConfidential?: boolean;
  isProjectedRecurring?: boolean;
  requiredSkills?: Array<{
    skillId?: string;
    skill?: { id: string; name: string };
  }>;
  blockedBy?: Array<{
    dependsOn?: { status: string } | null;
  }>;
  collaborators?: Array<{
    userId?: string;
  }>;
}

export interface ProposedTaskMove {
  taskId: string;
  taskTitle: string;
  priority: string;
  estimatedHours: number;
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  matchedSkills: string[];
}

export interface MemberCapacityResult {
  userId: string;
  userName: string;
  availableHours: number;
  beforeHours: number;
  afterHours: number;
  beforePercent: number;
  afterPercent: number;
}

export interface CandidateSuggestion {
  userId: string;
  userName: string;
  availableHours: number;
  currentAllocated: number;
  projectedAllocated: number;
  projectedPercent: number;
  hasAllSkills: boolean;
  missingSkills: string[];
  matchedSkills: string[];
  isOnLeave?: boolean;
  score: number;
}

export interface RebalanceTaskItem {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string;
  estimatedHours: number;
  teamId: string;
  teamName: string;
  assignedToId?: string | null;
  assignedToName?: string | null;
  assignedToProfileImage?: string | null;
  assignedToPercent?: number;
  isOverloadedAssignee: boolean;
  isUnallocated: boolean;
  requiredSkills: Array<{ id: string; name: string }>;
  suggestedMove?: {
    toUserId: string;
    toUserName: string;
    reason: string;
  } | null;
  candidateSuggestions: CandidateSuggestion[];
}

export interface AvailableTeamMember {
  id: string;
  name: string;
  profileImage?: string | null;
}

export interface AvailableTeamOption {
  id: string;
  name: string;
  members: AvailableTeamMember[];
}

export interface RebalancePlanResult {
  moves: ProposedTaskMove[];
  memberCapacities: MemberCapacityResult[];
  summary: {
    overloadedBeforeCount: number;
    overloadedAfterCount: number;
    totalMovedHours: number;
  };
  tasks?: RebalanceTaskItem[];
  availableTeams?: AvailableTeamOption[];
}

export interface ComputeRebalanceParams {
  members: RebalanceMemberInput[];
  tasks: RebalanceTaskInput[];
  skillsEnabled?: boolean;
  overloadThreshold?: number; // e.g. 95%
  targetCeilingPercent?: number; // e.g. 85%
}

/**
 * Access control helper for Smart Rebalancer:
 * Only management roles, explicit team manager, or users with canReallocateTasks permission
 */
export function canUseSmartRebalancer(
  actor: { id?: string; role?: string; canReallocateTasks?: boolean; ledTeamIds?: string[]; isTeamLeader?: boolean } | null | undefined,
  team: { id?: string; managerId?: string | null; leaderIds?: string[]; members?: Array<{ userId?: string; isLeader?: boolean }> } | null | undefined
): boolean {
  if (!actor?.id || !team?.id) return false;
  if (['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'MANAGER'].includes(actor.role || '')) {
    return true;
  }
  if (Boolean(actor.canReallocateTasks)) {
    return true;
  }
  if (actor.ledTeamIds && actor.ledTeamIds.includes(team.id)) {
    return true;
  }
  if (team.leaderIds && team.leaderIds.includes(actor.id)) {
    return true;
  }
  if (Array.isArray(team.members) && team.members.some((m) => m.userId === actor.id && m.isLeader)) {
    return true;
  }
  if (team.managerId && team.managerId === actor.id) {
    return true;
  }
  return false;
}

const PRIORITY_WEIGHTS: Record<string, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
};

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function calculatePercent(allocated: number, available: number): number {
  if (!available || available <= 0) return 0;
  return Math.round((allocated / available) * 100);
}

/**
 * Evaluates and ranks team members for a given task based on skill requirements,
 * shift capacity, leave status, and projected utilisation.
 */
export function rankCandidatesForTask({
  task,
  members,
  skillsEnabled = true,
}: {
  task: {
    estimatedHours: number;
    requiredSkills?: Array<{ skillId?: string; skill?: { id: string; name: string } }>;
  };
  members: Array<{
    userId: string;
    userName: string;
    availableHours: number;
    currentAllocated: number;
    isOnLeave: boolean;
    skillIds: string[];
  }>;
  skillsEnabled?: boolean;
}): CandidateSuggestion[] {
  const taskHours = task.estimatedHours || 0.5;
  const reqSkillMap = new Map<string, string>();
  if (skillsEnabled && task.requiredSkills) {
    for (const rs of task.requiredSkills) {
      const id = rs.skillId || rs.skill?.id;
      const name = rs.skill?.name || id;
      if (id && name) reqSkillMap.set(id, name);
    }
  }

  return members.map((m) => {
    const matchedSkills: string[] = [];
    const missingSkills: string[] = [];

    for (const [skId, skName] of reqSkillMap.entries()) {
      if (m.skillIds.includes(skId)) {
        matchedSkills.push(skName);
      } else {
        missingSkills.push(skName);
      }
    }

    const hasAllSkills = missingSkills.length === 0;
    const projectedAllocated = Math.round((m.currentAllocated + taskHours) * 10) / 10;
    const projectedPercent = m.availableHours > 0 ? Math.round((projectedAllocated / m.availableHours) * 100) : 0;

    let score = 0;
    if (m.isOnLeave) {
      score -= 1000;
    } else if (m.availableHours <= 0) {
      score -= 500;
    } else {
      if (hasAllSkills) score += 100;
      else score -= missingSkills.length * 30;

      const remainingRunway = Math.max(0, m.availableHours - projectedAllocated);
      score += remainingRunway * 10;

      if (projectedPercent <= 85) score += 50;
      else if (projectedPercent > 95) score -= 150;
    }

    return {
      userId: m.userId,
      userName: m.userName,
      availableHours: m.availableHours,
      currentAllocated: m.currentAllocated,
      projectedAllocated,
      projectedPercent,
      hasAllSkills,
      missingSkills,
      matchedSkills,
      isOnLeave: m.isOnLeave,
      score,
    };
  }).sort((a, b) => b.score - a.score);
}

/**
 * Core optimisation algorithm for intraday workload rebalancing
 */
export function computeWorkloadRebalancePlan({
  members,
  tasks,
  skillsEnabled = true,
  overloadThreshold = 95,
  targetCeilingPercent = 85,
}: ComputeRebalanceParams): RebalancePlanResult {
  // Working state for member capacities
  const workingMembers = members.map((m) => ({
    ...m,
    currentAllocated: m.allocatedHours,
    initialAllocated: m.allocatedHours,
    initialPercent: calculatePercent(m.allocatedHours, m.availableHours),
  }));

  const memberMap = new Map(workingMembers.map((m) => [m.userId, m]));
  const moves: ProposedTaskMove[] = [];

  // Group eligible tasks by assigned user
  const eligibleTasksByMember = new Map<string, RebalanceTaskInput[]>();

  for (const t of tasks) {
    if (!t.assignedToId || !memberMap.has(t.assignedToId)) continue;
    // Must be NOT_STARTED
    if (t.status !== 'NOT_STARTED') continue;
    // Must not be confidential
    if (t.isConfidential) continue;
    // Must not be virtual projected recurring
    if (t.isProjectedRecurring) continue;
    // Must not have multi-user collaboration
    if (t.collaborators && t.collaborators.length > 0) continue;
    // Must not have incomplete blockers
    if (t.blockedBy && t.blockedBy.some((b) => b.dependsOn && b.dependsOn.status !== 'COMPLETE')) continue;

    const list = eligibleTasksByMember.get(t.assignedToId) || [];
    list.push(t);
    eligibleTasksByMember.set(t.assignedToId, list);
  }

  // Identify overloaded members (> overloadThreshold)
  const overloadedMembers = workingMembers
    .filter((m) => m.availableHours > 0 && m.initialPercent > overloadThreshold)
    .sort((a, b) => b.initialPercent - a.initialPercent);

  for (const overloaded of overloadedMembers) {
    const candidateTasks = eligibleTasksByMember.get(overloaded.userId) || [];
    // Sort candidate tasks: lowest priority first (LOW -> MEDIUM -> HIGH -> URGENT),
    // then largest duration descending to bring down overload in fewest moves
    candidateTasks.sort((a, b) => {
      const pDiff = (PRIORITY_WEIGHTS[a.priority] || 2) - (PRIORITY_WEIGHTS[b.priority] || 2);
      if (pDiff !== 0) return pDiff;
      return (b.estimatedHours || 0.5) - (a.estimatedHours || 0.5);
    });

    for (const task of candidateTasks) {
      // Check if source member is already below or at threshold
      const currentSourcePercent = calculatePercent(overloaded.currentAllocated, overloaded.availableHours);
      if (currentSourcePercent <= overloadThreshold) {
        break; // Overload relieved!
      }

      const taskHours = task.estimatedHours || 0.5;
      const requiredSkillIds = skillsEnabled
        ? (task.requiredSkills || []).map((rs) => rs.skillId || rs.skill?.id).filter(Boolean) as string[]
        : [];

      // Find eligible target recipients in the team
      const eligibleRecipients = workingMembers.filter((cand) => {
        if (cand.userId === overloaded.userId) return false;
        if (cand.isOnLeave) return false;
        if (cand.availableHours <= 0) return false;

        // Check required skills
        if (skillsEnabled && requiredSkillIds.length > 0) {
          const hasAllSkills = requiredSkillIds.every((skId) => cand.skillIds.includes(skId));
          if (!hasAllSkills) return false;
        }

        // Check target capacity ceiling (<= targetCeilingPercent after taking this task)
        const projectedHours = cand.currentAllocated + taskHours;
        const projectedPercent = (projectedHours / cand.availableHours) * 100;
        if (projectedPercent > targetCeilingPercent) return false;

        return true;
      });

      if (eligibleRecipients.length === 0) {
        // No qualified recipient under capacity ceiling for this task; try next task
        continue;
      }

      // Pick the qualified recipient with the lowest current utilisation
      eligibleRecipients.sort((a, b) => {
        const utilA = a.currentAllocated / a.availableHours;
        const utilB = b.currentAllocated / b.availableHours;
        return utilA - utilB;
      });

      const chosenRecipient = eligibleRecipients[0];

      // Execute virtual transfer in working state
      overloaded.currentAllocated = Math.max(0, round1(overloaded.currentAllocated - taskHours));
      chosenRecipient.currentAllocated = round1(chosenRecipient.currentAllocated + taskHours);

      const matchedSkillsNames = skillsEnabled
        ? (task.requiredSkills || []).map((rs) => rs.skill?.name || rs.skillId || 'Skill').filter(Boolean)
        : [];

      moves.push({
        taskId: task.id,
        taskTitle: task.title,
        priority: task.priority,
        estimatedHours: taskHours,
        fromUserId: overloaded.userId,
        fromUserName: overloaded.userName,
        toUserId: chosenRecipient.userId,
        toUserName: chosenRecipient.userName,
        matchedSkills: matchedSkillsNames,
      });
    }
  }

  const memberCapacities: MemberCapacityResult[] = workingMembers.map((m) => ({
    userId: m.userId,
    userName: m.userName,
    availableHours: m.availableHours,
    beforeHours: round1(m.initialAllocated),
    afterHours: round1(m.currentAllocated),
    beforePercent: m.initialPercent,
    afterPercent: calculatePercent(m.currentAllocated, m.availableHours),
  }));

  const overloadedBeforeCount = memberCapacities.filter((c) => c.beforePercent > overloadThreshold).length;
  const overloadedAfterCount = memberCapacities.filter((c) => c.afterPercent > overloadThreshold).length;
  const totalMovedHours = round1(moves.reduce((sum, m) => sum + m.estimatedHours, 0));

  return {
    moves,
    memberCapacities,
    summary: {
      overloadedBeforeCount,
      overloadedAfterCount,
      totalMovedHours,
    },
  };
}
