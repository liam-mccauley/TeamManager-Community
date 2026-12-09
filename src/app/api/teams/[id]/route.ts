import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, isManagerOrAbove } from '@/lib/auth-helpers';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const team = await db.team.findUnique({
    where: { id },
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
  });

  if (!team) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isManagement = isManagerOrAbove(actor.role);
  const isActorMemberOrLeader = (team.members || []).some((m) => m.userId === actor.id);
  if (!isManagement && !isActorMemberOrLeader) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  const leaders = (team.members || []).filter((m) => m.isLeader).map((m) => m.user);
  const isActorLeader = (team.members || []).some((m) => m.userId === actor.id && m.isLeader);

  return NextResponse.json({
    ...team,
    leaders,
    leaderIds: leaders.map((l) => l.id),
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
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const team = await db.team.findUnique({
    where: { id },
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

  if (!team) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isManagement = isManagerOrAbove(actor.role);
  const isActorMemberOrLeader = (team.members || []).some((m) => m.userId === actor.id);
  if (!isManagement && !isActorMemberOrLeader) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  const isTeamLeader = team.members.some((m) => m.userId === actor.id && m.isLeader);

  if (!isManagement && !isTeamLeader) {
    return new NextResponse('Forbidden: Only team leaders, managers, and administrators can modify teams', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, leaderIds, managerId, icon } = body;

    const data: any = {};
    if (name !== undefined) data.name = name;
    if (icon !== undefined) data.icon = icon ? icon.trim() : 'users';

    // Only Management (Super Admin, Company Admin, Manager) can assign/remove Team Leaders
    const hasLeaderChanges = leaderIds !== undefined || managerId !== undefined;
    if (hasLeaderChanges && !isManagement) {
      return new NextResponse('Forbidden: Only managers and company administrators can assign team leaders', { status: 403 });
    }

    if (Object.keys(data).length > 0) {
      await db.team.update({
        where: { id },
        data,
      });
    }

    if (hasLeaderChanges && isManagement) {
      const targetLeaderIds: string[] = Array.isArray(leaderIds)
        ? leaderIds
        : (managerId ? [managerId] : []);
      const cleanLeaderIds = Array.from(new Set(targetLeaderIds.filter(Boolean)));

      // Ensure all leaders are members with isLeader: true
      for (const leaderId of cleanLeaderIds) {
        await db.teamMember.upsert({
          where: { userId_teamId: { userId: leaderId, teamId: id } },
          update: { isLeader: true },
          create: { userId: leaderId, teamId: id, isLeader: true },
        });
      }

      // Demote any existing leaders not in cleanLeaderIds
      await db.teamMember.updateMany({
        where: {
          teamId: id,
          isLeader: true,
          userId: { notIn: cleanLeaderIds },
        },
        data: { isLeader: false },
      });
    }

    const updatedTeam = await db.team.findUnique({
      where: { id },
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

    const leaders = (updatedTeam?.members || []).filter((m) => m.isLeader).map((m) => m.user);

    return NextResponse.json({
      ...updatedTeam,
      leaders,
      leaderIds: leaders.map((l) => l.id),
      manager: leaders[0] || null,
      managerId: leaders[0]?.id || null,
    });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Admin/Super Admin can delete teams
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  const team = await db.team.findUnique({
    where: { id },
  });

  if (!team) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    // 1. Delete all team members
    await db.teamMember.deleteMany({
      where: { teamId: id },
    });

    // 2. Delete tasks assigned to this team
    await db.task.deleteMany({
      where: { teamId: id },
    });

    // 3. Delete the team
    await db.team.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Team deleted' }, { status: 200 });
  } catch (error: any) {
    console.error('Error deleting team:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
