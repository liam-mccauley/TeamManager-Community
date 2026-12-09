/**
 * User and team weekly workload calculation, combining concrete tasks with
 * projected recurring commitments and daily shift capacity.
 */
import { db } from './db';
import { calculateVirtualRecurringWorkload } from './recurrence';

export async function getUserWorkload(userId: string, weekStartDate: Date, companyId?: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new Error('User not found');
  }

  const targetCompanyId = companyId || user.companyId;

  const start = new Date(weekStartDate);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);

  const tasks = await db.task.findMany({
    where: {
      OR: [
        { assignedToId: userId },
        { collaborators: { some: { userId } } },
      ],
      ...(targetCompanyId ? { companyId: targetCompanyId } : {}),
      status: {
        not: 'COMPLETE',
      },
      dueDate: {
        gte: start,
        lt: end,
      },
    },
  });

  // Fetch active recurring templates assigned to this user to project upcoming commitments
  const recurringTemplates = await db.task.findMany({
    where: {
      OR: [
        { assignedToId: userId },
        { collaborators: { some: { userId } } },
      ],
      ...(targetCompanyId ? { companyId: targetCompanyId } : {}),
      isRecurring: true,
      recurringTemplateId: null,
    },
  });

  const virtualProjection = calculateVirtualRecurringWorkload({
    templates: recurringTemplates,
    existingTasks: tasks,
    windowStart: start,
    windowEnd: end,
  });

  const projectTaskHours = Math.round(tasks.reduce((sum, task) => sum + (task.estimatedHours ?? 0.5), 0) * 10) / 10;
  const recurringCommittedHours = virtualProjection.totalProjectedHours;
  const allocatedHours = Math.round((projectTaskHours + recurringCommittedHours) * 10) / 10;

  return {
    availableHours: user.hoursPerWeek,
    projectTaskHours,
    recurringCommittedHours,
    allocatedHours,
    remainingHours: Math.round((user.hoursPerWeek - allocatedHours) * 10) / 10,
    tasks,
  };
}

export async function getTeamWorkload(teamId: string, weekStartDate: Date) {
  const members = await db.teamMember.findMany({
    where: { teamId },
    include: {
      user: true,
    },
  });

  const workloads = [];

  for (const member of members) {
    const workload = await getUserWorkload(member.userId, weekStartDate);
    workloads.push({
      userId: member.userId,
      userName: member.user.name,
      availableHours: workload.availableHours,
      allocatedHours: workload.allocatedHours,
      remainingHours: workload.remainingHours,
    });
  }

  return workloads;
}

function formatTime(d: Date): string {
  const hours = d.getUTCHours().toString().padStart(2, '0');
  const minutes = d.getUTCMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

export async function getUserDailySchedule(userId: string, date: Date, companyId?: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new Error('User not found');
  }

  const targetCompanyId = companyId || user.companyId;

  const startOfDay = new Date(date);
  startOfDay.setUTCHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setUTCHours(23, 59, 59, 999);

  const tasks = await db.task.findMany({
    where: {
      OR: [
        { assignedToId: userId },
        { collaborators: { some: { userId } } },
      ],
      ...(targetCompanyId ? { companyId: targetCompanyId } : {}),
      status: {
        not: 'COMPLETE',
      },
      dueDate: {
        gte: startOfDay,
        lte: endOfDay,
      },
    },
    orderBy: {
      dueDate: 'asc',
    },
  });

  // For future dates (strictly after Today), include projected recurring tasks
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const allDayTasks: any[] = [...tasks];

  if (startOfDay.getTime() > startOfToday.getTime()) {
    const recurringTemplates = (await db.task.findMany({
      where: {
        OR: [
          { assignedToId: userId },
          { collaborators: { some: { userId } } },
        ],
        ...(targetCompanyId ? { companyId: targetCompanyId } : {}),
        isRecurring: true,
        status: {
          not: 'COMPLETE',
        },
      },
    })) || [];

    if (recurringTemplates.length > 0) {
      const projection = calculateVirtualRecurringWorkload({
        templates: recurringTemplates,
        existingTasks: [...tasks, ...recurringTemplates],
        windowStart: startOfDay,
        windowEnd: endOfDay,
      });

      const dateKey = `${startOfDay.getUTCFullYear()}-${String(startOfDay.getUTCMonth() + 1).padStart(2, '0')}-${String(startOfDay.getUTCDate()).padStart(2, '0')}`;
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const dayName = dayNames[startOfDay.getUTCDay()];
      const projectedForDay = projection.projectedTasksByDay[dateKey] || projection.projectedTasksByDay[dayName] || [];

      for (const proj of projectedForDay) {
        if (!allDayTasks.some((t) => t.id === proj.realTaskId || t.id === proj.id)) {
          allDayTasks.push(proj);
        }
      }
    }
  }

  // Map to time blocks
  const tasksList = allDayTasks.map((task) => {
    const startTime = new Date(task.dueDate);
    const endTime = new Date(startTime.getTime() + task.estimatedHours * 60 * 60 * 1000);
    return {
      task,
      start: formatTime(startTime),
      end: formatTime(endTime),
      startMs: startTime.getTime(),
      endMs: endTime.getTime(),
    };
  });

  // Parse shift start/end with safe fallback
  const rawShiftStart = user.shiftStart || '09:00';
  const rawShiftEnd = user.shiftEnd || '17:00';
  const [shStartHour = 9, shStartMin = 0] = rawShiftStart.split(':').map(Number);
  const [shEndHour = 17, shEndMin = 0] = rawShiftEnd.split(':').map(Number);

  const shiftStart = new Date(date);
  shiftStart.setUTCHours(shStartHour, shStartMin, 0, 0);

  const shiftEnd = new Date(date);
  shiftEnd.setUTCHours(shEndHour, shEndMin, 0, 0);

  // Derive free slots
  const freeSlots: { start: string; end: string }[] = [];
  let currentStartMs = shiftStart.getTime();

  // Sort blocks by start time
  tasksList.sort((a, b) => a.startMs - b.startMs);

  for (const block of tasksList) {
    if (block.startMs > currentStartMs) {
      const gapEndMs = Math.min(block.startMs, shiftEnd.getTime());
      if (gapEndMs > currentStartMs) {
        freeSlots.push({
          start: formatTime(new Date(currentStartMs)),
          end: formatTime(new Date(gapEndMs)),
        });
      }
    }
    currentStartMs = Math.max(currentStartMs, block.endMs);
  }

  if (currentStartMs < shiftEnd.getTime()) {
    freeSlots.push({
      start: formatTime(new Date(currentStartMs)),
      end: formatTime(new Date(shiftEnd.getTime())),
    });
  }

  return {
    shiftStart: user.shiftStart,
    shiftEnd: user.shiftEnd,
    tasks: tasksList,
    freeSlots,
  };
}

export interface DailyShiftHoursOptions {
  shiftStart?: string | null;
  shiftEnd?: string | null;
  lunchMinutes?: number | null;
  companyDefaultLunchMinutes?: number | null;
  hoursPerWeek?: number | null;
}

export function calculateDailyShiftHours({
  shiftStart,
  shiftEnd,
  lunchMinutes,
  companyDefaultLunchMinutes = 60,
  hoursPerWeek,
}: DailyShiftHoursOptions): number {
  const effectiveLunchMinutes = typeof lunchMinutes === 'number'
    ? lunchMinutes
    : (companyDefaultLunchMinutes ?? 60);

  let rawShiftHours: number;
  if (shiftStart && shiftEnd) {
    const [sh, sm] = shiftStart.split(':').map(Number);
    const [eh, em] = shiftEnd.split(':').map(Number);
    if (!isNaN(sh) && !isNaN(eh)) {
      let diff = (eh + (em || 0) / 60) - (sh + (sm || 0) / 60);
      if (diff < 0) diff += 24;
      rawShiftHours = diff;
    } else {
      rawShiftHours = hoursPerWeek ? hoursPerWeek / 5 : 8;
    }
  } else {
    rawShiftHours = hoursPerWeek ? hoursPerWeek / 5 : 8;
  }

  const netHours = Math.max(0, rawShiftHours - (effectiveLunchMinutes / 60));
  return Math.round(netHours * 10) / 10;
}

export interface WeeklyAvailableHoursOptions {
  hoursPerWeek: number;
  lunchMinutes?: number | null;
  companyDefaultLunchMinutes?: number | null;
  workingDaysCount?: number;
  isLunchPaid?: boolean;
}

export function calculateWeeklyAvailableHours({
  hoursPerWeek,
  lunchMinutes,
  companyDefaultLunchMinutes = 60,
  workingDaysCount = 5,
  isLunchPaid = true,
}: WeeklyAvailableHoursOptions): number {
  if (isLunchPaid) {
    return Math.round((hoursPerWeek || 40) * 10) / 10;
  }

  const effectiveLunchMinutes = typeof lunchMinutes === 'number'
    ? lunchMinutes
    : (companyDefaultLunchMinutes ?? 60);

  const weeklyLunchHours = (effectiveLunchMinutes / 60) * workingDaysCount;
  const netWeekly = Math.max(0, (hoursPerWeek || 40) - weeklyLunchHours);
  return Math.round(netWeekly * 10) / 10;
}

export interface ShiftRunwayOptions {
  shiftStart?: string | null;
  shiftEnd?: string | null;
  lunchMinutes?: number | null;
  activeHours: number;
  now?: Date;
}

export interface ShiftRunwayResult {
  pacingState: 'BEFORE_SHIFT' | 'DURING_SHIFT' | 'AFTER_SHIFT';
  shiftRemainingMinutes: number;
  shiftRemainingHours: number;
  activeHours: number;
  isOverrun: boolean;
  overrunMinutes: number;
  runwayMinutes: number;
  label: string;
}

export function calculateShiftRunway({
  shiftStart = '09:00',
  shiftEnd = '17:00',
  activeHours = 0,
  now = new Date(),
}: ShiftRunwayOptions): ShiftRunwayResult {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [sh, sm] = (shiftStart || '09:00').split(':').map(Number);
  const startMinutes = (isNaN(sh) ? 9 : sh) * 60 + (isNaN(sm) ? 0 : sm);

  const [eh, em] = (shiftEnd || '17:00').split(':').map(Number);
  let endMinutes = (isNaN(eh) ? 17 : eh) * 60 + (isNaN(em) ? 0 : em);
  if (endMinutes < startMinutes) {
    endMinutes += 24 * 60; // Overnight shift support
  }

  const effectiveCurrent = currentMinutes < startMinutes && endMinutes > 24 * 60
    ? currentMinutes + 24 * 60
    : currentMinutes;

  if (effectiveCurrent < startMinutes) {
    return {
      pacingState: 'BEFORE_SHIFT',
      shiftRemainingMinutes: endMinutes - startMinutes,
      shiftRemainingHours: Math.round(((endMinutes - startMinutes) / 60) * 10) / 10,
      activeHours,
      isOverrun: false,
      overrunMinutes: 0,
      runwayMinutes: Math.max(0, (endMinutes - startMinutes) - Math.round(activeHours * 60)),
      label: `Shift starts at ${shiftStart || '09:00'}`,
    };
  }

  if (effectiveCurrent >= endMinutes) {
    return {
      pacingState: 'AFTER_SHIFT',
      shiftRemainingMinutes: 0,
      shiftRemainingHours: 0,
      activeHours,
      isOverrun: activeHours > 0,
      overrunMinutes: Math.round(activeHours * 60),
      runwayMinutes: 0,
      label: `Shift ended at ${shiftEnd || '17:00'}${activeHours > 0 ? ' (Carryover tasks)' : ''}`,
    };
  }

  const shiftRemainingMinutes = Math.max(0, endMinutes - effectiveCurrent);
  const shiftRemainingHours = Math.round((shiftRemainingMinutes / 60) * 10) / 10;
  const activeMinutes = Math.round(activeHours * 60);

  if (activeMinutes > shiftRemainingMinutes) {
    const overrunMinutes = activeMinutes - shiftRemainingMinutes;
    return {
      pacingState: 'DURING_SHIFT',
      shiftRemainingMinutes,
      shiftRemainingHours,
      activeHours,
      isOverrun: true,
      overrunMinutes,
      runwayMinutes: 0,
      label: `Overrun Risk: active work exceeds remaining shift`,
    };
  }

  const runwayMinutes = shiftRemainingMinutes - activeMinutes;
  return {
    pacingState: 'DURING_SHIFT',
    shiftRemainingMinutes,
    shiftRemainingHours,
    activeHours,
    isOverrun: false,
    overrunMinutes: 0,
    runwayMinutes,
    label: `Free Runway: available for dispatch before ${shiftEnd || '17:00'}`,
  };
}

