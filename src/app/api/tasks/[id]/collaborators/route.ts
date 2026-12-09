import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { logAudit } from '@/lib/audit';
import { computeOverallTaskStatus } from '@/lib/task-collaborators';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const task = await db.task.findUnique({
    where: { id },
    select: { id: true, companyId: true, isConfidential: true, assignedToId: true },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  // Confidential task protection: non-assignees must be an authorised collaborator or admin
  if (task.isConfidential && actor.id !== task.assignedToId && actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
    const isExistingCollaborator = await db.taskCollaborator.findFirst({
      where: { taskId: id, userId: actor.id },
    });
    if (!isExistingCollaborator) {
      return NextResponse.json({ collaborators: [] });
    }
  }

  const collaborators = await db.taskCollaborator.findMany({
    where: { taskId: id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          profileImage: true,
          role: true,
          teams: {
            where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
            include: {
              team: {
                select: { id: true, name: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return NextResponse.json({ collaborators });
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

  const task = await db.task.findUnique({
    where: { id },
    include: { team: true },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  // Confidential task protection: Only assigned employee or administrators can add collaborators
  if (task.isConfidential && actor.id !== task.assignedToId && actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
    return new NextResponse('Forbidden: Only the assigned owner can add collaborators to confidential tasks', { status: 403 });
  }

  // Authorisation check: creator, assignee, team leader, existing collaborator, or admin
  const isCreator = task.createdById === actor.id;
  const isAssignee = task.assignedToId === actor.id;
  const isTeamLeader = Boolean(task.teamId && actor.ledTeamIds?.includes(task.teamId));
  const isAdmin = actor.role === 'SUPER_ADMIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'MANAGER';
  const isExistingCollab = await db.taskCollaborator.findFirst({
    where: { taskId: id, userId: actor.id },
  });

  if (!isCreator && !isAssignee && !isTeamLeader && !isAdmin && !isExistingCollab) {
    return new NextResponse('Forbidden: You do not have permission to add collaborators to this task', { status: 403 });
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return new NextResponse('Invalid JSON body', { status: 400 });
  }

  const { userId } = body;
  if (!userId) {
    return new NextResponse('Missing userId', { status: 400 });
  }

  // Verify target user belongs to same company (primary or authorised membership)
  const targetUser = await db.user.findUnique({
    where: { id: userId },
    include: {
      memberships: {
        where: { companyId: task.companyId, isAuthorised: true },
      },
    },
  });

  if (!targetUser || (targetUser.companyId !== task.companyId && targetUser.memberships.length === 0)) {
    return new NextResponse('Target user not found or belongs to a different company', { status: 403 });
  }

  // Check if already a collaborator
  const existing = await db.taskCollaborator.findFirst({
    where: { taskId: id, userId },
  });

  if (existing) {
    return new NextResponse('User is already assigned as a collaborator on this task', { status: 400 });
  }

  // If task currently has assignedToId and no collaborators are yet registered,
  // seed existing assignee as the first collaborator
  const existingCollaboratorsCount = db.taskCollaborator?.count
    ? await db.taskCollaborator.count({ where: { taskId: id } })
    : ((await db.taskCollaborator.findMany({ where: { taskId: id } })) || []).length;

  if (existingCollaboratorsCount === 0 && task.assignedToId && task.assignedToId !== userId) {
    await db.taskCollaborator.create({
      data: {
        taskId: id,
        userId: task.assignedToId,
        status: task.status,
      },
    });
  }

  const newCollaborator = await db.taskCollaborator.create({
    data: {
      taskId: id,
      userId,
      status: 'NOT_STARTED',
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          profileImage: true,
          role: true,
          teams: {
            where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
            include: {
              team: {
                select: { id: true, name: true },
              },
            },
          },
        },
      },
    },
  });

  // Recompute overall task status
  const allCollaborators = await db.taskCollaborator.findMany({
    where: { taskId: id },
  });

  const updatedOverallStatus = computeOverallTaskStatus(allCollaborators);
  const taskUpdateData: { status?: any; assignedToId?: string } = {};
  if (!task.assignedToId) {
    taskUpdateData.assignedToId = userId;
  }
  if (task.status !== updatedOverallStatus) {
    taskUpdateData.status = updatedOverallStatus;
  }
  if (Object.keys(taskUpdateData).length > 0) {
    await db.task.update({
      where: { id },
      data: taskUpdateData,
    });
  }

  await logAudit({
    taskId: id,
    userId: actor.id,
    action: 'COLLABORATOR_ADDED',
    details: JSON.stringify({ userId, addedByName: actor.name }),
  });

  return NextResponse.json({
    collaborator: newCollaborator,
    overallStatus: updatedOverallStatus,
  }, { status: 201 });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const task = await db.task.findUnique({
    where: { id },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  const url = new URL(request.url);
  const userId = url.searchParams.get('userId');

  if (!userId) {
    return new NextResponse('Missing userId parameter', { status: 400 });
  }

  // Authorisation check: only manager, admin, creator, or the user themselves
  const isManagerOrAdmin = ['COMPANY_ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes(actor.role);
  const isCreator = task.createdById === actor.id;
  const isSelf = actor.id === userId;

  if (!isManagerOrAdmin && !isCreator && !isSelf) {
    return new NextResponse('Forbidden: You do not have permission to remove this collaborator', { status: 403 });
  }

  const existing = await db.taskCollaborator.findFirst({
    where: { taskId: id, userId },
  });

  if (!existing) {
    return new NextResponse('Collaborator not found on this task', { status: 404 });
  }

  await db.taskCollaborator.delete({
    where: { id: existing.id },
  });

  const remaining = await db.taskCollaborator.findMany({
    where: { taskId: id },
  });

  let newOverallStatus: string;
  let newPrimaryAssigneeId: string | null = null;

  if (remaining.length === 1) {
    // Only 1 person remains on the task: revert from collaborative to standard solo assignment
    newPrimaryAssigneeId = remaining[0].userId;
    newOverallStatus = remaining[0].status || task.status;
    await db.taskCollaborator.delete({
      where: { id: remaining[0].id },
    });
  } else if (remaining.length > 1) {
    newOverallStatus = computeOverallTaskStatus(remaining);
    newPrimaryAssigneeId = task.assignedToId === userId ? remaining[0].userId : task.assignedToId;
  } else {
    newOverallStatus = task.status;
    newPrimaryAssigneeId = null;
  }

  await db.task.update({
    where: { id },
    data: {
      status: newOverallStatus,
      assignedToId: newPrimaryAssigneeId,
    },
  });

  await logAudit({
    taskId: id,
    userId: actor.id,
    action: 'COLLABORATOR_REMOVED',
    details: JSON.stringify({ userId, removedByName: actor.name }),
  });

  return NextResponse.json({
    success: true,
    remainingCount: remaining.length,
    overallStatus: newOverallStatus,
  });
}
