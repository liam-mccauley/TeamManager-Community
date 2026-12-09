/**
 * Privacy helper to mask confidential tasks for users other than the allocated assignee,
 * collaborators, management of that team, or company administrators.
 */

import { canViewConfidential, PermissionActor, TaskPermissionContext } from './task-permissions';

export function maskConfidentialTask<T extends Record<string, any>>(
  task: T | null | undefined,
  actorOrId: string | PermissionActor | null | undefined
): T | null | undefined {
  if (!task) return task;

  const actor: PermissionActor | null = typeof actorOrId === 'string'
    ? { id: actorOrId }
    : (actorOrId || null);

  let maskedBlockedBy = task.blockedBy;
  if (Array.isArray(task.blockedBy)) {
    maskedBlockedBy = task.blockedBy.map((b: any) => ({
      ...b,
      dependsOn: b.dependsOn ? maskConfidentialTask(b.dependsOn, actor) : b.dependsOn,
    }));
  }

  let maskedBlocking = task.blocking;
  if (Array.isArray(task.blocking)) {
    maskedBlocking = task.blocking.map((b: any) => ({
      ...b,
      task: b.task ? maskConfidentialTask(b.task, actor) : b.task,
    }));
  }

  if (canViewConfidential(actor, task as unknown as TaskPermissionContext)) {
    return {
      ...task,
      blockedBy: maskedBlockedBy,
      blocking: maskedBlocking,
    };
  }

  if (task.isConfidential) {
    return {
      ...task,
      title: 'Confidential Task',
      description: null,
      comments: [],
      attachments: [],
      blockedBy: maskedBlockedBy,
      blocking: maskedBlocking,
    };
  }

  return {
    ...task,
    blockedBy: maskedBlockedBy,
    blocking: maskedBlocking,
  };
}

export function maskConfidentialTasks<T extends Record<string, any>>(
  tasks: T[],
  actorOrId: string | PermissionActor | null | undefined
): T[] {
  if (!Array.isArray(tasks)) return [];
  return tasks.map((t) => maskConfidentialTask(t, actorOrId) as T);
}
