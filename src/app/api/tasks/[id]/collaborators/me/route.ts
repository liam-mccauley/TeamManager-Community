import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { updateCollaboratorStatus, computeOverallTaskStatus } from '@/lib/task-collaborators';
import { logAudit } from '@/lib/audit';

export async function PATCH(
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

  let body: any;
  try {
    body = await request.json();
  } catch {
    return new NextResponse('Invalid JSON body', { status: 400 });
  }

  const { status } = body;
  const validStatuses = ['NOT_STARTED', 'IN_PROGRESS', 'WAITING', 'SUPPORT_REQUIRED', 'COMPLETE'];
  if (!status || !validStatuses.includes(status)) {
    return new NextResponse(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, { status: 400 });
  }

  try {
    const result = await updateCollaboratorStatus(id, actor.id, status, actor.id, db);
    return NextResponse.json(result);
  } catch (err: any) {
    return new NextResponse(err.message || 'Failed to update collaborator status', { status: 400 });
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

  const { id } = await params;

  const task = await db.task.findUnique({
    where: { id },
  });

  if (!task || !hasAccessToTenant(actor, task)) {
    return new NextResponse('Task not found', { status: 404 });
  }

  const existing = await db.taskCollaborator.findFirst({
    where: { taskId: id, userId: actor.id },
  });

  if (!existing) {
    return new NextResponse('You are not assigned as a collaborator on this task', { status: 404 });
  }

  await db.taskCollaborator.delete({
    where: { id: existing.id },
  });

  const remaining = await db.taskCollaborator.findMany({
    where: { taskId: id },
  });

  const newOverallStatus = remaining.length > 0 ? computeOverallTaskStatus(remaining) : task.status;
  const newPrimaryAssigneeId = remaining.length > 0
    ? (task.assignedToId === actor.id ? remaining[0].userId : task.assignedToId)
    : null;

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
    action: 'COLLABORATOR_WITHDREW',
    details: JSON.stringify({ userId: actor.id, name: actor.name }),
  });

  return NextResponse.json({
    success: true,
    remainingCount: remaining.length,
    overallStatus: newOverallStatus,
  });
}
