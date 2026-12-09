import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { canUseSmartRebalancer, RebalanceMemberInput } from '@/lib/rebalancer';
import { isUserOnLeaveOnDate } from '@/lib/date-filters';
import { calculateDailyShiftHours } from '@/lib/workload';
import {
  toLocalDateKey,
  selectTasksForDayReassignment,
  suggestRecipients,
} from '@/lib/day-reassignment';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId } = await params;

  try {
    const body = await request.json();
    const { userId, date } = body || {};

    if (!userId || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      return NextResponse.json(
        { error: 'Valid userId and YYYY-MM-DD date are required' },
        { status: 400 }
      );
    }

    const dateKey = date.trim();

    const team = await db.team.findUnique({
      where: { id: teamId },
      include: {
        members: {
          include: {
            user: {
              include: {
                skills: {
                  where: actor.companyId ? { skill: { companyId: actor.companyId } } : undefined,
                  include: { skill: true },
                },
              },
            },
          },
        },
      },
    });

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (!hasAccessToTenant(actor, team)) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    if (!canUseSmartRebalancer(actor, team)) {
      return NextResponse.json(
        { error: 'Forbidden: Only managers or team leaders can reassign a member day' },
        { status: 403 }
      );
    }

    const targetMember = team.members.find((m) => m.userId === userId || m.user?.id === userId);
    if (!targetMember) {
      return NextResponse.json(
        { error: 'Target user is not a member of this team' },
        { status: 400 }
      );
    }

    const company = db.company?.findUnique
      ? await db.company.findUnique({
          where: { id: team.companyId },
          select: { skillsEnabled: true, defaultLunchMinutes: true },
        })
      : null;
    const skillsEnabled = company ? company.skillsEnabled !== false : true;

    const [y, m, d] = dateKey.split('-').map(Number);
    const endOfSelectedDay = new Date(y, m - 1, d, 23, 59, 59, 999);
    const targetDayName = DAY_NAMES[endOfSelectedDay.getDay()];
    const todayKey = toLocalDateKey(new Date());

    const memberIds = team.members.map((mem) => mem.userId || mem.user?.id).filter(Boolean);

    // Query incomplete tasks for team members up to the end of the selected day
    const allTasks = await db.task.findMany({
      where: {
        companyId: team.companyId,
        status: { not: 'COMPLETE' },
        dueDate: { lte: endOfSelectedDay },
        OR: [
          { teamId },
          { assignedToId: { in: memberIds } },
          { collaborators: { some: { userId } } },
        ],
      },
      include: {
        assignedTo: {
          select: { id: true, name: true, profileImage: true },
        },
        collaborators: {
          select: { id: true, userId: true, status: true },
        },
        requiredSkills: {
          include: { skill: true },
        },
      },
      orderBy: { dueDate: 'asc' },
    });

    // Select reassignable tasks for `userId` on `dateKey`
    const selection = selectTasksForDayReassignment({
      tasks: allTasks as any,
      userId,
      dateKey,
      todayKey,
    });

    // Build candidate member inputs (excluding userId in final candidates list)
    const memberInputs: RebalanceMemberInput[] = team.members.map((mem) => {
      const u = mem.user;
      let workingDays: string[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      try {
        let parsed: any = u.workingDays;
        if (typeof parsed === 'string') {
          parsed = JSON.parse(parsed);
        }
        if (typeof parsed === 'string') {
          parsed = JSON.parse(parsed);
        }
        if (Array.isArray(parsed) && parsed.length > 0) {
          workingDays = parsed.map((item) => String(item));
        }
      } catch {
        workingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      }

      const isWorkingDay = workingDays.some(
        (dayStr) => String(dayStr).toLowerCase() === targetDayName.toLowerCase()
      );
      const isOnLeave = isUserOnLeaveOnDate(u as any, dateKey);

      let availableHours = 0;
      if (isWorkingDay && !isOnLeave) {
        availableHours = calculateDailyShiftHours({
          shiftStart: u.shiftStart,
          shiftEnd: u.shiftEnd,
          lunchMinutes: u.lunchMinutes,
          companyDefaultLunchMinutes: company?.defaultLunchMinutes ?? 60,
          hoursPerWeek: u.hoursPerWeek,
        });
      }

      const memberDayTasks = allTasks.filter(
        (t) =>
          t.assignedToId === u.id &&
          t.status !== 'COMPLETE' &&
          toLocalDateKey(t.dueDate) === dateKey
      );
      const allocatedHours =
        Math.round(
          memberDayTasks.reduce((sum, t) => sum + (t.estimatedHours || 0.5), 0) * 10
        ) / 10;

      const skillIds = (u.skills || [])
        .map((s: any) => s.skillId || s.skill?.id)
        .filter(Boolean);

      return {
        userId: u.id,
        userName: u.name || 'User',
        availableHours,
        allocatedHours,
        isOnLeave,
        skillIds,
      };
    });

    const combinedTasksWithRoles = [
      ...selection.assigned.map((t) => ({ ...t, role: 'ASSIGNEE' as const })),
      ...selection.collaborating.map((t) => ({ ...t, role: 'COLLABORATOR' as const })),
    ];

    const suggestionList = suggestRecipients({
      tasks: combinedTasksWithRoles,
      members: memberInputs,
      excludeUserId: userId,
      skillsEnabled,
    });

    const suggestionMap = new Map(suggestionList.map((s) => [s.taskId, s]));

    const responseTasks = combinedTasksWithRoles.map((t) => {
      const sug = suggestionMap.get(t.id);
      const taskDateKey = toLocalDateKey(t.dueDate);
      const isOverdue = Boolean(t.isRollover) || taskDateKey < todayKey;
      const isRecurring = Boolean(t.isRecurring || t.recurringTemplateId);

      return {
        id: t.id,
        title: t.title,
        priority: t.priority,
        status: t.status,
        dueDate:
          typeof t.dueDate === 'string' ? t.dueDate : t.dueDate.toISOString(),
        estimatedHours: t.estimatedHours || 0.5,
        role: t.role,
        isOverdue,
        isRecurring,
        assignedToId: t.assignedToId || null,
        assignedToName: t.assignedTo?.name || null,
        requiredSkills: (t.requiredSkills || []).map((rs: any) => ({
          id: rs.skillId || rs.skill?.id,
          name: rs.skill?.name || 'Skill',
        })),
        suggestedToUserId: sug ? sug.suggestedToUserId : null,
        suggestedToUserName: sug ? sug.suggestedToUserName : null,
        candidateSuggestions: sug ? sug.candidateSuggestions : [],
      };
    });

    const candidates = memberInputs.filter((m) => m.userId !== userId);

    return NextResponse.json({
      user: {
        id: targetMember.user.id,
        name: targetMember.user.name,
      },
      date: dateKey,
      tasks: responseTasks,
      confidentialCount: selection.confidentialCount,
      candidates,
    });
  } catch (err: any) {
    console.error('Error in reassign-day preview:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}
