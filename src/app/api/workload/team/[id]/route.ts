/**
 * Team workload API: computes daily and weekly member capacity alongside
 * concrete tasks, completed work, and projected recurring commitments.
 */
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, isManagerOrAbove } from '@/lib/auth-helpers';
import { maskConfidentialTasks } from '@/lib/task-privacy';
import { calculateVirtualRecurringWorkload } from '@/lib/recurrence';
import { calculateDailyShiftHours, calculateWeeklyAvailableHours } from '@/lib/workload';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';
import { syncOverdueRollovers } from '@/lib/rollover';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId } = await params;

  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      company: {
        select: {
          defaultLunchMinutes: true,
          isLunchPaid: true,
        },
      },
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              profileImage: true,
              hoursPerWeek: true,
              shiftStart: true,
              shiftEnd: true,
              lunchMinutes: true,
              leaveStart: true,
              leaveEnd: true,
              leaveReason: true,
              workingDays: true,
              teams: {
                where: {
                  team: { companyId: actor.companyId || undefined },
                },
                select: {
                  teamId: true,
                },
              },
              skills: {
                where: {
                  skill: { companyId: actor.companyId || undefined },
                },
                include: {
                  skill: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!team) {
    return new NextResponse('Team Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isManagement = isManagerOrAbove(actor.role);
  const isDirectMember = team.members.some((m) => m.user?.id === actor.id || (m as any).userId === actor.id);

  if (!isManagement && !isDirectMember) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    if (team.companyId) {
      await syncOverdueRollovers({ companyId: team.companyId }).catch(() => {});
    }

    const leaders = (team.members || []).filter((m) => m.isLeader).map((m) => m.user);
    const memberIds = team.members.map((m) => m.user.id);

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const weekStart = startOfToday;
    const weekEnd = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);

    // Fetch all active tasks assigned to this team (including unallocated)
    // PLUS any tasks assigned to team members across other teams (including tasks completed within the week window)
    // PLUS any tasks where team members are collaborators
    const tasks = await db.task.findMany({
      where: {
        companyId: team.companyId,
        OR: [
          { teamId },
          { assignedToId: { in: memberIds }, status: { not: 'COMPLETE' } },
          { assignedToId: { in: memberIds }, completedAt: { gte: weekStart } },
          { assignedToId: { in: memberIds }, dueDate: { gte: weekStart, lt: weekEnd } },
          { assignedToId: { in: memberIds }, isRecurring: true, recurringTemplateId: null },
          { collaborators: { some: { userId: { in: memberIds } } }, status: { not: 'COMPLETE' } },
          { collaborators: { some: { userId: { in: memberIds } } }, completedAt: { gte: weekStart } },
          { collaborators: { some: { userId: { in: memberIds } } }, dueDate: { gte: weekStart, lt: weekEnd } },
          { collaborators: { some: { userId: { in: memberIds } } }, isRecurring: true, recurringTemplateId: null },
        ],
      },
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true },
        },
        collaborators: {
          select: {
            id: true,
            userId: true,
            status: true,
          },
        },
        team: {
          select: { id: true, name: true },
        },
        category: {
          select: { id: true, name: true },
        },
        process: {
          select: { id: true, name: true },
        },
      },
      orderBy: { dueDate: 'asc' },
    });

    const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const FULL_DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

    // Rolling 7-day window starting from Today (0..6)
    const ROLLING_DAYS: any[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(startOfToday);
      d.setDate(d.getDate() + i);
      const dayIndex = d.getDay();
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayKey = DAY_KEYS[dayIndex];
      const shortName = DAY_LABELS[dayIndex].toUpperCase();
      const dateNum = d.getDate();
      const isToday = i === 0;

      ROLLING_DAYS.push({
        index: i,
        key: dateKey,
        dateKey,
        dayKey,
        dayIndex,
        isToday,
        label: isToday ? `${shortName} ${dateNum} • Today` : `${shortName} ${dateNum}`,
        shortLabel: DAY_LABELS[dayIndex],
        fullLabel: isToday ? `${FULL_DAY_LABELS[dayIndex]}, ${dateNum} (Today)` : `${FULL_DAY_LABELS[dayIndex]}, ${dateNum}`,
        dayName: FULL_DAY_LABELS[dayIndex],
      });
    }

    // Separate unallocated tasks belonging to this team
    const unallocatedTasks = tasks.filter(
      (t) => t.teamId === teamId && !t.assignedToId && t.status !== 'COMPLETE'
    );
    const unallocatedCount = unallocatedTasks.length;

    // Helper to calculate daily standard shift hours
    const getDailyShiftHours = (start?: string | null, end?: string | null, hpw?: number | null) => {
      if (start && end) {
        const [sh, sm] = start.split(':').map(Number);
        const [eh, em] = end.split(':').map(Number);
        if (!isNaN(sh) && !isNaN(eh)) {
          let diff = (eh + (em || 0) / 60) - (sh + (sm || 0) / 60);
          if (diff < 0) diff += 24;
          if (diff > 0) return Math.round(diff * 10) / 10;
        }
      }
      return hpw ? Math.round((hpw / 5) * 10) / 10 : 8;
    };

    // Safe helper to parse task estimated hours with consistent fallback
    const getTaskHours = (t: any): number => {
      if (t.estimatedHours === null || t.estimatedHours === undefined) return 0.5;
      const parsed = Number(t.estimatedHours);
      return isNaN(parsed) || parsed <= 0 ? 0.5 : parsed;
    };

    // Helper to identify recurring tasks vs one-off project tasks
    const isRecurringTask = (t: any): boolean =>
      Boolean(t.isRecurring || t.recurringTemplateId || (t.recurrencePattern && t.recurrencePattern !== 'NONE'));

    // Compute workload for each team member across active tasks
    const membersWorkload = await Promise.all(
      team.members.map(async (m) => {
        const memberUser = m.user;
        const allMemberTasksIncludingCompleted = tasks.filter(
          (t) =>
            t.assignedToId === memberUser.id ||
            t.collaborators?.some((c: any) => c.userId === memberUser.id)
        );
        const allMemberTasks = allMemberTasksIncludingCompleted.filter(
          (t) => t.status !== 'COMPLETE'
        );

        // Bounded to current week window: tasks due between weekStart and weekEnd
        const thisWeekMemberTasks = allMemberTasks.filter((t) => {
          const d = new Date(t.dueDate);
          return d >= weekStart && d < weekEnd;
        });
        const thisWeekTeamTasks = thisWeekMemberTasks.filter((t) => t.teamId === teamId);
        const otherWeekTeamTasks = thisWeekMemberTasks.filter((t) => t.teamId !== teamId);

        const memberTeams = (memberUser as any).teams || [];
        const isMultiTeam = memberTeams.length > 1;

        // Project virtual recurring workload for upcoming days without physical task clutter,
        // partitioned by team so recurring commitments are attributed to the correct team.
        // Only include templates that are active (status !== 'COMPLETE') or have an active incomplete instance.
        const rawMemberTemplates = allMemberTasksIncludingCompleted.filter(
          (t) => t.isRecurring && (!t.recurringTemplateId || t.status !== 'COMPLETE')
        );
        const memberTemplates = rawMemberTemplates.filter((tmpl) => {
          if (tmpl.status !== 'COMPLETE') return true;
          const hasActiveChild = tasks.some(
            (t) => t.status !== 'COMPLETE' && (t.id === tmpl.id || t.recurringTemplateId === tmpl.id)
          );
          return hasActiveChild;
        });
        // If a member belongs only to this team (not multi-team), any recurring template assigned to them
        // belongs to this team, correcting any stale or mismatched teamId on the root template.
        const thisTeamTemplates = memberTemplates.filter((t) => t.teamId === teamId || !isMultiTeam);
        const otherTeamTemplates = memberTemplates.filter((t) => t.teamId !== teamId && isMultiTeam);

        // Self-heal stale root template teamId for single-team members
        if (!isMultiTeam) {
          for (const tmpl of memberTemplates) {
            if (tmpl.teamId !== teamId && db.task?.update) {
              db.task.update({ where: { id: tmpl.id }, data: { teamId } }).catch(() => {});
            }
          }
        }

        const thisTeamVirtualWorkload = calculateVirtualRecurringWorkload({
          templates: thisTeamTemplates,
          existingTasks: allMemberTasksIncludingCompleted,
          windowStart: weekStart,
          windowEnd: weekEnd,
        });

        const otherTeamVirtualWorkload = calculateVirtualRecurringWorkload({
          templates: otherTeamTemplates,
          existingTasks: allMemberTasksIncludingCompleted,
          windowStart: weekStart,
          windowEnd: weekEnd,
        });

        // Weekly allocated project hours (strictly partitioned: one-off tasks vs recurring commitments)
        const thisTeamOneOffHours = thisWeekTeamTasks
          .filter((t) => !isRecurringTask(t))
          .reduce((sum, t) => sum + getTaskHours(t), 0);
        
        const seenThisTeamSeries = new Set<string>();
        const thisTeamConcreteRecurringHours = thisWeekTeamTasks
          .filter((t) => isRecurringTask(t))
          .filter((t) => {
            const sId = t.recurringTemplateId || t.id;
            const dayKey = new Date(t.dueDate).toISOString().split('T')[0];
            const key = `${sId}:${dayKey}`;
            if (seenThisTeamSeries.has(key)) return false;
            seenThisTeamSeries.add(key);
            return true;
          })
          .reduce((sum, t) => sum + getTaskHours(t), 0);

        const otherTeamOneOffHours = otherWeekTeamTasks
          .filter((t) => !isRecurringTask(t))
          .reduce((sum, t) => sum + getTaskHours(t), 0);
        
        const seenOtherTeamSeries = new Set<string>();
        const otherTeamConcreteRecurringHours = otherWeekTeamTasks
          .filter((t) => isRecurringTask(t))
          .filter((t) => {
            const sId = t.recurringTemplateId || t.id;
            const dayKey = new Date(t.dueDate).toISOString().split('T')[0];
            const key = `${sId}:${dayKey}`;
            if (seenOtherTeamSeries.has(key)) return false;
            seenOtherTeamSeries.add(key);
            return true;
          })
          .reduce((sum, t) => sum + getTaskHours(t), 0);

        const thisTeamProjectHours = thisTeamOneOffHours;
        const otherTeamProjectHours = otherTeamOneOffHours;

        const thisTeamRecurringHours = thisTeamConcreteRecurringHours + thisTeamVirtualWorkload.totalProjectedHours;
        const otherTeamRecurringHours = otherTeamConcreteRecurringHours + otherTeamVirtualWorkload.totalProjectedHours;

        const thisTeamWeeklyHours = Math.round((thisTeamProjectHours + thisTeamRecurringHours) * 10) / 10;
        const otherTeamWeeklyHours = Math.max(0, Math.round((otherTeamProjectHours + otherTeamRecurringHours) * 10) / 10);

        const weeklyProjectHours = Math.round((thisTeamProjectHours + otherTeamProjectHours) * 10) / 10;
        const recurringCommittedHours = Math.round((thisTeamRecurringHours + otherTeamRecurringHours) * 10) / 10;
        const totalAllocated = Math.round((thisTeamWeeklyHours + otherTeamWeeklyHours) * 10) / 10;

        // Total lifetime backlog hours (all active tasks across past, present, and future)
        const totalBacklogHours = Math.round(
          allMemberTasks.reduce((sum, t) => sum + getTaskHours(t), 0) * 10
        ) / 10;

        const defaultLunch = team.company?.defaultLunchMinutes ?? 60;
        const isLunchPaid = team.company?.isLunchPaid ?? true;
        const memberLunch = memberUser.lunchMinutes ?? defaultLunch;

        const availableHours = calculateWeeklyAvailableHours({
          hoursPerWeek: memberUser.hoursPerWeek || 40,
          lunchMinutes: memberLunch,
          companyDefaultLunchMinutes: defaultLunch,
          workingDaysCount: 5,
          isLunchPaid,
        });

        const dailyStandardHours = calculateDailyShiftHours({
          shiftStart: memberUser.shiftStart,
          shiftEnd: memberUser.shiftEnd,
          lunchMinutes: memberLunch,
          companyDefaultLunchMinutes: defaultLunch,
          hoursPerWeek: memberUser.hoursPerWeek,
        });

        const overdueCount = allMemberTasks.filter(
          (t) => (t as any).isRollover || new Date(t.dueDate) < now
        ).length;

        const isWorkingDay = (userWorkingDaysJson?: string | null, dayName?: string, dayIndex?: number): boolean => {
          if (userWorkingDaysJson) {
            try {
              const parsed = JSON.parse(userWorkingDaysJson);
              if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.some((d: string) => d.toLowerCase() === (dayName || '').toLowerCase());
              }
            } catch {}
          }
          return dayIndex !== 0 && dayIndex !== 6;
        };

        // Build rolling 7-day breakdown with project vs recurring split
        const dailyCapacity: Record<string, any> = {};
        ROLLING_DAYS.forEach((day) => {
          const dayActiveTasks = allMemberTasks.filter((t) => {
            const d = new Date(t.dueDate);
            const taskDateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            return taskDateKey === day.dateKey;
          });

          // Tasks completed on or attributed to this date
          const dayCompletedTasks = allMemberTasksIncludingCompleted.filter((t) => {
            if (t.status !== 'COMPLETE') return false;
            if (t.completedAt) {
              const c = new Date(t.completedAt);
              const compDateKey = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`;
              if (compDateKey === day.dateKey) return true;
            }
            const d = new Date(t.dueDate);
            const dueDateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            return dueDateKey === day.dateKey;
          });

          const dayCompletedHours = Math.round(
            dayCompletedTasks.reduce((sum, t) => sum + getTaskHours(t), 0) * 10
          ) / 10;

          const dayOneOffTasks = dayActiveTasks.filter((t) => !isRecurringTask(t));
          
          const seenDaySeries = new Set<string>();
          const dayConcreteRecurringTasks = dayActiveTasks
            .filter((t) => isRecurringTask(t))
            .filter((t) => {
              const sId = t.recurringTemplateId || t.id;
              if (seenDaySeries.has(sId)) return false;
              seenDaySeries.add(sId);
              return true;
            });

          const dayThisTeamProjectHours = dayOneOffTasks
            .filter((t) => t.teamId === teamId)
            .reduce((sum, t) => sum + getTaskHours(t), 0);
          const dayOtherTeamProjectHours = dayOneOffTasks
            .filter((t) => t.teamId !== teamId)
            .reduce((sum, t) => sum + getTaskHours(t), 0);

          const dayThisTeamConcreteRecurringHours = dayConcreteRecurringTasks
            .filter((t) => t.teamId === teamId)
            .reduce((sum, t) => sum + getTaskHours(t), 0);
          const dayOtherTeamConcreteRecurringHours = dayConcreteRecurringTasks
            .filter((t) => t.teamId !== teamId)
            .reduce((sum, t) => sum + getTaskHours(t), 0);

          const dayThisTeamVirtualRecurringHours =
            thisTeamVirtualWorkload.occurrencesByDateKey?.[day.dateKey] ||
            thisTeamVirtualWorkload.occurrencesByDay?.[day.dayKey] ||
            0;
          const dayOtherTeamVirtualRecurringHours =
            otherTeamVirtualWorkload.occurrencesByDateKey?.[day.dateKey] ||
            otherTeamVirtualWorkload.occurrencesByDay?.[day.dayKey] ||
            0;

          const dayThisTeamRecurringHours = dayThisTeamConcreteRecurringHours + dayThisTeamVirtualRecurringHours;
          const dayOtherTeamRecurringHours = dayOtherTeamConcreteRecurringHours + dayOtherTeamVirtualRecurringHours;

          const dayProjectHours = dayThisTeamProjectHours + dayOtherTeamProjectHours;
          const dayRecurringHours = dayThisTeamRecurringHours + dayOtherTeamRecurringHours;
          const dayThisTeamHours = Math.round((dayThisTeamProjectHours + dayThisTeamRecurringHours) * 10) / 10;
          const dayOtherTeamHours = Math.round((dayOtherTeamProjectHours + dayOtherTeamRecurringHours) * 10) / 10;

          // Allocated hours includes completed tasks + remaining active project + recurring commitments
          const dayAllocatedHours = Math.round((dayCompletedHours + dayProjectHours + dayRecurringHours) * 10) / 10;
          const dayAvailableHours = isWorkingDay((memberUser as any).workingDays, day.dayName, day.dayIndex)
            ? dailyStandardHours
            : 0;
          const dayUtilPercent = dayAvailableHours > 0
            ? Math.round((dayAllocatedHours / dayAvailableHours) * 100)
            : (dayAllocatedHours > 0 ? 100 : 0);

          // Deduplicate concrete recurring tasks for this day so multiple instances never clutter the day
          const seenDayRecurringSeries = new Set<string>();
          const dedupedDayTasks = dayActiveTasks.filter((t) => {
            if (!isRecurringTask(t)) return true;
            const seriesId = t.recurringTemplateId || (t.title || '').trim().toLowerCase();
            const key = `${memberUser.id}:${seriesId}`;
            if (seenDayRecurringSeries.has(key)) return false;
            seenDayRecurringSeries.add(key);
            return true;
          });

          const dayRolloverHours = Math.round(
            dedupedDayTasks.filter((t) => (t as any).isRollover).reduce((sum, t) => sum + getTaskHours(t), 0) * 10
          ) / 10;

          // Never emit virtual projected recurring tasks on Today's date;
          // Today's date must only display actual concrete tasks.
          const rawDayProjectedTasks = day.isToday
            ? []
            : [
                ...(thisTeamVirtualWorkload.projectedTasksByDateKey?.[day.dateKey] || thisTeamVirtualWorkload.projectedTasksByDay?.[day.dayKey] || []),
                ...(otherTeamVirtualWorkload.projectedTasksByDateKey?.[day.dateKey] || otherTeamVirtualWorkload.projectedTasksByDay?.[day.dayKey] || []),
              ];

          // Prevent projected tasks from duplicating any existing concrete recurring task for this member
          const dayProjectedTasks = rawDayProjectedTasks.filter((pt: any) => {
            const seriesId = pt.recurringTemplateId || pt.realTaskId || (pt.title || '').trim().toLowerCase();
            const key = `${memberUser.id}:${seriesId}`;
            return !seenDayRecurringSeries.has(key);
          });

          const combinedDayTasks = [
            ...maskConfidentialTasks(dedupedDayTasks, actor.id),
            ...dayProjectedTasks,
          ];

          const capacityItem = {
            dayKey: day.dayKey,
            dateKey: day.dateKey,
            dayLabel: day.label,
            fullLabel: day.fullLabel,
            dayIndex: day.dayIndex,
            isToday: day.isToday,
            allocatedHours: dayAllocatedHours,
            completedHours: dayCompletedHours,
            projectHours: Math.round(dayProjectHours * 10) / 10,
            recurringHours: Math.round(dayRecurringHours * 10) / 10,
            rolloverHours: dayRolloverHours,
            thisTeamHours: dayThisTeamHours,
            otherTeamHours: dayOtherTeamHours,
            availableHours: dayAvailableHours,
            utilPercent: dayUtilPercent,
            taskCount: combinedDayTasks.length,
            completedTaskCount: dayCompletedTasks.length,
            tasks: combinedDayTasks,
          };

          dailyCapacity[day.dateKey] = capacityItem;
          dailyCapacity[day.dayKey] = capacityItem;
        });

        const todayKey = ROLLING_DAYS[0].dateKey;
        const todayCap = dailyCapacity[todayKey] || {
          allocatedHours: 0,
          completedHours: 0,
          availableHours: dailyStandardHours,
          projectHours: 0,
          recurringHours: 0,
          rolloverHours: 0,
          thisTeamHours: 0,
          otherTeamHours: 0,
          taskCount: 0,
          completedTaskCount: 0,
        };

        const weeklyBreakHours = Math.round(((memberLunch / 60) * 5) * 10) / 10;
        const weeklyBreakMinutes = memberLunch * 5;

        return {
          user: {
            id: memberUser.id,
            name: memberUser.name,
            email: memberUser.email,
            role: memberUser.role,
            profileImage: memberUser.profileImage,
            shiftStart: memberUser.shiftStart || '09:00',
            shiftEnd: memberUser.shiftEnd || '17:00',
            hoursPerWeek: memberUser.hoursPerWeek || 40,
            lunchMinutes: memberLunch,
            leaveStart: memberUser.leaveStart,
            leaveEnd: memberUser.leaveEnd,
            leaveReason: (isManagement || actor.id === memberUser.id) ? memberUser.leaveReason : null,
            skills: memberUser.skills?.map((us: any) => us.skill) || [],
          },
          isLeader: Boolean(m.isLeader),
          isManager: Boolean(m.isLeader),
          isMultiTeam,
          availableHours,
          allocatedHours: totalAllocated,
          completedHours: todayCap.completedHours || 0,
          completedTaskCount: todayCap.completedTaskCount || 0,
          projectTaskHours: Math.round(weeklyProjectHours * 10) / 10,
          recurringCommittedHours: Math.round(recurringCommittedHours * 10) / 10,
          rolloverHours: todayCap.rolloverHours,
          thisTeamHours: Math.round(thisTeamWeeklyHours * 10) / 10,
          otherTeamHours: Math.round(otherTeamWeeklyHours * 10) / 10,
          remainingHours: Math.max(0, Math.round((availableHours - totalAllocated) * 10) / 10),
          taskCount: allMemberTasks.length,
          todayCapacity: todayCap,
          weeklyAllocatedHours: totalAllocated,
          weeklyAvailableHours: availableHours,
          backlogHours: totalBacklogHours,
          overdueCount,
          dailyStandardHours,
          dailyCapacity,
          weeklyBreakHours,
          weeklyBreakMinutes,
          isLunchPaid,
          tasks: maskConfidentialTasks(allMemberTasks, actor.id),
        };
      })
    );

    return NextResponse.json({
      team: {
        id: team.id,
        name: team.name,
        leaders,
        leaderIds: leaders.map((l) => l.id),
        manager: leaders[0] || null,
        managerId: leaders[0]?.id || null,
      },
      unallocatedCount,
      unallocatedTasks: maskConfidentialTasks(unallocatedTasks, actor.id),
      membersWorkload,
      rollingDays: ROLLING_DAYS,
      teamTasks: maskConfidentialTasks(tasks, actor.id),
    });
  } catch (error: any) {
    console.error('Error fetching team workload & tasks:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
