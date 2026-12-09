/**
 * Recurring task date calculation, virtual workload projection, and
 * just-in-time (JIT) next-instance spawning on task completion.
 */
import { db } from './db';
import { inheritRecurringTaskDependencies } from './task-dependencies';

export interface RecurringTemplateLike {
  id: string;
  title: string;
  description?: string | null;
  estimatedHours: number;
  priority?: string;
  status?: string;
  dueDate: Date | string;
  companyId?: string;
  assignedToId?: string | null;
  createdById?: string;
  teamId?: string;
  categoryId?: string | null;
  processId?: string | null;
  isRecurring: boolean;
  recurrencePattern: string;
  recurringTemplateId?: string | null;
}

export interface ExistingTaskLike {
  id: string;
  title?: string;
  assignedToId?: string | null;
  recurringTemplateId?: string | null;
  dueDate: Date | string;
  status: string;
  estimatedHours?: number;
}

/**
 * Computes the next occurrence due date preserving the original time-of-day.
 * If the computed candidate date is in the past relative to referenceDate,
 * advances candidate forward so that the new instance is scheduled in the future.
 */
export function computeNextDueDate(
  currentDueDateInput: Date | string,
  pattern: string,
  referenceDateInput: Date | string = new Date()
): Date {
  const currentDueDate = new Date(currentDueDateInput);
  const referenceDate = new Date(referenceDateInput);

  const hours = currentDueDate.getUTCHours();
  const minutes = currentDueDate.getUTCMinutes();
  const seconds = currentDueDate.getUTCSeconds();
  const ms = currentDueDate.getUTCMilliseconds();

  function advanceOnce(from: Date): Date {
    const next = new Date(from);
    const dayOfWeek = next.getUTCDay(); // 0 is Sun, 6 is Sat

    switch (pattern) {
      case 'DAILY_MF': {
        if (dayOfWeek === 5) {
          // Friday -> Monday (+3 days)
          next.setUTCDate(next.getUTCDate() + 3);
        } else if (dayOfWeek === 6) {
          // Saturday -> Monday (+2 days)
          next.setUTCDate(next.getUTCDate() + 2);
        } else if (dayOfWeek === 0) {
          // Sunday -> Monday (+1 day)
          next.setUTCDate(next.getUTCDate() + 1);
        } else {
          // Mon-Thu -> Next day (+1 day)
          next.setUTCDate(next.getUTCDate() + 1);
        }
        break;
      }

      case 'DAILY_SS': {
        next.setUTCDate(next.getUTCDate() + 1);
        break;
      }

      case 'WEEKLY': {
        next.setUTCDate(next.getUTCDate() + 7);
        break;
      }

      case 'MONTHLY': {
        const targetDay = currentDueDate.getUTCDate();
        const nextMonth = next.getUTCMonth() + 1;
        const year = next.getUTCFullYear() + (nextMonth > 11 ? 1 : 0);
        const month = nextMonth % 12;

        // Find last day of target month (day 0 of month + 1 is last day of month)
        const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
        const day = Math.min(targetDay, daysInMonth);

        return new Date(Date.UTC(year, month, day, hours, minutes, seconds, ms));
      }

      default:
        next.setUTCDate(next.getUTCDate() + 1);
    }

    next.setUTCHours(hours, minutes, seconds, ms);
    return next;
  }

  let candidate = advanceOnce(currentDueDate);

  // If the task was overdue and the next occurrence is still <= referenceDate,
  // continuously advance until candidate is strictly in the future.
  let loopCount = 0;
  while (candidate.getTime() <= referenceDate.getTime() && loopCount < 366) {
    candidate = advanceOnce(candidate);
    loopCount++;
  }

  return candidate;
}

export interface VirtualWorkloadParams {
  templates: RecurringTemplateLike[];
  existingTasks: ExistingTaskLike[];
  windowStart: Date;
  windowEnd: Date;
  excludeToday?: boolean;
}

export interface ProjectedRecurringTask {
  id: string;
  realTaskId: string;
  title: string;
  description?: string | null;
  estimatedHours: number;
  priority: string;
  status: string;
  dueDate: string;
  assignedToId?: string | null;
  assignedTo?: any;
  teamId?: string;
  team?: any;
  categoryId?: string | null;
  category?: any;
  processId?: string | null;
  process?: any;
  isRecurring: true;
  recurrencePattern: string;
  recurringTemplateId: string;
  isProjectedRecurring: true;
}

export interface VirtualWorkloadResult {
  totalProjectedHours: number;
  occurrencesByDay: Record<string, number>;
  occurrencesByDateKey: Record<string, number>;
  projectedTasksByDay: Record<string, ProjectedRecurringTask[]>;
  projectedTasksByDateKey: Record<string, ProjectedRecurringTask[]>;
  allProjectedTasks: ProjectedRecurringTask[];
}

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Projects upcoming recurring commitments for a given date window without
 * creating physical database rows. Avoids double-counting on days where a concrete
 * active task for that template already exists.
 */
export function calculateVirtualRecurringWorkload({
  templates,
  existingTasks,
  windowStart,
  windowEnd,
  excludeToday = false,
}: VirtualWorkloadParams): VirtualWorkloadResult {
  const occurrencesByDay: Record<string, number> = {
    monday: 0,
    tuesday: 0,
    wednesday: 0,
    thursday: 0,
    friday: 0,
    saturday: 0,
    sunday: 0,
  };

  const projectedTasksByDay: Record<string, ProjectedRecurringTask[]> = {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
    sunday: [],
  };

  const occurrencesByDateKey: Record<string, number> = {};
  const projectedTasksByDateKey: Record<string, ProjectedRecurringTask[]> = {};

  const allProjectedTasks: ProjectedRecurringTask[] = [];
  let totalProjectedHours = 0;

  // Build lookup sets for existing concrete tasks:
  // 1. series IDs that already have an active incomplete task in this window
  // 2. specific day keys (UTC date, local date, normalised title + assignee) to prevent duplicate occurrences
  // 3. active concrete task IDs & due dates per series so projections always link to the real task iteration
  const seriesWithActiveTaskInWindow = new Set<string>();
  const concreteDaysSet = new Set<string>();
  const activeTaskBySeriesId = new Map<string, string>();
  const activeTaskByTitleKey = new Map<string, string>();
  const activeTaskLocalDayBySeriesId = new Map<string, string>();
  const activeTaskLocalDayByTitleKey = new Map<string, string>();

  const startMs = windowStart.getTime();
  const endMs = windowEnd.getTime();

  for (const t of existingTasks) {
    const seriesId = t.recurringTemplateId || t.id;
    const d = new Date(t.dueDate);
    const dMs = d.getTime();

    const utcDayStr = d.toISOString().split('T')[0];
    const localDayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    // Both active and completed concrete tasks occupy their calendar day so we never re-project onto a completed day
    concreteDaysSet.add(`${seriesId}:${utcDayStr}`);
    concreteDaysSet.add(`${seriesId}:${localDayStr}`);

    // Fallback deduplication by title + assignee for concrete recurring tasks where recurringTemplateId is null
    const title = (t as any).title ? (t as any).title.trim().toLowerCase() : '';
    const assignee = (t as any).assignedToId || '';
    if (title) {
      concreteDaysSet.add(`title:${assignee}:${title}:${utcDayStr}`);
      concreteDaysSet.add(`title:${assignee}:${title}:${localDayStr}`);
    }

    if (t.status === 'COMPLETE') continue;

    if (dMs >= startMs && dMs < endMs) {
      seriesWithActiveTaskInWindow.add(seriesId);
    }

    activeTaskBySeriesId.set(seriesId, t.id);
    activeTaskBySeriesId.set(t.id, t.id);
    activeTaskLocalDayBySeriesId.set(seriesId, localDayStr);
    activeTaskLocalDayBySeriesId.set(t.id, localDayStr);

    if (title) {
      const titleKey = `${assignee}:${title}`;
      activeTaskByTitleKey.set(titleKey, t.id);
      activeTaskLocalDayByTitleKey.set(titleKey, localDayStr);
    }
  }

  // Deduplicate templates so orphaned or duplicate templates for the same series/title never emit multiple projections
  const seenTemplateKeys = new Set<string>();
  const sortedTemplates = [...templates].sort((a, b) => {
    const aSeriesId = a.recurringTemplateId || a.id;
    const bSeriesId = b.recurringTemplateId || b.id;
    const aHasActive = a.status !== 'COMPLETE' || activeTaskBySeriesId.has(aSeriesId) ? 0 : 1;
    const bHasActive = b.status !== 'COMPLETE' || activeTaskBySeriesId.has(bSeriesId) ? 0 : 1;
    return aHasActive - bHasActive;
  });

  const totalWindowDays = Math.max(1, Math.min(60, Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)) || 7));

  for (const template of sortedTemplates) {
    if (!template.isRecurring || template.recurrencePattern === 'NONE') continue;
    const templateId = template.id;
    const seriesId = template.recurringTemplateId || template.id;
    const hours = template.estimatedHours || 0.5;
    const tmplTitle = (template.title || '').trim().toLowerCase();
    const tmplAssignee = template.assignedToId || '';
    const titleLookupKey = tmplTitle ? `${tmplAssignee}:${tmplTitle}` : '';

    const hasActiveInstance =
      activeTaskBySeriesId.has(seriesId) ||
      activeTaskBySeriesId.has(templateId) ||
      Boolean(titleLookupKey && activeTaskByTitleKey.has(titleLookupKey));

    // If a template is marked COMPLETE and there is no active incomplete instance for this series,
    // the series was deleted or terminated and must not project phantom tasks.
    if (template.status === 'COMPLETE' && !hasActiveInstance) {
      continue;
    }

    const dedupSeriesKey = `series:${seriesId}`;
    const dedupTitleKey = tmplTitle ? `tmpl:${tmplAssignee}:${tmplTitle}:${template.recurrencePattern}` : null;
    if (seenTemplateKeys.has(dedupSeriesKey) || (dedupTitleKey && seenTemplateKeys.has(dedupTitleKey))) {
      continue;
    }
    seenTemplateKeys.add(dedupSeriesKey);
    if (dedupTitleKey) seenTemplateKeys.add(dedupTitleKey);

    // Resolve the real concrete task ID that represents the current iteration of this recurring task
    const realTaskId =
      activeTaskBySeriesId.get(seriesId) ||
      activeTaskBySeriesId.get(templateId) ||
      (titleLookupKey ? activeTaskByTitleKey.get(titleLookupKey) : undefined) ||
      template.id;

    // Resolve the active concrete instance's local date key (if linked to this series, or matched by title when excludeToday is enabled)
    const activeInstanceLocalDay =
      activeTaskLocalDayBySeriesId.get(seriesId) ||
      activeTaskLocalDayBySeriesId.get(templateId) ||
      (excludeToday && titleLookupKey ? activeTaskLocalDayByTitleKey.get(titleLookupKey) : undefined);

    // For WEEKLY and MONTHLY recurring series, if a concrete active task already exists in the window,
    // the commitment for this period is already represented by that concrete task.
    if (
      (template.recurrencePattern === 'WEEKLY' || template.recurrencePattern === 'MONTHLY') &&
      (seriesWithActiveTaskInWindow.has(templateId) || seriesWithActiveTaskInWindow.has(seriesId))
    ) {
      continue;
    }

    // Scan the calendar days within [windowStart, windowEnd)
    // Adding 12 hours (midday) prevents timezone offsets (e.g. BST UTC+1 starting at 23:00 UTC) from bleeding into adjacent UTC calendar dates
    for (let dayOffset = 0; dayOffset < totalWindowDays; dayOffset++) {
      const curMidday = new Date(startMs + dayOffset * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
      if (curMidday.getTime() >= endMs + 12 * 60 * 60 * 1000) break;

      const dayOfWeek = curMidday.getUTCDay(); // 0 Sun, 6 Sat
      const dayKey = DAY_NAMES[dayOfWeek];

      const utcDayStr = curMidday.toISOString().split('T')[0];
      const localDayStr = `${curMidday.getFullYear()}-${String(curMidday.getMonth() + 1).padStart(2, '0')}-${String(curMidday.getDate()).padStart(2, '0')}`;

      if (!occurrencesByDay[localDayStr]) occurrencesByDay[localDayStr] = 0;
      if (!projectedTasksByDay[localDayStr]) projectedTasksByDay[localDayStr] = [];

      // Never project a virtual recurring task onto Today's date when excludeToday is enabled;
      // Today's date must only ever show actual concrete tasks.
      if (excludeToday && dayOffset === 0) {
        continue;
      }

      // Do not project backwards before the current active iteration's scheduled date
      if (activeInstanceLocalDay && localDayStr < activeInstanceLocalDay) {
        continue;
      }

      let matches = false;
      switch (template.recurrencePattern) {
        case 'DAILY_MF':
          matches = dayOfWeek >= 1 && dayOfWeek <= 5;
          break;
        case 'DAILY_SS':
          matches = true;
          break;
        case 'WEEKLY': {
          const tmplDueDate = new Date(template.dueDate);
          matches = dayOfWeek === tmplDueDate.getUTCDay() || dayOfWeek === tmplDueDate.getDay();
          break;
        }
        case 'MONTHLY': {
          const tmplDueDate = new Date(template.dueDate);
          matches = curMidday.getUTCDate() === tmplDueDate.getUTCDate() || curMidday.getDate() === tmplDueDate.getDate();
          break;
        }
        default:
          matches = false;
      }

      if (matches) {
        const keyUtc = `${seriesId}:${utcDayStr}`;
        const keyLocal = `${seriesId}:${localDayStr}`;
        const keyTemplateUtc = `${templateId}:${utcDayStr}`;
        const keyTemplateLocal = `${templateId}:${localDayStr}`;
        const keyTitleUtc = `title:${tmplAssignee}:${tmplTitle}:${utcDayStr}`;
        const keyTitleLocal = `title:${tmplAssignee}:${tmplTitle}:${localDayStr}`;

        const isDeduplicated =
          concreteDaysSet.has(keyUtc) ||
          concreteDaysSet.has(keyLocal) ||
          concreteDaysSet.has(keyTemplateUtc) ||
          concreteDaysSet.has(keyTemplateLocal) ||
          (tmplTitle && (concreteDaysSet.has(keyTitleUtc) || concreteDaysSet.has(keyTitleLocal)));

        if (!isDeduplicated) {
          occurrencesByDay[dayKey] = (occurrencesByDay[dayKey] || 0) + hours;
          totalProjectedHours += hours;

          // Compute realistic due date preserving the template's planned time-of-day
          const tmplDueDate = new Date(template.dueDate);
          const projectedDate = new Date(curMidday);
          projectedDate.setHours(
            tmplDueDate.getHours(),
            tmplDueDate.getMinutes(),
            tmplDueDate.getSeconds(),
            0
          );

          const projectedTask: ProjectedRecurringTask = {
            id: `projected-${templateId}-${dayKey}`,
            realTaskId,
            title: template.title,
            description: template.description || null,
            estimatedHours: hours,
            priority: template.priority || 'MEDIUM',
            status: 'NOT_STARTED',
            dueDate: projectedDate.toISOString(),
            assignedToId: template.assignedToId || null,
            assignedTo: (template as any).assignedTo || null,
            teamId: template.teamId,
            team: (template as any).team || null,
            categoryId: template.categoryId || null,
            category: (template as any).category || null,
            processId: template.processId || null,
            process: (template as any).process || null,
            isRecurring: true,
            recurrencePattern: template.recurrencePattern,
            recurringTemplateId: seriesId,
            isProjectedRecurring: true,
          };

          projectedTasksByDay[dayKey].push(projectedTask);
          if (!projectedTasksByDateKey[localDayStr]) {
            projectedTasksByDateKey[localDayStr] = [];
          }
          projectedTasksByDateKey[localDayStr].push(projectedTask);
          occurrencesByDateKey[localDayStr] = (occurrencesByDateKey[localDayStr] || 0) + hours;
          allProjectedTasks.push(projectedTask);

          // Prevent duplicate projections on the same day if multiple identical templates exist
          concreteDaysSet.add(keyUtc);
          concreteDaysSet.add(keyLocal);
          concreteDaysSet.add(keyTemplateUtc);
          concreteDaysSet.add(keyTemplateLocal);
          if (tmplTitle) {
            concreteDaysSet.add(keyTitleUtc);
            concreteDaysSet.add(keyTitleLocal);
          }
        }
      }
    }
  }

  return {
    totalProjectedHours: Math.round(totalProjectedHours * 10) / 10,
    occurrencesByDay,
    occurrencesByDateKey,
    projectedTasksByDay,
    projectedTasksByDateKey,
    allProjectedTasks,
  };
}

/**
 * Just-In-Time (JIT) instance spawner called when a recurring task is completed.
 * Guarantees idempotency: will not create duplicate tasks if an open instance already exists.
 */
export async function spawnNextRecurringInstance(
  completedTask: any,
  prisma: any = db,
  options?: { ignoreTaskId?: string; promoteToRoot?: boolean }
): Promise<any | null> {
  if (!completedTask.isRecurring) return null;

  const rootTemplateId = completedTask.recurringTemplateId || completedTask.id;

  // Fetch root template if the completed task was an instance
  let template = completedTask;
  if (completedTask.recurringTemplateId) {
    const root = await prisma.task.findUnique({
      where: { id: completedTask.recurringTemplateId },
    });
    if (root) {
      template = root;
    }
  }

  // Idempotency guard: skip creation if an active instance already exists for this series today or later
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const whereClause: any = {
    dueDate: { gte: startOfToday },
    OR: [
      { id: rootTemplateId, status: { not: 'COMPLETE' } },
      { recurringTemplateId: rootTemplateId, status: { not: 'COMPLETE' } },
    ],
  };
  if (options?.ignoreTaskId) {
    whereClause.id = { not: options.ignoreTaskId };
  }

  const existingActive = await prisma.task.findFirst({
    where: whereClause,
  });

  if (existingActive) {
    // An active task already exists for this recurring series; do not duplicate
    return null;
  }

  // Compute next occurrence due date
  const nextDueDate = computeNextDueDate(
    completedTask.dueDate,
    template.recurrencePattern,
    new Date()
  );

  // Resolve latest assignee: prefer completedTask's assignedToId if specified; otherwise fall back to template
  let latestAssignedToId = completedTask.assignedToId;
  if (latestAssignedToId === undefined && completedTask.id) {
    const currentRecord = await prisma.task.findUnique({
      where: { id: completedTask.id },
      select: { assignedToId: true },
    });
    latestAssignedToId = currentRecord ? currentRecord.assignedToId : template.assignedToId;
  } else if (latestAssignedToId === undefined) {
    latestAssignedToId = template.assignedToId;
  }

  const latestTeamId = completedTask.teamId || template.teamId;

  // Create single next instance
  const nextInstance = await prisma.task.create({
    data: {
      title: completedTask.title || template.title,
      description: completedTask.description !== undefined ? completedTask.description : template.description,
      status: 'NOT_STARTED',
      priority: completedTask.priority || template.priority,
      estimatedHours: completedTask.estimatedHours ?? template.estimatedHours,
      dueDate: nextDueDate,
      companyId: completedTask.companyId || template.companyId,
      assignedToId: latestAssignedToId,
      createdById: completedTask.createdById || template.createdById,
      teamId: latestTeamId,
      categoryId: completedTask.categoryId !== undefined ? completedTask.categoryId : template.categoryId,
      processId: completedTask.processId !== undefined ? completedTask.processId : template.processId,
      isRecurring: true,
      recurrencePattern: completedTask.recurrencePattern || template.recurrencePattern,
      recurringTemplateId: options?.promoteToRoot ? null : rootTemplateId,
      isConfidential: Boolean(completedTask.isConfidential ?? template.isConfidential),
      notifyUserId: completedTask.notifyUserId !== undefined ? completedTask.notifyUserId : (template.notifyUserId || null),
    },
  });

  // Synchronise root template with the latest assignee and team so future projections stay aligned
  if (completedTask.recurringTemplateId && rootTemplateId) {
    try {
      await prisma.task.update({
        where: { id: rootTemplateId },
        data: {
          assignedToId: latestAssignedToId,
          ...(latestTeamId ? { teamId: latestTeamId } : {}),
        },
      });
    } catch (syncErr) {
      console.error(`Failed to synchronise root template assignee for ${rootTemplateId}:`, syncErr);
    }
  }

  // Inherit task collaborators from root template / completed task
  if (rootTemplateId && prisma.taskCollaborator?.create) {
    try {
      const sourceCollabs = prisma.taskCollaborator.findMany
        ? await prisma.taskCollaborator.findMany({ where: { taskId: completedTask.id } })
        : [];
      const collabsToCopy =
        sourceCollabs.length > 0
          ? sourceCollabs
          : (prisma.taskCollaborator.findMany
              ? await prisma.taskCollaborator.findMany({ where: { taskId: rootTemplateId } })
              : []);

      for (const tc of collabsToCopy) {
        try {
          await prisma.taskCollaborator.create({
            data: {
              taskId: nextInstance.id,
              userId: tc.userId,
              status: 'NOT_STARTED',
            },
          });
        } catch {}
      }
    } catch (collabErr) {
      console.error(`Failed to inherit collaborators for recurring task ${nextInstance.id}:`, collabErr);
    }
  }

  // Inherit required skills from root template / completed task
  if (rootTemplateId && prisma.taskSkill?.create) {
    try {
      const sourceSkills = prisma.taskSkill.findMany
        ? await prisma.taskSkill.findMany({ where: { taskId: completedTask.id } })
        : [];
      const skillsToCopy =
        sourceSkills.length > 0
          ? sourceSkills
          : (prisma.taskSkill.findMany
              ? await prisma.taskSkill.findMany({ where: { taskId: rootTemplateId } })
              : []);

      for (const ts of skillsToCopy) {
        try {
          await prisma.taskSkill.create({
            data: {
              taskId: nextInstance.id,
              skillId: ts.skillId,
            },
          });
        } catch {}
      }
    } catch (skillErr) {
      console.error(`Failed to inherit skills for recurring task ${nextInstance.id}:`, skillErr);
    }
  }

  // Inherit recurring task dependencies (bidirectional hook)
  await inheritRecurringTaskDependencies(nextInstance, completedTask, rootTemplateId, prisma);

  return nextInstance;
}

/**
 * Resolves the canonical database Task ID to link to from any task view.
 * Concrete tasks in the DB always use their own `id` (or `realTaskId` if explicitly aliased),
 * whereas virtual projections (`isProjectedRecurring: true`) fall back to `realTaskId` or `recurringTemplateId`.
 */
export function resolveTaskTargetId(task: {
  id: string;
  isProjectedRecurring?: boolean | null;
  realTaskId?: string | null;
  recurringTemplateId?: string | null;
}): string {
  if (task.isProjectedRecurring) {
    return task.realTaskId || task.recurringTemplateId || task.id;
  }
  return task.realTaskId || task.id;
}

