import { describe, it, expect } from 'vitest';
import {
  canViewConfidential,
  canSetConfidential,
  canReassignTask,
} from '@/lib/task-permissions';

describe('Task Permissions Engine (task-permissions.ts)', () => {
  const adminActor = { id: 'admin-1', role: 'COMPANY_ADMIN' };
  const superAdminActor = { id: 'super-1', role: 'SUPER_ADMIN' };
  const managerActor = { id: 'manager-1', role: 'MANAGER' };
  const otherTeamLeaderActor = { id: 'leader-2', role: 'USER', isTeamLeader: true, ledTeamIds: ['team-2'] };
  const assigneeActor = { id: 'assignee-1', role: 'USER' };
  const collaboratorActor = { id: 'collab-1', role: 'USER' };
  const otherStaffActor = { id: 'staff-2', role: 'USER' };

  const normalTask = {
    id: 't-1',
    isConfidential: false,
    assignedToId: 'assignee-1',
    team: { id: 'team-1', managerId: 'manager-1' },
  };

  const confidentialTask = {
    id: 't-2',
    isConfidential: true,
    assignedToId: 'assignee-1',
    team: { id: 'team-1', managerId: 'manager-1' },
    collaborators: [{ userId: 'collab-1' }],
  };

  describe('canViewConfidential', () => {
    it('allows anyone to view normal non-confidential tasks', () => {
      expect(canViewConfidential(otherStaffActor, normalTask)).toBe(true);
      expect(canViewConfidential(null, normalTask)).toBe(true);
    });

    it('allows COMPANY_ADMIN and SUPER_ADMIN to view confidential tasks', () => {
      expect(canViewConfidential(adminActor, confidentialTask)).toBe(true);
      expect(canViewConfidential(superAdminActor, confidentialTask)).toBe(true);
    });

    it('allows direct assignee to view confidential task', () => {
      expect(canViewConfidential(assigneeActor, confidentialTask)).toBe(true);
    });

    it('allows collaborator to view confidential task', () => {
      expect(canViewConfidential(collaboratorActor, confidentialTask)).toBe(true);
    });

    it('allows manager of THAT team to view confidential task', () => {
      expect(canViewConfidential(managerActor, confidentialTask)).toBe(true);
    });

    it('allows company-wide MANAGER to view confidential task and denies team leader of a DIFFERENT team', () => {
      expect(canViewConfidential(managerActor, confidentialTask)).toBe(true);
      expect(canViewConfidential(otherTeamLeaderActor, confidentialTask)).toBe(false);
    });

    it('denies regular other staff from viewing confidential task', () => {
      expect(canViewConfidential(otherStaffActor, confidentialTask)).toBe(false);
    });
  });

  describe('canSetConfidential', () => {
    it('allows admins and users with canMarkConfidential=true to mark a task as confidential', () => {
      expect(canSetConfidential(adminActor, normalTask, true)).toBe(true);
      expect(canSetConfidential(superAdminActor, normalTask, true)).toBe(true);
      expect(canSetConfidential({ id: 'u1', role: 'STAFF', canMarkConfidential: true }, normalTask, true)).toBe(true);
    });

    it('denies regular staff and team leaders of another team without permission from marking a task as confidential', () => {
      expect(canSetConfidential(assigneeActor, normalTask, true)).toBe(false);
      expect(canSetConfidential(otherStaffActor, normalTask, true)).toBe(false);
      expect(canSetConfidential(otherTeamLeaderActor, normalTask, true)).toBe(false);
    });

    it('allows the assignee to unmark confidential on their own task even without permission', () => {
      expect(canSetConfidential(assigneeActor, confidentialTask, false)).toBe(true);
    });

    it('denies another regular staff from unmarking someone elses confidential task', () => {
      expect(canSetConfidential(otherStaffActor, confidentialTask, false)).toBe(false);
    });
  });

  describe('canReassignTask', () => {
    it('allows admins to reassign to any user or unassign to pool', () => {
      expect(canReassignTask(adminActor, normalTask, 'staff-2')).toBe(true);
      expect(canReassignTask(adminActor, normalTask, null)).toBe(true);
    });

    it('allows manager of that team to reassign to user or unassign to pool', () => {
      expect(canReassignTask(managerActor, normalTask, 'staff-2')).toBe(true);
      expect(canReassignTask(managerActor, normalTask, null)).toBe(true);
    });

    it('denies team leader of a different team from reassigning without permission', () => {
      expect(canReassignTask(otherTeamLeaderActor, normalTask, 'staff-2')).toBe(false);
    });

    it('allows user with canReallocateTasks=true to reassign', () => {
      const permittedStaff = { id: 'staff-9', role: 'STAFF', canReallocateTasks: true };
      expect(canReassignTask(permittedStaff, normalTask, 'staff-2')).toBe(true);
    });

    it('allows current assignee without permission to hand task BACK to team pool (null)', () => {
      expect(canReassignTask(assigneeActor, normalTask, null)).toBe(true);
      expect(canReassignTask(assigneeActor, normalTask, '')).toBe(true);
    });

    it('denies current assignee without permission from reassigning to another user', () => {
      expect(canReassignTask(assigneeActor, normalTask, 'staff-2')).toBe(false);
    });

    it('denies unrelated staff from unassigning someone elses task to the pool', () => {
      expect(canReassignTask(otherStaffActor, normalTask, null)).toBe(false);
    });
  });
});
