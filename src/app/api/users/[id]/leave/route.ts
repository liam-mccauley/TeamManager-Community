import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, canManageUser } from '@/lib/auth-helpers';
import { maskConfidentialTasks } from '@/lib/task-privacy';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;
  const targetUser = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      companyId: true,
      leaveStart: true,
      leaveEnd: true,
      leaveReason: true,
    },
  });

  if (!targetUser) {
    return new NextResponse('User not found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, targetUser)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const startParam = searchParams.get('start') || searchParams.get('startDate');
  const endParam = searchParams.get('end') || searchParams.get('endDate');

  // Determine query window: either provided params or user's active leave
  const start = startParam ? new Date(startParam) : targetUser.leaveStart;
  const end = endParam ? new Date(endParam) : targetUser.leaveEnd;

  let overlappingTasks: any[] = [];

  if (start && end) {
    // Set start to start-of-day and end to end-of-day
    const startDate = new Date(start);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(end);
    endDate.setHours(23, 59, 59, 999);

    overlappingTasks = await db.task.findMany({
      where: {
        assignedToId: id,
        ...(actor.companyId ? { companyId: actor.companyId } : {}),
        status: { not: 'COMPLETE' },
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            members: {
              select: {
                userId: true,
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    role: true,
                    leaveStart: true,
                    leaveEnd: true,
                  },
                },
              },
            },
          },
        },
        category: { select: { id: true, name: true } },
      },
      orderBy: { dueDate: 'asc' },
    });
  }

  const isSelf = actor.id === id;
  const isManagement =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER';
  const canSeeReason = isSelf || isManagement || (await canManageUser(actor, id));

  return NextResponse.json({
    user: {
      ...targetUser,
      leaveReason: canSeeReason ? targetUser.leaveReason : null,
    },
    leave: {
      leaveStart: targetUser.leaveStart,
      leaveEnd: targetUser.leaveEnd,
      leaveReason: canSeeReason ? targetUser.leaveReason : null,
    },
    tasks: maskConfidentialTasks(overlappingTasks, actor.id),
  });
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
  const targetUser = await db.user.findUnique({
    where: { id },
  });

  if (!targetUser) {
    return new NextResponse('User not found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, targetUser)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Permission check: Self, or Manager/Admin
  const isSelf = actor.id === id;
  const isPrivileged =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER';

  if (!isSelf && !isPrivileged) {
    return new NextResponse('Forbidden: You cannot modify this user\'s leave', { status: 403 });
  }

  try {
    const body = await request.json();
    const { leaveStart, leaveEnd, leaveReason, clearLeave } = body;

    let updateData: {
      leaveStart: Date | null;
      leaveEnd: Date | null;
      leaveReason: string | null;
    };

    if (clearLeave) {
      updateData = {
        leaveStart: null,
        leaveEnd: null,
        leaveReason: null,
      };
    } else {
      if (!leaveStart || !leaveEnd) {
        return new NextResponse('Bad Request: leaveStart and leaveEnd are required', { status: 400 });
      }

      const startDate = new Date(leaveStart);
      const endDate = new Date(leaveEnd);

      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
        return new NextResponse('Bad Request: Invalid date format', { status: 400 });
      }

      if (startDate > endDate) {
        return new NextResponse('Bad Request: Leave start date cannot be after end date', { status: 400 });
      }

      updateData = {
        leaveStart: startDate,
        leaveEnd: endDate,
        leaveReason: leaveReason?.trim() || null,
      };
    }

    // Update both User and CompanyMember
    const updatedUser = await db.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        leaveStart: true,
        leaveEnd: true,
        leaveReason: true,
      },
    });

    if (actor.companyId) {
      await db.companyMember.updateMany({
        where: { userId: id, companyId: actor.companyId },
        data: updateData,
      });
    }

    return NextResponse.json({
      success: true,
      user: updatedUser,
    });
  } catch (err: any) {
    console.error('Error updating leave:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  return POST(request, context);
}
