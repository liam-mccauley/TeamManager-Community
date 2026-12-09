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
  });

  if (!team) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isManagement = isManagerOrAbove(actor.role);

  const members = await db.teamMember.findMany({
    where: { teamId: id },
    include: {
      user: {
        select: { id: true, name: true, email: true, role: true, profileImage: true },
      },
    },
  });

  if (!isManagement) {
    const isActorMember = members.some((m) => m.userId === actor.id);
    if (!isActorMember) {
      return new NextResponse('Forbidden', { status: 403 });
    }
  }

  return NextResponse.json(members);
}

export async function POST(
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
  const isTeamLeader = team.members.some((m) => m.userId === actor.id && m.isLeader);

  if (!isManagement && !isTeamLeader) {
    return new NextResponse('Forbidden: Only team leaders, managers, and administrators can manage team members', { status: 403 });
  }

  try {
    const body = await request.json();
    const { userId, isLeader = false } = body;

    if (!userId) {
      return new NextResponse('Missing required fields', { status: 400 });
    }

    // Only Management can designate a new Team Leader
    if (isLeader && !isManagement) {
      return new NextResponse('Forbidden: Only managers and administrators can assign team leaders', { status: 403 });
    }

    const targetUser = await db.user.findUnique({
      where: { id: userId },
    });

    if (!targetUser) {
      return new NextResponse('User Not Found', { status: 404 });
    }

    if (!hasAccessToTenant(actor, targetUser)) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    // Check if user is already a member of this team
    const existingMember = await db.teamMember.findUnique({
      where: { userId_teamId: { userId, teamId: id } },
    });

    if (existingMember) {
      return NextResponse.json(
        { error: 'User is already a member of this team' },
        { status: 409 }
      );
    }

    // Add user to team
    const member = await db.teamMember.create({
      data: {
        userId,
        teamId: id,
        isLeader: Boolean(isLeader),
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true, profileImage: true },
        },
      },
    });

    return NextResponse.json(member, { status: 201 });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
