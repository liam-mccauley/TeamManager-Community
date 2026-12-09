/**
 * Task dependency DAG helpers: cycle detection, downstream unblocking
 * notifications, and recurring dependency inheritance across instances.
 */
import { db } from '@/lib/db';

/**
 * Detects whether adding a dependency (taskId depends on dependsOnId)
 * would create a circular dependency loop in the DAG.
 * Returns true if a cycle is detected, false otherwise.
 */
export async function detectCircularDependency(
  taskId: string,
  dependsOnId: string,
  databaseClient: any = db
): Promise<boolean> {
  // Direct self-dependency
  if (taskId === dependsOnId) {
    return true;
  }

  // To check if adding (taskId -> dependsOnId) forms a cycle,
  // we check if taskId is reachable from dependsOnId following outgoing prerequisite links.
  const visited = new Set<string>();
  const queue: string[] = [dependsOnId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === taskId) {
      return true;
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);

    // Find all tasks that `current` depends on
    const deps = await databaseClient.taskDependency.findMany({
      where: { taskId: current },
      select: { taskId: true, dependsOnId: true },
    });

    // In unit test mocks, findMany might return all mocked records,
    // so we filter by current taskId if present on the record.
    const relevantDeps = Array.isArray(deps)
      ? deps.filter((d: any) => !d.taskId || d.taskId === current)
      : [];

    for (const dep of relevantDeps) {
      if (dep.dependsOnId === taskId) {
        return true;
      }
      if (!visited.has(dep.dependsOnId)) {
        queue.push(dep.dependsOnId);
      }
    }
  }

  return false;
}

import { maskConfidentialTask } from '@/lib/task-privacy';
export { maskConfidentialTask };

/**
 * Checks all downstream tasks that depend on the completed task.
 * If all prerequisites of a downstream task are now COMPLETE,
 * dispatches a TASK_UNBLOCKED notification to its assignee.
 */
export async function checkAndNotifyUnblockedDownstreamTasks(
  completedTaskId: string,
  databaseClient: any = db
): Promise<void> {
  try {
    const downstreamDeps = await databaseClient.taskDependency.findMany({
      where: { dependsOnId: completedTaskId },
      include: {
        task: {
          include: {
            blockedBy: {
              include: {
                dependsOn: {
                  select: { id: true, status: true },
                },
              },
            },
          },
        },
      },
    });

    if (!Array.isArray(downstreamDeps)) return;

    for (const dep of downstreamDeps) {
      const downstreamTask = dep.task;
      if (!downstreamTask) continue;

      const blockedByList = Array.isArray(downstreamTask.blockedBy)
        ? downstreamTask.blockedBy
        : [];

      // Check if there are any remaining incomplete blockers
      const hasIncompleteBlockers = blockedByList.some(
        (b: any) => b.dependsOn && b.dependsOn.status !== 'COMPLETE'
      );

      if (!hasIncompleteBlockers && downstreamTask.assignedToId) {
        await databaseClient.notification.create({
          data: {
            userId: downstreamTask.assignedToId,
            type: 'TASK_UNBLOCKED',
            message: `Task "${downstreamTask.title}" is now unblocked and ready to work on! All prerequisite tasks have been completed.`,
            relatedTaskId: downstreamTask.id,
            relatedTeamId: downstreamTask.teamId,
          },
        });
      }
    }
  } catch (err) {
    console.error('Failed to notify unblocked downstream tasks:', err);
  }
}

/**
 * Automatically propagates recurring dependencies to newly spawned recurring instances.
 * Follows the bidirectional hook:
 * 1. Checks prerequisites (blockedBy) of the completed task and root template:
 *    - If prerequisite is recurring, connects nextInstance -> active incomplete instance of that recurring series.
 *    - If prerequisite is non-recurring (one-off) and still incomplete, keeps blocker on nextInstance.
 * 2. Checks downstream tasks (blocking) of the completed task and root template:
 *    - If downstream task is recurring, connects active incomplete instance of downstream series -> nextInstance.
 */
export async function inheritRecurringTaskDependencies(
  newlySpawnedTask: any,
  completedTask: any,
  rootTemplateId: string,
  databaseClient: any = db
): Promise<void> {
  if (!databaseClient?.taskDependency?.findMany || !newlySpawnedTask?.id) {
    return;
  }

  try {
    const seriesTaskIds = [completedTask?.id, rootTemplateId].filter(Boolean);

    // 1. Inherit Prerequisites (Blocked By)
    const upstreamDeps = await databaseClient.taskDependency.findMany({
      where: {
        taskId: { in: seriesTaskIds },
      },
      include: {
        dependsOn: {
          select: {
            id: true,
            isRecurring: true,
            recurringTemplateId: true,
            status: true,
          },
        },
      },
    });

    if (Array.isArray(upstreamDeps)) {
      for (const dep of upstreamDeps) {
        const prereq = dep.dependsOn;
        if (!prereq) continue;

        let targetDependsOnId: string | null = null;

        if (prereq.isRecurring) {
          // Look up active incomplete instance of the prerequisite's recurring series
          const prereqSeriesId = prereq.recurringTemplateId || prereq.id;
          const activePrereq = await databaseClient.task.findFirst({
            where: {
              OR: [
                { id: prereqSeriesId, status: { not: 'COMPLETE' } },
                { recurringTemplateId: prereqSeriesId, status: { not: 'COMPLETE' } },
              ],
            },
            orderBy: { createdAt: 'desc' },
          });

          if (activePrereq && activePrereq.id !== newlySpawnedTask.id) {
            targetDependsOnId = activePrereq.id;
          }
        } else {
          // One-off prerequisite: only retain if still incomplete
          if (prereq.status !== 'COMPLETE' && prereq.id !== newlySpawnedTask.id) {
            targetDependsOnId = prereq.id;
          }
        }

        if (targetDependsOnId) {
          // Avoid duplicate links
          const existing = await databaseClient.taskDependency.findFirst({
            where: {
              taskId: newlySpawnedTask.id,
              dependsOnId: targetDependsOnId,
            },
          });

          if (!existing) {
            await databaseClient.taskDependency.create({
              data: {
                taskId: newlySpawnedTask.id,
                dependsOnId: targetDependsOnId,
              },
            });
          }
        }
      }
    }

    // 2. Bidirectional Hook: Downstream Tasks Waiting on this Series (Blocking)
    const downstreamDeps = await databaseClient.taskDependency.findMany({
      where: {
        dependsOnId: { in: seriesTaskIds },
      },
      include: {
        task: {
          select: {
            id: true,
            isRecurring: true,
            recurringTemplateId: true,
            status: true,
          },
        },
      },
    });

    if (Array.isArray(downstreamDeps)) {
      for (const dep of downstreamDeps) {
        const downstream = dep.task;
        if (!downstream || !downstream.isRecurring) continue;

        const downstreamSeriesId = downstream.recurringTemplateId || downstream.id;
        const activeDownstream = await databaseClient.task.findFirst({
          where: {
            OR: [
              { id: downstreamSeriesId, status: { not: 'COMPLETE' } },
              { recurringTemplateId: downstreamSeriesId, status: { not: 'COMPLETE' } },
            ],
          },
          orderBy: { createdAt: 'desc' },
        });

        if (activeDownstream && activeDownstream.id !== newlySpawnedTask.id) {
          const existing = await databaseClient.taskDependency.findFirst({
            where: {
              taskId: activeDownstream.id,
              dependsOnId: newlySpawnedTask.id,
            },
          });

          if (!existing) {
            await databaseClient.taskDependency.create({
              data: {
                taskId: activeDownstream.id,
                dependsOnId: newlySpawnedTask.id,
              },
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('Failed to inherit recurring task dependencies:', err);
  }
}

