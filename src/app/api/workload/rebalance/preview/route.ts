import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { canUseSmartRebalancer, computeWorkloadRebalancePlan, rankCandidatesForTask, RebalanceMemberInput } from '@/lib/rebalancer';
import { isManagerOrAbove } from '@/lib/auth-helpers';
import { isUserOnLeaveOnDate } from '@/lib/date-filters';
import { calculateDailyShiftHours } from '@/lib/workload';

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const body = await request.json();
    const { teamId, date, overloadThreshold = 95 } = body;

    if (!teamId) {
      return NextResponse.json({ error: 'teamId is required' }, { status: 400 });
    }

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
        { error: 'Forbidden: Only managers can rebalance team workload' },
        { status: 403 }
      );
    }

    const company = db.company?.findUnique
      ? await db.company.findUnique({
          where: { id: team.companyId },
          select: { skillsEnabled: true, defaultLunchMinutes: true },
        })
      : null;
    const skillsEnabled = company ? Boolean(company.skillsEnabled) : true;

    // Target date bounds
    const targetDate = date ? new Date(date + 'T00:00:00.000Z') : new Date();
    const targetDateKey = `${targetDate.getUTCFullYear()}-${String(targetDate.getUTCMonth() + 1).padStart(2, '0')}-${String(targetDate.getUTCDate()).padStart(2, '0')}`;

    const startOfDay = new Date(targetDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const targetDayName = DAY_NAMES[targetDate.getUTCDay()];

    const memberIds = team.members.map((m) => m.userId);

    // Fetch concrete tasks for team members on target date
    const tasks = await db.task.findMany({
      where: {
        companyId: team.companyId,
        OR: [
          { teamId },
          { assignedToId: { in: memberIds } },
        ],
        dueDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      include: {
        assignedTo: {
          select: { id: true, name: true, profileImage: true },
        },
        requiredSkills: {
          include: { skill: true },
        },
        blockedBy: {
          select: {
            dependsOn: { select: { status: true } },
          },
        },
        collaborators: {
          select: { userId: true },
        },
      },
    });

    // Build member input structures
    const memberInputs: RebalanceMemberInput[] = team.members.map((m) => {
      const u = m.user;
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
      const isOnLeave = isUserOnLeaveOnDate(u as any, targetDate);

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

      const memberTasks = tasks.filter((t) => t.assignedToId === u.id && t.status !== 'COMPLETE');
      const allocatedHours = memberTasks.reduce((sum, t) => sum + (t.estimatedHours || 0.5), 0);

      const skillIds = (u.skills || []).map((s: any) => s.skillId || s.skill?.id).filter(Boolean);

      return {
        userId: u.id,
        userName: u.name || 'User',
        availableHours,
        allocatedHours,
        isOnLeave,
        skillIds,
      };
    });

    // Compute preview plan
    const plan = computeWorkloadRebalancePlan({
      members: memberInputs,
      tasks: tasks as any,
      skillsEnabled,
      overloadThreshold: Number(overloadThreshold) || 95,
      targetCeilingPercent: 85,
    });

    // Fetch allowed teams for cross-team reallocation:
    // Managers/Admins see all company teams; Team Leaders only see teams they lead.
    const isActorManagement = isManagerOrAbove(actor.role);
    const allowedTeamIds = isActorManagement
      ? undefined
      : (actor.ledTeamIds && actor.ledTeamIds.length > 0 ? actor.ledTeamIds : [teamId]);

    const allowedTeams = db.team?.findMany
      ? await db.team.findMany({
          where: {
            companyId: team.companyId,
            id: allowedTeamIds ? { in: allowedTeamIds } : undefined,
          },
          include: {
            members: {
              include: {
                user: {
                  select: { id: true, name: true, profileImage: true },
                },
              },
            },
          },
          orderBy: { name: 'asc' },
        })
      : [];

    const availableTeams = (allowedTeams || []).map((t: any) => ({
      id: t.id,
      name: t.name,
      members: (t.members || [])
        .map((m: any) => m.user)
        .filter(Boolean),
    }));

    // Enrich all uncompleted tasks with smart candidate rankings and current allocation metrics
    const enrichedTasks = tasks
      .filter((t) => t.status !== 'COMPLETE')
      .map((t) => {
        const assignedMember = memberInputs.find((m) => m.userId === t.assignedToId);
        const assignedToPercent = assignedMember && assignedMember.availableHours > 0
          ? Math.round((assignedMember.allocatedHours / assignedMember.availableHours) * 100)
          : 0;
        const isOverloadedAssignee = assignedToPercent > Number(overloadThreshold);
        const isUnallocated = !t.assignedToId;

        const requiredSkills = (t.requiredSkills || []).map((rs: any) => ({
          id: rs.skillId || rs.skill?.id,
          name: rs.skill?.name || 'Skill',
        }));

        const candidateSuggestions = rankCandidatesForTask({
          task: {
            estimatedHours: t.estimatedHours || 0.5,
            requiredSkills: t.requiredSkills,
          },
          members: memberInputs.map((m) => ({
            ...m,
            currentAllocated: m.allocatedHours,
          })),
          skillsEnabled,
        });

        const existingMove = plan.moves.find((m) => m.taskId === t.id);
        let suggestedMove = null;
        if (existingMove) {
          suggestedMove = {
            toUserId: existingMove.toUserId,
            toUserName: existingMove.toUserName,
            reason: 'Relieve overload (smart optimisation)',
          };
        } else if (isOverloadedAssignee || isUnallocated) {
          const topPick = candidateSuggestions.find(
            (c) => c.userId !== t.assignedToId && !c.isOnLeave && c.hasAllSkills && c.projectedPercent <= 95
          );
          if (topPick) {
            suggestedMove = {
              toUserId: topPick.userId,
              toUserName: topPick.userName,
              reason: isUnallocated ? 'Unallocated backlog assignment' : 'Balanced capacity & skill match',
            };
          }
        }

        return {
          id: t.id,
          title: t.title,
          priority: t.priority,
          status: t.status,
          dueDate: t.dueDate ? (typeof t.dueDate === 'string' ? t.dueDate : t.dueDate.toISOString()) : targetDate.toISOString(),
          estimatedHours: t.estimatedHours || 0.5,
          teamId: t.teamId || team.id,
          teamName: team.name,
          assignedToId: t.assignedToId || null,
          assignedToName: t.assignedTo?.name || assignedMember?.userName || null,
          assignedToProfileImage: t.assignedTo?.profileImage || null,
          assignedToPercent,
          isOverloadedAssignee,
          isUnallocated,
          requiredSkills,
          suggestedMove,
          candidateSuggestions,
        };
      });

    return NextResponse.json({
      teamId,
      date: targetDateKey,
      ...plan,
      tasks: enrichedTasks,
      availableTeams,
    });
  } catch (err: any) {
    console.error('Error in workload rebalance preview:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}
