import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter, isManagerOrAbove } from '@/lib/auth-helpers';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const memberOnly = searchParams.get('memberOnly') === 'true';
  const hierarchical = searchParams.get('hierarchical') === 'true';
  const isManagement = isManagerOrAbove(actor.role);

  let where: any = applyTenantFilter(actor);
  if (memberOnly) {
    where = {
      ...where,
      members: { some: { userId: actor.id } },
    };
  } else if (!isManagement || hierarchical) {
    const accessibleTeamIds = await getHierarchicalTeamIds(actor);
    where = {
      ...where,
      id: { in: accessibleTeamIds },
    };
  }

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
              leaveStart: true,
              leaveEnd: true,
              leaveReason: true,
            },
          },
        },
      },
    },
    orderBy: {
      name: 'asc',
    },
  });

  const sanitizedTeams = teams.map((team) => {
    const leaders = (team.members || []).filter((m) => m.isLeader).map((m) => m.user);
    const isActorLeader = (team.members || []).some((m) => m.userId === actor.id && m.isLeader);

    return {
      ...team,
      leaders,
      leaderIds: leaders.map((l) => l.id),
      // Backwards-compatible aliases for single manager consumer patterns
      manager: leaders[0] || null,
      managerId: leaders[0]?.id || null,
      members: (team.members || []).map((m) => {
        const canSee = isManagement || isActorLeader || m.user.id === actor.id;
        return {
          ...m,
          user: {
            ...m.user,
            leaveReason: canSee ? m.user.leaveReason : null,
          },
        };
      }),
    };
  });

  return NextResponse.json(sanitizedTeams);
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (!isManagerOrAbove(actor.role)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, leaderIds, managerId, siteId, icon } = body;

    if (!name || !siteId) {
      return new NextResponse('Missing required fields', { status: 400 });
    }

    // Verify site belongs to actor's company
    const site = await db.site.findUnique({
      where: { id: siteId },
    });
    if (!site || site.companyId !== actor.companyId) {
      return new NextResponse('Invalid site for this company', { status: 400 });
    }

    // Collect all designated team leader user IDs
    const rawLeaderIds: string[] = Array.isArray(leaderIds)
      ? leaderIds
      : (managerId ? [managerId] : []);
    const cleanLeaderIds = Array.from(new Set(rawLeaderIds.filter(Boolean)));

    // Verify leaders belong to actor's company
    for (const leaderId of cleanLeaderIds) {
      const leaderUser = await db.user.findUnique({
        where: { id: leaderId },
        include: {
          memberships: {
            where: { companyId: actor.companyId },
          },
        },
      });
      if (!leaderUser || (leaderUser.companyId !== actor.companyId && leaderUser.memberships.length === 0)) {
        return new NextResponse(`Invalid leader ${leaderId} for this company`, { status: 400 });
      }
    }

    const newTeam = await db.team.create({
      data: {
        name,
        icon: icon ? icon.trim() : 'users',
        companyId: actor.companyId,
        siteId: siteId,
        members: cleanLeaderIds.length > 0
          ? {
              create: cleanLeaderIds.map((userId) => ({
                userId,
                isLeader: true,
              })),
            }
          : undefined,
      },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true, profileImage: true },
            },
          },
        },
      },
    });

    const leaders = (newTeam.members || []).filter((m) => m.isLeader).map((m) => m.user);

    return NextResponse.json(
      {
        ...newTeam,
        leaders,
        leaderIds: leaders.map((l) => l.id),
        manager: leaders[0] || null,
        managerId: leaders[0]?.id || null,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Error creating team:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
