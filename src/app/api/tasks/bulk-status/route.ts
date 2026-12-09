import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter } from '@/lib/auth-helpers';
import { logAudit } from '@/lib/audit';
import { spawnNextRecurringInstance } from '@/lib/recurrence';
import { checkAndNotifyUnblockedDownstreamTasks } from '@/lib/task-dependencies';
import { updateCollaboratorStatus } from '@/lib/task-collaborators';

const VALID_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED', 'COMPLETE'];

export async function PATCH(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const body = await request.json();
    const { taskIds, status } = body;

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return new NextResponse('Bad Request: taskIds array is required', { status: 400 });
    }

    if (!status || typeof status !== 'string' || !VALID_STATUSES.includes(status)) {
      return new NextResponse(
        `Bad Request: status must be one of ${VALID_STATUSES.join(', ')}`,
        { status: 400 }
      );
    }

    // Fetch tasks strictly within actor's company
    const tasks = await db.task.findMany({
      where: applyTenantFilter(actor, {
        id: { in: taskIds },
      }),
      include: {
        collaborators: true,
      },
    });

    if (tasks.length === 0) {
      return new NextResponse('No matching tasks found in your organisation', { status: 404 });
    }

    // Confidential task protection: ensure non-assignees and non-collaborators cannot update confidential tasks
    for (const t of tasks) {
      const isCollab = t.collaborators?.some((c: any) => c.userId === actor.id);
      if (t.isConfidential && t.assignedToId !== actor.id && !isCollab && actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
        return new NextResponse('Forbidden: You cannot modify status on confidential tasks assigned to other users', { status: 403 });
      }
    }

    // Partition tasks into collaborative (where actor is a collaborator) vs standard tasks
    const collabTasksForActor = tasks.filter(
      (t) => (t.collaborators?.length || 0) > 1 && t.collaborators.some((c: any) => c.userId === actor.id)
    );
    const standardTasks = tasks.filter(
      (t) => !collabTasksForActor.some((ct) => ct.id === t.id)
    );
    const standardTaskIds = standardTasks.map((t) => t.id);

    // Perform bulk update in transaction
    await db.$transaction(async (tx) => {
      if (standardTaskIds.length > 0) {
        await tx.task.updateMany({
          where: applyTenantFilter(actor, {
            id: { in: standardTaskIds },
          }),
          data: {
            status,
            completedAt: status === 'COMPLETE' ? new Date() : null,
          },
        });
      }

      for (const ct of collabTasksForActor) {
        await updateCollaboratorStatus(ct.id, actor.id, status, actor.id, tx);
      }

      // Audit log each standard task using tx to prevent connection deadlock / lock wait timeout
      for (const t of standardTasks) {
        await logAudit(
          {
            taskId: t.id,
            userId: actor.id,
            action: 'STATUS_CHANGED',
            details: `Bulk updated status from ${t.status} to ${status}`,
          },
          tx
        );
      }

      // Dispatch status tracking notifications for tracked tasks
      const statusLabels: Record<string, string> = {
        NOT_STARTED: 'Not Started',
        IN_PROGRESS: 'In Progress',
        SUPPORT_REQUIRED: 'Support Required',
        COMPLETE: 'Completed',
      };
      const formattedStatus = statusLabels[status] || status;
      const actorName = actor.name || actor.email || 'A team member';

      for (const t of tasks) {
        if (t.status !== status && t.notifyUserId && t.notifyUserId !== actor.id) {
          try {
            const taskTitle = t.isConfidential ? 'Confidential Task' : t.title;
            await tx.notification.create({
              data: {
                userId: t.notifyUserId,
                type: 'TASK_STATUS_UPDATED',
                message: `Task "${taskTitle}" status changed to ${formattedStatus} by ${actorName}.`,
                relatedTaskId: t.id,
                relatedTeamId: t.teamId,
              },
            });
          } catch (notifErr) {
            console.error(`Failed to dispatch status notification for task ${t.id}:`, notifErr);
          }
        }
      }

      // If status is COMPLETE, trigger JIT recurrence spawning for any recurring tasks
      // and notify any unblocked downstream tasks
      if (status === 'COMPLETE') {
        for (const t of tasks) {
          if (t.isRecurring && t.status !== 'COMPLETE') {
            try {
              await spawnNextRecurringInstance({ ...t, status: 'COMPLETE' }, tx);
            } catch (recErr) {
              console.error(`Failed to spawn next instance for recurring task ${t.id}:`, recErr);
            }
          }

          if (t.status !== 'COMPLETE') {
            try {
              await checkAndNotifyUnblockedDownstreamTasks(t.id, tx);
            } catch (unblockErr) {
              console.error(`Failed to notify downstream tasks for task ${t.id}:`, unblockErr);
            }
          }
        }
      }
    });

    return NextResponse.json({
      success: true,
      updatedCount: tasks.length,
      status,
    });
  } catch (err: any) {
    console.error('Error in bulk task status update handler:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}
