import { db } from './db';

interface SyncRolloverOptions {
  companyId?: string;
  referenceDate?: Date;
  force?: boolean;
}

const lastSyncByCompany: Record<string, number> = {};

export function resetRolloverSyncCache() {
  for (const key in lastSyncByCompany) {
    delete lastSyncByCompany[key];
  }
}

/**
 * Automatically rolls forward any incomplete task from previous days to Today's date.
 * - For non-recurring tasks: rolls forward every overdue uncompleted deliverable.
 * - For recurring tasks: rolls forward at most ONE active overdue instance per recurring series.
 *   If Today already has an active task for that series, no additional instances roll forward.
 *   This ensures overdue routines remain visible and open on Today without multi-instance clutter.
 * - Preserves original time-of-day (HH:mm:ss)
 * - Sets `originalDueDate` to the task's first original due date (never overwritten on subsequent rollovers)
 * - Sets `isRollover = true`
 * - Cleans up any redundant duplicate rollover tasks on Today for the same series.
 */
export async function syncOverdueRollovers(
  options: SyncRolloverOptions = {},
  prismaClient: any = db
): Promise<{ rolledOverCount: number }> {
  if (!prismaClient?.task?.findMany) {
    return { rolledOverCount: 0 };
  }

  const { companyId, referenceDate = new Date(), force = false } = options;
  const companyKey = companyId || '__GLOBAL__';
  const nowMs = referenceDate.getTime();

  // If synced within the last 60 seconds and not forced, skip to save DB queries
  if (!force && lastSyncByCompany[companyKey] && nowMs - lastSyncByCompany[companyKey] < 60000) {
    return { rolledOverCount: 0 };
  }

  // Start of reference day (00:00:00.000) and tomorrow
  const startOfToday = new Date(referenceDate);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);

  try {
    let rolledOverCount = 0;

    // Self-heal: if Today already has duplicate rollover tasks for the same recurring series,
    // keep only the latest one and clean up redundant duplicates.
    const todayRolloverTasks = await prismaClient.task.findMany({
      where: {
        isRollover: true,
        dueDate: { gte: startOfToday, lt: startOfTomorrow },
        OR: [
          { isRecurring: true },
          { recurringTemplateId: { not: null } },
        ],
        ...(companyId ? { companyId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        assignedToId: true,
        recurringTemplateId: true,
        originalDueDate: true,
      },
    });

    if (todayRolloverTasks && todayRolloverTasks.length > 0) {
      const seenTodaySeries = new Set<string>();
      const duplicateIdsToDelete: string[] = [];
      for (const t of todayRolloverTasks) {
        const seriesKey = t.recurringTemplateId || `${t.assignedToId || 'none'}:${(t.title || '').trim().toLowerCase()}`;
        if (seenTodaySeries.has(seriesKey)) {
          duplicateIdsToDelete.push(t.id);
        } else {
          seenTodaySeries.add(seriesKey);
        }
      }
      if (duplicateIdsToDelete.length > 0 && prismaClient.task.deleteMany) {
        await prismaClient.task.deleteMany({
          where: { id: { in: duplicateIdsToDelete } },
        });
      }
    }

    // Roll over non-recurring incomplete tasks (one-off project deliverables)
    const overdueNonRecurring = await prismaClient.task.findMany({
      where: {
        status: { not: 'COMPLETE' },
        dueDate: { lt: startOfToday },
        isRecurring: false,
        recurringTemplateId: null,
        ...(companyId ? { companyId } : {}),
      },
      select: {
        id: true,
        dueDate: true,
        originalDueDate: true,
        title: true,
      },
    });

    if (overdueNonRecurring && overdueNonRecurring.length > 0) {
      for (const task of overdueNonRecurring) {
        const oldDue = new Date(task.dueDate);
        const newDueDate = new Date(startOfToday);
        newDueDate.setHours(
          oldDue.getHours(),
          oldDue.getMinutes(),
          oldDue.getSeconds(),
          oldDue.getMilliseconds()
        );
        const preservedOriginalDueDate = task.originalDueDate || oldDue;

        if (prismaClient.task.update) {
          await prismaClient.task.update({
            where: { id: task.id },
            data: {
              dueDate: newDueDate,
              originalDueDate: preservedOriginalDueDate,
              isRollover: true,
            },
          });
        }
        rolledOverCount++;
      }
    }

    // Roll over recurring tasks: at most one active overdue instance per series.
    // First, check which recurring series already have an active incomplete task on Today.
    const todayActiveRecurring = await prismaClient.task.findMany({
      where: {
        status: { not: 'COMPLETE' },
        dueDate: { gte: startOfToday, lt: startOfTomorrow },
        OR: [
          { isRecurring: true },
          { recurringTemplateId: { not: null } },
        ],
        ...(companyId ? { companyId } : {}),
      },
      select: {
        id: true,
        title: true,
        assignedToId: true,
        recurringTemplateId: true,
      },
    });

    const activeSeriesOnToday = new Set<string>();
    if (todayActiveRecurring) {
      for (const t of todayActiveRecurring) {
        const seriesKey = t.recurringTemplateId || `${t.assignedToId || 'none'}:${(t.title || '').trim().toLowerCase()}`;
        activeSeriesOnToday.add(seriesKey);
      }
    }

    // Find incomplete overdue recurring tasks from past days
    const overdueRecurring = await prismaClient.task.findMany({
      where: {
        status: { not: 'COMPLETE' },
        dueDate: { lt: startOfToday },
        OR: [
          { isRecurring: true },
          { recurringTemplateId: { not: null } },
        ],
        ...(companyId ? { companyId } : {}),
      },
      orderBy: { dueDate: 'desc' },
      select: {
        id: true,
        dueDate: true,
        originalDueDate: true,
        title: true,
        assignedToId: true,
        recurringTemplateId: true,
      },
    });

    if (overdueRecurring && overdueRecurring.length > 0) {
      // Group by series
      const seriesMap = new Map<string, typeof overdueRecurring>();
      for (const t of overdueRecurring) {
        const seriesKey = t.recurringTemplateId || `${t.assignedToId || 'none'}:${(t.title || '').trim().toLowerCase()}`;
        if (!seriesMap.has(seriesKey)) {
          seriesMap.set(seriesKey, []);
        }
        seriesMap.get(seriesKey)!.push(t);
      }

      for (const [seriesKey, tasksInSeries] of seriesMap.entries()) {
        // If Today already has an active instance for this series, do NOT roll over another copy
        if (activeSeriesOnToday.has(seriesKey)) {
          continue;
        }

        // Pick the single latest overdue instance (first in list since ordered by dueDate desc)
        const latestTask = tasksInSeries[0];
        const oldDue = new Date(latestTask.dueDate);
        const newDueDate = new Date(startOfToday);
        newDueDate.setHours(
          oldDue.getHours(),
          oldDue.getMinutes(),
          oldDue.getSeconds(),
          oldDue.getMilliseconds()
        );
        const preservedOriginalDueDate = latestTask.originalDueDate || oldDue;

        if (prismaClient.task.update) {
          await prismaClient.task.update({
            where: { id: latestTask.id },
            data: {
              dueDate: newDueDate,
              originalDueDate: preservedOriginalDueDate,
              isRollover: true,
            },
          });
        }
        rolledOverCount++;
        activeSeriesOnToday.add(seriesKey);
      }
    }

    lastSyncByCompany[companyKey] = nowMs;
    return { rolledOverCount };
  } catch (err) {
    console.error('Error in syncOverdueRollovers:', err);
    return { rolledOverCount: 0 };
  }
}
