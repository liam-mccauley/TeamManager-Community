import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { isUserOnLeaveOnDate } from '@/lib/date-filters';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const teamId = searchParams.get('teamId');
  const dueDateStr = searchParams.get('dueDate');
  const skillIdsParam = searchParams.get('skillIds');

  if (!teamId) {
    return NextResponse.json({ error: 'teamId parameter is required' }, { status: 400 });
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

  const isManagement =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER';

  const company = db.company?.findUnique
    ? await db.company.findUnique({
        where: { id: team.companyId },
        select: { skillsEnabled: true },
      })
    : null;
  const skillsEnabled = company ? Boolean(company.skillsEnabled) : true;

  // Parse required skill IDs
  let requiredSkillIds: string[] = [];
  if (skillsEnabled && skillIdsParam) {
    try {
      if (skillIdsParam.startsWith('[')) {
        requiredSkillIds = JSON.parse(skillIdsParam);
      } else {
        requiredSkillIds = skillIdsParam.split(',').map((s) => s.trim()).filter(Boolean);
      }
    } catch {
      requiredSkillIds = skillIdsParam.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  // Fetch full skill details for the required skills
  const requiredSkills = requiredSkillIds.length > 0
    ? await db.skill.findMany({
        where: { id: { in: requiredSkillIds } },
        select: { id: true, name: true },
      })
    : [];

  const requiredSkillMap = new Map(requiredSkills.map((s) => [s.id, s.name]));

  // Assemble distinct members of the team
  const memberMap = new Map<string, any>();
  if (team.members) {
    team.members.forEach((m) => {
      if (m.user && !memberMap.has(m.user.id)) {
        memberMap.set(m.user.id, m.user);
      }
    });
  }

  const candidateUsers = Array.from(memberMap.values());
  const userIds = candidateUsers.map((u) => u.id);

  // Determine week boundary for workload calculation
  const targetDate = dueDateStr ? new Date(dueDateStr) : new Date();
  const day = targetDate.getDay();
  const diffToMonday = targetDate.getDate() - day + (day === 0 ? -6 : 1);
  const weekStart = new Date(targetDate);
  weekStart.setDate(diffToMonday);
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  // Fetch non-completed task hours for these users in this week
  const openTasks = await db.task.findMany({
    where: {
      companyId: team.companyId,
      assignedToId: { in: userIds },
      status: { not: 'COMPLETE' },
      dueDate: {
        gte: weekStart,
        lt: weekEnd,
      },
    },
    select: {
      assignedToId: true,
      estimatedHours: true,
    },
  });

  const workloadHoursByUser = new Map<string, number>();
  openTasks.forEach((t) => {
    if (t.assignedToId) {
      const current = workloadHoursByUser.get(t.assignedToId) || 0;
      workloadHoursByUser.set(t.assignedToId, current + (t.estimatedHours || 0.5));
    }
  });

  // Evaluate each candidate
  const evaluatedCandidates = candidateUsers.map((user) => {
    const userSkillIds = new Set((user.skills || []).map((us: any) => us.skillId || us.skill?.id));
    const matchedSkills: string[] = [];
    const missingSkills: string[] = [];

    requiredSkills.forEach((reqSkill) => {
      if (userSkillIds.has(reqSkill.id)) {
        matchedSkills.push(reqSkill.name);
      } else {
        missingSkills.push(reqSkill.name);
      }
    });

    const is100PercentMatch = requiredSkills.length === 0 || missingSkills.length === 0;
    const onLeave = isUserOnLeaveOnDate(user, dueDateStr || undefined);

    const allocatedHours = workloadHoursByUser.get(user.id) || 0;
    const availableHours = user.hoursPerWeek || 40;
    const remainingHours = Math.round((availableHours - allocatedHours) * 10) / 10;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      profileImage: user.profileImage,
      leaveStart: user.leaveStart,
      leaveEnd: user.leaveEnd,
      leaveReason: (isManagement || actor.id === user.id) ? user.leaveReason : null,
      onLeave,
      matchedSkills,
      missingSkills,
      is100PercentMatch,
      allocatedHours,
      availableHours,
      remainingHours,
      skills: (user.skills || []).map((us: any) => us.skill),
    };
  });

  const recommended: typeof evaluatedCandidates = [];
  const other: typeof evaluatedCandidates = [];

  evaluatedCandidates.forEach((cand) => {
    if (cand.is100PercentMatch && !cand.onLeave) {
      recommended.push(cand);
    } else {
      other.push(cand);
    }
  });

  // Sort recommended by highest remaining hours (least busy) first
  recommended.sort((a, b) => {
    if (b.remainingHours !== a.remainingHours) {
      return b.remainingHours - a.remainingHours;
    }
    return a.name.localeCompare(b.name);
  });

  // Sort other by most matched skills first, then name
  other.sort((a, b) => {
    if (b.matchedSkills.length !== a.matchedSkills.length) {
      return b.matchedSkills.length - a.matchedSkills.length;
    }
    return a.name.localeCompare(b.name);
  });

  // Find other teams with qualified members if required skills exist
  const otherTeamsWithQualifiedMembers: Array<{ teamId: string; teamName: string; qualifiedCount: number }> = [];

  if (requiredSkillIds.length > 0) {
    const qualifiedExternalUsers = await db.user.findMany({
      where: {
        companyId: team.companyId,
        id: { notIn: userIds },
        AND: requiredSkillIds.map((sId) => ({
          skills: {
            some: {
              skillId: sId,
            },
          },
        })),
      },
      include: {
        teams: {
          where: {
            team: { companyId: team.companyId },
          },
          include: {
            team: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });

    const teamCounts = new Map<string, { teamName: string; count: number }>();
    qualifiedExternalUsers.forEach((qu) => {
      // Don't count if on leave
      if (isUserOnLeaveOnDate(qu, dueDateStr || undefined)) return;

      qu.teams.forEach((tm) => {
        if (tm.team && tm.team.id !== teamId) {
          const existing = teamCounts.get(tm.team.id) || { teamName: tm.team.name, count: 0 };
          existing.count += 1;
          teamCounts.set(tm.team.id, existing);
        }
      });
    });

    teamCounts.forEach((val, tId) => {
      otherTeamsWithQualifiedMembers.push({
        teamId: tId,
        teamName: val.teamName,
        qualifiedCount: val.count,
      });
    });
  }

  return NextResponse.json({
    teamId,
    requiredSkills,
    recommended,
    other,
    otherTeamsWithQualifiedMembers,
  });
}
