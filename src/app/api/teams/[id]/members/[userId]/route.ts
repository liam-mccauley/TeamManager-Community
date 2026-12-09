import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, isManagerOrAbove } from '@/lib/auth-helpers';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Management can toggle Team Leader status
  if (!isManagerOrAbove(actor.role)) {
    return new NextResponse('Forbidden: Only managers and administrators can assign team leaders', { status: 403 });
  }

  const { id: teamId, userId } = await params;

  const team = await db.team.findUnique({
    where: { id: teamId },
  });

  if (!team) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const teamMember = await db.teamMember.findUnique({
    where: {
      userId_teamId: {
        userId,
        teamId,
      },
    },
  });

  if (!teamMember) {
    return new NextResponse('Member Not Found', { status: 404 });
  }

  try {
    const body = await request.json();
    const { isLeader } = body;

    const updated = await db.teamMember.update({
      where: {
        userId_teamId: {
          userId,
          teamId,
        },
      },
      data: {
        isLeader: Boolean(isLeader),
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true, profileImage: true },
        },
      },
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId, userId } = await params;

  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      members: true,
    },
  });

  if (!team) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isManagement = isManagerOrAbove(actor.role);
  const isTeamLeader = team.members?.some((m) => m.userId === actor.id && m.isLeader) ?? false;

  if (!isManagement && !isTeamLeader) {
    return new NextResponse('Forbidden: Only team leaders, managers, and administrators can manage team members', { status: 403 });
  }

  const teamMember = await db.teamMember.findUnique({
    where: {
      userId_teamId: {
        userId,
        teamId,
      },
    },
    include: {
      user: {
        select: { id: true, role: true },
      },
    },
  });

  if (!teamMember) {
    return new NextResponse('Member Not Found', { status: 404 });
  }

  // If actor is a Team Leader (role USER), they cannot remove another Team Leader or a Manager/Admin
  if (!isManagement) {
    if (teamMember.isLeader) {
      return new NextResponse('Forbidden: Team leaders cannot remove other team leaders', { status: 403 });
    }
    if (isManagerOrAbove(teamMember.user?.role || 'USER')) {
      return new NextResponse('Forbidden: Team leaders cannot remove managers or administrators', { status: 403 });
    }
  }

  await db.teamMember.delete({
    where: {
      userId_teamId: {
        userId,
        teamId,
      },
    },
  });

  return new NextResponse('Member Removed', { status: 200 });
}
