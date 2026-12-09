import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { canViewConfidential, canReassignTask } from '@/lib/task-permissions';

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const isAuthorised =
      actor.role === 'SUPER_ADMIN' ||
      actor.role === 'COMPANY_ADMIN' ||
      actor.role === 'MANAGER' ||
      actor.role === 'ADMIN' ||
      Boolean(actor.canReallocateTasks);

    if (!isAuthorised) {
      return new NextResponse('Forbidden: Only managers and authorised users can bulk reassign tasks', { status: 403 });
    }

    const body = await request.json();
    const { taskIds, newAssigneeId } = body;

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return new NextResponse('Bad Request: taskIds array is required', { status: 400 });
    }

    if (!newAssigneeId || typeof newAssigneeId !== 'string') {
      return new NextResponse('Bad Request: newAssigneeId is required', { status: 400 });
    }

    // Fetch new assignee
    const newAssignee = await db.user.findUnique({
      where: { id: newAssigneeId },
    });

    if (!newAssignee) {
      return new NextResponse('New Assignee Not Found', { status: 404 });
    }

    if (!hasAccessToTenant(actor, newAssignee)) {
      return new NextResponse('Forbidden: Assignee not in your company', { status: 403 });
    }

    // Fetch all requested tasks
    const tasks = await db.task.findMany({
      where: { id: { in: taskIds } },
      include: {
        team: true,
        assignedTo: true,
        collaborators: { select: { userId: true } },
      },
    });

    if (tasks.length === 0) {
      return new NextResponse('No matching tasks found', { status: 404 });
    }

    // Validate tenant, confidential status, and team eligibility for every task
    for (const task of tasks) {
      if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
        return new NextResponse('Forbidden: One or more tasks belong to an inaccessible company', { status: 403 });
      }

      // Confidential task protection: check view permission
      if (task.isConfidential && !canViewConfidential(actor, task)) {
        return new NextResponse('Forbidden: Confidential tasks can only be reassigned by authorised users or administrators', { status: 403 });
      }

      if (!canReassignTask(actor, task, newAssigneeId)) {
        return new NextResponse(`Forbidden: You do not have permission to reassign task "${task.title}" to this user`, { status: 403 });
      }

      // Check if newAssignee is eligible for this team
      const isMember = await db.teamMember.findFirst({
        where: {
          userId: newAssigneeId,
          teamId: task.teamId,
        },
      });
      if (!isMember) {
        return new NextResponse(
          `Bad Request: ${newAssignee.name} is not a member of team "${task.team?.name || 'Unknown'}" for task "${task.title}"`,
          { status: 400 }
        );
      }
    }

    // Perform atomic bulk reallocation
    const updatedTasks = await db.$transaction(async (tx) => {
      // 1. Update task assignees
      await tx.task.updateMany({
        where: { id: { in: taskIds } },
        data: { assignedToId: newAssigneeId },
      });

      // Synchronise root templates of any recurring tasks in this batch
      const recurringRootIds = tasks
        .map((t) => t.recurringTemplateId)
        .filter((rootId): rootId is string => Boolean(rootId));
      if (recurringRootIds.length > 0) {
        await tx.task.updateMany({
          where: { id: { in: recurringRootIds } },
          data: { assignedToId: newAssigneeId },
        });
      }

      // 2. Create Audit Logs
      for (const t of tasks) {
        await tx.auditLog.create({
          data: {
            taskId: t.id,
            userId: actor.id,
            action: 'BULK_REASSIGNED',
            details: `Bulk reassigned from ${t.assignedTo?.name || 'Unassigned'} to ${newAssignee.name} due to annual leave/schedule coverage`,
          },
        });
      }

      // 3. Create In-App Notification (mask confidential task titles)
      const displayTitles = tasks
        .map((t) => (t.isConfidential ? 'Confidential Task' : t.title))
        .slice(0, 3)
        .join(', ');

      await tx.notification.create({
        data: {
          userId: newAssigneeId,
          type: 'TASK_REASSIGNED',
          message: `You have been bulk-assigned ${tasks.length} task${tasks.length === 1 ? '' : 's'} (${displayTitles}${tasks.length > 3 ? '...' : ''}) for coverage.`,
          relatedTaskId: tasks[0].id,
        },
      });

      return tasks.length;
    });

    return NextResponse.json({
      success: true,
      reallocatedCount: updatedTasks,
      newAssignee: { id: newAssignee.id, name: newAssignee.name },
    });
  } catch (err: any) {
    console.error('Error in bulk task reassign handler:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}
