/**
 * Operations overview API: aggregates today's planned vs completed workload
 * and shift capacity across all teams the actor manages.
 */
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter, isManagerOrAbove } from '@/lib/auth-helpers';
import { maskConfidentialTasks } from '@/lib/task-privacy';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';
import { calculateDailyShiftHours } from '@/lib/workload';
import { syncOverdueRollovers } from '@/lib/rollover';

export async function GET(request: Request) {
  try {
    const actor = await getSessionUser();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
    }

    // Allowed for Super Admin, Company Admin, Manager, and Admin
    if (
      actor.role !== 'SUPER_ADMIN' &&
      actor.role !== 'COMPANY_ADMIN' &&
      actor.role !== 'MANAGER' &&
      actor.role !== 'ADMIN'
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const where = applyTenantFilter(actor);

    const teams = await db.team.findMany({
      where,
      include: {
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
                workingDays: true,
                skills: {
                  where: actor.companyId ? { skill: { companyId: actor.companyId } } : undefined,
                  include: {
                    skill: true,
                  },
                },
              },
            },
          },
        },
        tasks: {
          include: {
            assignedTo: {
              select: { id: true, name: true, email: true },
            },
            collaborators: {
              select: { userId: true },
            },
            category: {
              select: { id: true, name: true },
            },
            process: {
              select: { id: true, name: true },
            },
          },
          orderBy: { dueDate: 'asc' },
        },
      },
    });

    if (actor.companyId) {
      await syncOverdueRollovers({ companyId: actor.companyId }).catch(() => {});
    }

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
    const accessibleTeamIds = await getHierarchicalTeamIds(actor);

    const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const todayDayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()];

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

    // Aggregate operations stats per team
    const teamsOverview = (teams || []).map((team) => {
      const rawTasks = team.tasks || [];
      const maskedTasks = maskConfidentialTasks(rawTasks, actor.id);
      const totalTasks = maskedTasks.length;
      const notStarted = maskedTasks.filter((t) => t.status === 'NOT_STARTED').length;
      const inProgress = maskedTasks.filter((t) => t.status === 'IN_PROGRESS').length;
      const supportRequired = maskedTasks.filter((t) => t.status === 'SUPPORT_REQUIRED').length;
      const complete = maskedTasks.filter((t) => t.status === 'COMPLETE').length;

      const overdueTasks = maskedTasks.filter(
        (t) => t.status !== 'COMPLETE' && ((t as any).isRollover || (t.dueDate && new Date(t.dueDate) < now))
      );
      const overdueCount = overdueTasks.length;

      const totalEstimatedHours = maskedTasks.reduce(
        (sum, t) => sum + (Number(t.estimatedHours) || 0.5),
        0
      );

      // Today's active tasks
      const todayActiveTasks = maskedTasks.filter((t) => {
        if (t.status === 'COMPLETE') return false;
        if ((t as any).isRollover) return true;
        const d = new Date(t.dueDate);
        return d >= startOfToday && d < startOfTomorrow;
      });

      const activeEstimatedHours = todayActiveTasks.reduce(
        (sum, t) => sum + (Number(t.estimatedHours) || 0.5),
        0
      );

      // Include today's completed tasks to maintain full-day capacity visibility
      const todayCompletedTasks = maskedTasks.filter((t) => {
        if (t.status !== 'COMPLETE') return false;
        if (t.completedAt) {
          const compDate = new Date(t.completedAt);
          if (compDate >= startOfToday && compDate < startOfTomorrow) return true;
        }
        const d = new Date(t.dueDate);
        return d >= startOfToday && d < startOfTomorrow;
      });

      const todayCompletedHours = todayCompletedTasks.reduce(
        (sum, t) => sum + (Number(t.estimatedHours) || 0.5),
        0
      );

      const todayTotalAllocatedHours = activeEstimatedHours + todayCompletedHours;

      const completionRate = totalTasks > 0 ? Math.round((complete / totalTasks) * 100) : 0;

      // Calculate daily capacity per member in this team
      const validMembers = (team.members || []).filter((tm) => tm && tm.user);
      const membersSummary = validMembers.map((tm) => {
        const u = tm.user!;
        const userTasks = maskedTasks.filter(
          (t) =>
            (t.assignedToId === u.id || t.collaborators?.some((c: any) => c.userId === u.id)) &&
            t.status !== 'COMPLETE'
        );
        const userDailyTasks = userTasks.filter((t) => {
          if ((t as any).isRollover) return true;
          const d = new Date(t.dueDate);
          return d >= startOfToday && d < startOfTomorrow;
        });
        const userDailyActiveHours = userDailyTasks.reduce(
          (sum, t) => sum + (Number(t.estimatedHours) || 0.5),
          0
        );

        // Tasks completed today by this user
        const userCompletedTodayTasks = maskedTasks.filter((t) => {
          if (t.status !== 'COMPLETE') return false;
          if (t.assignedToId !== u.id && !t.collaborators?.some((c: any) => c.userId === u.id)) return false;
          if (t.completedAt) {
            const compDate = new Date(t.completedAt);
            if (compDate >= startOfToday && compDate < startOfTomorrow) return true;
          }
          const d = new Date(t.dueDate);
          return d >= startOfToday && d < startOfTomorrow;
        });

        const userDailyCompletedHours = userCompletedTodayTasks.reduce(
          (sum, t) => sum + (Number(t.estimatedHours) || 0.5),
          0
        );

        const userDailyAllocatedHours = userDailyActiveHours + userDailyCompletedHours;

        const userTotalBacklogHours = userTasks.reduce(
          (sum, t) => sum + (Number(t.estimatedHours) || 0.5),
          0
        );

        const dailyShiftHours = calculateDailyShiftHours({
          shiftStart: u.shiftStart,
          shiftEnd: u.shiftEnd,
          lunchMinutes: u.lunchMinutes,
          companyDefaultLunchMinutes: 60,
          hoursPerWeek: u.hoursPerWeek,
        });

        const userDailyAvailableHours = isWorkingDay((u as any).workingDays, todayDayName, now.getDay())
          ? dailyShiftHours
          : 0;

        const userUtilisation = userDailyAvailableHours > 0
          ? Math.min(150, Math.round((userDailyAllocatedHours / userDailyAvailableHours) * 100))
          : (userDailyAllocatedHours > 0 ? 100 : 0);

        return {
          id: u.id,
          name: u.name || 'Team Member',
          email: u.email || '',
          role: u.role || 'USER',
          profileImage: u.profileImage,
          skills: u.skills?.map((us: any) => us.skill) || [],
          isLeader: Boolean(tm.isLeader),
          isManager: Boolean(tm.isLeader),
          activeTaskCount: userTasks.length,
          completedTodayTaskCount: userCompletedTodayTasks.length,
          allocatedHours: Math.round(userDailyAllocatedHours * 10) / 10,
          activeHours: Math.round(userDailyActiveHours * 10) / 10,
          completedHours: Math.round(userDailyCompletedHours * 10) / 10,
          backlogHours: Math.round(userTotalBacklogHours * 10) / 10,
          hoursPerWeek: u.hoursPerWeek && u.hoursPerWeek > 0 ? u.hoursPerWeek : 40,
          dailyAvailableHours: userDailyAvailableHours,
          utilisationPercent: userUtilisation,
          overdueCount: userTasks.filter((t) => (t as any).isRollover || (t.dueDate && new Date(t.dueDate) < now)).length,
        };
      });

      const totalAvailableHours = membersSummary.reduce(
        (sum, m) => sum + (m.dailyAvailableHours || 0),
        0
      );
      const teamUtilisation =
        totalAvailableHours > 0
          ? Math.round((todayTotalAllocatedHours / totalAvailableHours) * 100)
          : 0;

      const isManagement = isManagerOrAbove(actor.role);
      const isDirectLeader = validMembers.some((m) => (m.userId === actor.id || m.user?.id === actor.id) && m.isLeader);
      const isDirectMember = validMembers.some((m) => m.userId === actor.id || m.user?.id === actor.id);
      const canViewBoard = isManagement || isDirectMember || accessibleTeamIds.includes(team.id);

      const leaders = validMembers.filter((m) => m.isLeader).map((m) => m.user);

      return {
        id: team.id,
        name: team.name,
        canViewBoard,
        leaders,
        leaderIds: leaders.map((l) => l.id),
        managerId: leaders[0]?.id || null,
        manager: leaders[0] || null,
        memberCount: validMembers.length,
        stats: {
          totalTasks,
          notStarted,
          inProgress,
          supportRequired,
          complete,
          overdueCount,
          totalEstimatedHours,
          activeEstimatedHours,
          completionRate,
          teamUtilisation,
          totalAvailableHours,
        },
        members: membersSummary,
        activeTasks: maskedTasks.filter((t) => t.status !== 'COMPLETE'),
        recentTasks: maskedTasks.slice(0, 5),
      };
    });

    // Global KPIs across all teams
    const globalSummary = {
      totalTeams: teamsOverview.length,
      totalMembers: teamsOverview.reduce((acc, t) => acc + (t.members?.length || 0), 0),
      totalTasks: teamsOverview.reduce((acc, t) => acc + (t.stats?.totalTasks || 0), 0),
      activeTasks: teamsOverview.reduce(
        (acc, t) => acc + (t.activeTasks?.length || 0),
        0
      ),
      overdueTasks: teamsOverview.reduce(
        (acc, t) => acc + (t.stats?.overdueCount || 0),
        0
      ),
      supportRequiredTasks: teamsOverview.reduce(
        (acc, t) => acc + (t.stats?.supportRequired || 0),
        0
      ),
      completedTasks: teamsOverview.reduce(
        (acc, t) => acc + (t.stats?.complete || 0),
        0
      ),
      totalAllocatedHours: teamsOverview.reduce(
        (acc, t) => acc + (t.stats?.activeEstimatedHours || 0),
        0
      ),
      totalAvailableHours: teamsOverview.reduce(
        (acc, t) => acc + (t.stats?.totalAvailableHours || 0),
        0
      ),
    };

    return NextResponse.json({
      summary: globalSummary,
      teams: teamsOverview,
    });
  } catch (error: any) {
    console.error('Error fetching team operations data:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

