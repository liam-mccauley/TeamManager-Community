/**
 * Centralised Task Permissions Engine
 * 
 * Defines authorisation rules for:
 * 1. Confidential Task Visibility (canViewConfidential)
 * 2. Confidential Flag Mutation (canSetConfidential)
 * 3. Task Reallocation & Hand-Back (canReassignTask)
 */

export interface PermissionActor {
  id: string;
  role?: string;
  companyId?: string;
  canMarkConfidential?: boolean;
  canReallocateTasks?: boolean;
  ledTeamIds?: string[];
  isTeamLeader?: boolean;
}

export interface TaskPermissionContext {
  id?: string;
  isConfidential?: boolean;
  assignedToId?: string | null;
  assignedTo?: { id?: string; name?: string | null } | null;
  collaborators?: Array<{
    userId?: string;
    user?: { id?: string } | null;
  }> | null;
  teamId?: string | null;
  team?: {
    id?: string;
    managerId?: string | null;
    leaderIds?: string[];
    members?: Array<{ userId?: string; isLeader?: boolean }>;
  } | null;
}

function isActorLeaderOfTask(
  actor: PermissionActor | null | undefined,
  task: TaskPermissionContext | null | undefined
): boolean {
  if (!actor || !actor.id || !task) return false;
  const targetTeamId = task.teamId || task.team?.id;

  if (targetTeamId && actor.ledTeamIds && actor.ledTeamIds.includes(targetTeamId)) {
    return true;
  }
  if (task.team?.leaderIds && task.team.leaderIds.includes(actor.id)) {
    return true;
  }
  if (Array.isArray(task.team?.members)) {
    if (task.team.members.some((m) => m.userId === actor.id && m.isLeader)) {
      return true;
    }
  }
  if (task.team?.managerId && task.team.managerId === actor.id) {
    return true;
  }
  return false;
}

/**
 * Determine if an actor is allowed to view the unmasked details
 * (title, description, attachments, comments) of a task.
 * 
 * Rules:
 * - If task is not confidential: true for any authorised user.
 * - If task is confidential:
 *   - SUPER_ADMIN, COMPANY_ADMIN, or MANAGER: true
 *   - Direct assignee (assignedToId === actor.id): true
 *   - Collaborator on the task: true
 *   - Team Leader of that team: true
 *   - Otherwise: false
 */
export function canViewConfidential(
  actor: PermissionActor | null | undefined,
  task: TaskPermissionContext | null | undefined
): boolean {
  if (!task || !task.isConfidential) {
    return true;
  }
  if (!actor || !actor.id) {
    return false;
  }

  // System, Company Admins & Managers view all company tasks
  if (actor.role === 'SUPER_ADMIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'MANAGER') {
    return true;
  }

  // Assigned team member
  const assigneeId = task.assignedToId || task.assignedTo?.id;
  if (assigneeId && assigneeId === actor.id) {
    return true;
  }

  // Collaborator on task
  if (Array.isArray(task.collaborators)) {
    const isCollaborator = task.collaborators.some(
      (c) => (c.userId && c.userId === actor.id) || (c.user && c.user.id === actor.id)
    );
    if (isCollaborator) {
      return true;
    }
  }

  // Team Leader of THAT team
  if (isActorLeaderOfTask(actor, task)) {
    return true;
  }

  return false;
}

/**
 * Determine if an actor is allowed to set or toggle the isConfidential flag on a task.
 * 
 * Rules:
 * - Setting isConfidential: true requires:
 *   - SUPER_ADMIN, COMPANY_ADMIN, or MANAGER, OR
 *   - actor.canMarkConfidential === true, OR
 *   - Team Leader of that team
 * - Unmarking isConfidential: false allowed if:
 *   - Management / flag holder / team leader, OR
 *   - actor is the current assignee of the task
 */
export function canSetConfidential(
  actor: PermissionActor | null | undefined,
  task: TaskPermissionContext | null | undefined,
  nextIsConfidential: boolean
): boolean {
  if (!actor || !actor.id) {
    return false;
  }

  const isManagement = actor.role === 'SUPER_ADMIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'MANAGER';
  const isLeader = isActorLeaderOfTask(actor, task);
  const hasPermission = isManagement || isLeader || Boolean(actor.canMarkConfidential);

  if (nextIsConfidential) {
    return hasPermission;
  } else {
    const assigneeId = task?.assignedToId || task?.assignedTo?.id;
    const isAssignee = Boolean(assigneeId && assigneeId === actor.id);
    return hasPermission || isAssignee;
  }
}

/**
 * Determine if an actor is allowed to reassign a task (or return it to the team pool).
 * 
 * Rules:
 * - SUPER_ADMIN, COMPANY_ADMIN, or MANAGER: true
 * - Team Leader of that team: true
 * - actor.canReallocateTasks === true: true
 * - If unassigning to the pool (newAssigneeId === null or ''):
 *   - Current assignee handing their own task back: true
 */
export function canReassignTask(
  actor: PermissionActor | null | undefined,
  task: TaskPermissionContext | null | undefined,
  newAssigneeId: string | null | undefined
): boolean {
  if (!actor || !actor.id || !task) {
    return false;
  }

  const isManagement = actor.role === 'SUPER_ADMIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'MANAGER';
  const isLeader = isActorLeaderOfTask(actor, task);
  const hasReallocatePermission = Boolean(actor.canReallocateTasks);

  const isPrivileged = isManagement || isLeader || hasReallocatePermission;
  if (isPrivileged) {
    return true;
  }

  // Returning to pool (null / empty)
  const isReturningToPool = newAssigneeId === null || newAssigneeId === undefined || newAssigneeId === '';
  const assigneeId = task.assignedToId || task.assignedTo?.id;
  const isCurrentAssignee = Boolean(assigneeId && assigneeId === actor.id);

  if (isReturningToPool && isCurrentAssignee) {
    return true;
  }

  return false;
}
