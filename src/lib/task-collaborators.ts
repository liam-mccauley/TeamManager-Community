/**
 * Multi-user task collaborator status aggregation and progression hooks
 * (unblocking downstream tasks, JIT recurrence spawning, and audit logging).
 */
import { db } from '@/lib/db';
import { logAudit } from '@/lib/audit';
import { checkAndNotifyUnblockedDownstreamTasks } from '@/lib/task-dependencies';
import { spawnNextRecurringInstance } from '@/lib/recurrence';

/**
 * Computes the progressive overall status of a task from its individual collaborators.
 * Rules:
 * 1. SUPPORT_REQUIRED: If ANY collaborator requests support.
 * 2. COMPLETE: Only when 100% of collaborators have marked COMPLETE.
 * 3. IN_PROGRESS: If at least one collaborator is IN_PROGRESS or has finished their portion (COMPLETE).
 * 4. WAITING: If all started/active collaborators are WAITING.
 * 5. NOT_STARTED: When all collaborators are NOT_STARTED.
 */
export function computeOverallTaskStatus(collaborators: { status: string }[]): string {
  if (!collaborators || collaborators.length === 0) {
    return 'NOT_STARTED';
  }

  // If ANY collaborator is SUPPORT_REQUIRED -> overall is SUPPORT_REQUIRED
  if (collaborators.some((c) => c.status === 'SUPPORT_REQUIRED')) {
    return 'SUPPORT_REQUIRED';
  }

  // If 100% of collaborators are COMPLETE -> overall is COMPLETE
  if (collaborators.every((c) => c.status === 'COMPLETE')) {
    return 'COMPLETE';
  }

  // If any member has started (IN_PROGRESS or COMPLETE) while others remain pending -> IN_PROGRESS
  if (collaborators.some((c) => c.status === 'IN_PROGRESS' || c.status === 'COMPLETE')) {
    return 'IN_PROGRESS';
  }

  // If all members are WAITING -> WAITING
  if (collaborators.every((c) => c.status === 'WAITING')) {
    return 'WAITING';
  }

  return 'NOT_STARTED';
}

/**
 * Updates an individual collaborator's status, recomputes the overall task status,
 * triggers task completion hooks (unblocking and JIT recurrence) if applicable, and logs an audit record.
 */
export async function updateCollaboratorStatus(
  taskId: string,
  userId: string,
  newStatus: string,
  actorId: string,
  databaseClient: any = db
): Promise<{ collaborator: any; overallStatus: string }> {
  // Find collaborator entry
  let collaborator = null;
  try {
    collaborator = await databaseClient.taskCollaborator.findUnique({
      where: {
        taskId_userId: {
          taskId,
          userId,
        },
      },
    });
  } catch {
    // In some unit test mock configs where composite key mock is unconfigured
  }

  if (!collaborator && databaseClient.taskCollaborator?.findFirst) {
    collaborator = await databaseClient.taskCollaborator.findFirst({
      where: { taskId, userId },
    });
  }

  if (!collaborator) {
    throw new Error('Collaborator assignment not found for this task');
  }

  const oldStatus = collaborator.status;
  const isNowComplete = newStatus === 'COMPLETE';
  const completedAt = isNowComplete ? new Date() : null;

  // 2. Update collaborator
  const updatedCollaborator = await databaseClient.taskCollaborator.update({
    where: { id: collaborator.id },
    data: {
      status: newStatus,
      completedAt,
    },
  });

  // 3. Fetch all collaborators for this task to recompute rollup
  const allCollaborators = await databaseClient.taskCollaborator.findMany({
    where: { taskId },
  });

  // 4. Recompute overall status
  const newOverallStatus = computeOverallTaskStatus(allCollaborators);

  // 5. Fetch current task state
  const task = await databaseClient.task.findUnique({
    where: { id: taskId },
  });

  if (task && task.status !== newOverallStatus) {
    const taskUpdateData: any = {
      status: newOverallStatus,
    };
    if (newOverallStatus === 'COMPLETE') {
      taskUpdateData.completedAt = new Date();
    } else if (task.status === 'COMPLETE' && newOverallStatus !== 'COMPLETE') {
      taskUpdateData.completedAt = null;
    }

    const updatedTask = await databaseClient.task.update({
      where: { id: taskId },
      data: taskUpdateData,
    });

    // If task transitioned to COMPLETE:
    if (newOverallStatus === 'COMPLETE') {
      await checkAndNotifyUnblockedDownstreamTasks(taskId, databaseClient);

      if (updatedTask.isRecurring) {
        await spawnNextRecurringInstance(updatedTask, databaseClient);
      }
    }
  }

  // 6. Log audit
  try {
    await logAudit({
      taskId,
      userId: actorId,
      action: 'COLLABORATOR_STATUS_CHANGED',
      details: JSON.stringify({
        userId,
        oldStatus,
        newStatus,
        overallStatus: newOverallStatus,
      }),
    });
  } catch (err) {
    console.error('Failed to log collaborator audit:', err);
  }

  return {
    collaborator: updatedCollaborator,
    overallStatus: newOverallStatus,
  };
}
