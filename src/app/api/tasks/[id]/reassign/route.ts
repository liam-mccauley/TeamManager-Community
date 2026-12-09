import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { maskConfidentialTask } from '@/lib/task-privacy';
import { canViewConfidential, canReassignTask } from '@/lib/task-permissions';

async function handleReassign(request: Request, id: string) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Retrieve the task with its team, current assignee, and collaborators
  const task = await db.task.findUnique({
    where: { id },
    include: {
      team: true,
      assignedTo: true,
      collaborators: { select: { userId: true } },
    },
  });

  if (!task) {
    return new NextResponse('Task Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { newAssigneeId } = body;

    if (!newAssigneeId) {
      return new NextResponse('Missing newAssigneeId', { status: 400 });
    }

    // Retrieve the target new assignee with memberships for tenant verification
    const newAssignee = await db.user.findUnique({
      where: { id: newAssigneeId },
      include: {
        memberships: {
          select: { companyId: true },
        },
      },
    });

    if (!newAssignee) {
      return new NextResponse('New Assignee Not Found', { status: 404 });
    }

    // Tenant isolation for new assignee
    if (!hasAccessToTenant(actor, newAssignee)) {
      return new NextResponse('Forbidden: Assignee not in your company organisation', { status: 403 });
    }

    // Verify new assignee is a member of this task's team
    const isMemberOfTeam = await db.teamMember.findFirst({
      where: {
        userId: newAssigneeId,
        teamId: task.teamId,
      },
    });
    if (!isMemberOfTeam) {
      return new NextResponse('Bad Request: Assignee is not a member of this task\'s team', { status: 400 });
    }

    // Confidential task protection: only authorised users can view and reassign
    if (task.isConfidential && !canViewConfidential(actor, task)) {
      return new NextResponse('Forbidden: You do not have permission to view or reassign confidential tasks', { status: 403 });
    }

    if (!canReassignTask(actor, task, newAssigneeId)) {
      return new NextResponse('Forbidden: You do not have permission to assign tasks to this user', { status: 403 });
    }

    // Reassign task
    const updatedTask = await db.task.update({
      where: { id },
      data: {
        assignedToId: newAssigneeId,
      },
    });

    // If this task is an instance of a recurring series, synchronise the root template
    if (task.recurringTemplateId) {
      try {
        await db.task.update({
          where: { id: task.recurringTemplateId },
          data: {
            assignedToId: newAssigneeId,
          },
        });
      } catch (syncErr) {
        console.error(`Failed to synchronise root template assignee for ${task.recurringTemplateId}:`, syncErr);
      }
    }

    // Create Audit Log entry
    await db.auditLog.create({
      data: {
        taskId: task.id,
        userId: actor.id,
        action: 'REASSIGNED',
        details: `Reassigned from ${task.assignedTo?.name || 'Unassigned'} to ${newAssignee.name}`,
      },
    });

    // Send Notification to new assignee (mask title if confidential)
    const notifTitle = task.isConfidential ? 'Confidential Task' : task.title;
    await db.notification.create({
      data: {
        userId: newAssigneeId,
        type: 'TASK_REASSIGNED',
        message: `You have been assigned to task: ${notifTitle}`,
        relatedTaskId: task.id,
      },
    });

    return NextResponse.json(maskConfidentialTask(updatedTask, actor));
  } catch (error: any) {
    console.error('Error in reassign handler:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleReassign(request, id);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleReassign(request, id);
}
