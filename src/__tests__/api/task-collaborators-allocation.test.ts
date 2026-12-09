import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as createTask, GET as getTasks } from '@/app/api/tasks/route';
import { PATCH as updateTask } from '@/app/api/tasks/[id]/route';
import { POST as addCollaborator, DELETE as removeCollaborator } from '@/app/api/tasks/[id]/collaborators/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
    },
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    teamMember: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    task: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    taskCollaborator: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn().mockResolvedValue(true),
}));

describe('Task Collaborator Assignment & Allocation', () => {
  const mockActor = {
    id: 'user-lead-1',
    companyId: 'company-1',
    role: 'MANAGER',
  };

  const mockTeam = {
    id: 'team-1',
    name: 'Operations Team',
    companyId: 'company-1',
    managerId: 'user-lead-1',
  };

  const mockUserLead = {
    id: 'user-lead-1',
    name: 'Alice Lead',
    email: 'alice@company.com',
    companyId: 'company-1',
    memberships: [{ companyId: 'company-1', isAuthorised: true }],
  };

  const mockUserCollab = {
    id: 'user-collab-2',
    name: 'Bob Collab',
    email: 'bob@company.com',
    companyId: 'company-1',
    memberships: [{ companyId: 'company-1', isAuthorised: true }],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);

    (db.team.findUnique as any).mockResolvedValue(mockTeam);
    (db.user.findUnique as any).mockImplementation(({ where }: any) => {
      if (where.id === 'user-lead-1') return Promise.resolve(mockUserLead);
      if (where.id === 'user-collab-2') return Promise.resolve(mockUserCollab);
      return Promise.resolve(null);
    });
  });

  describe('1. POST /api/tasks (Creating task with collaborators)', () => {
    it('creates task, creates taskCollaborator records, and includes collaborators in the returned response', async () => {
      (db.teamMember.findFirst as any).mockResolvedValue({ id: 'tm-1' });

      let createdTaskRecord: any = null;
      (db.task.create as any).mockImplementation(({ data }: any) => {
        createdTaskRecord = {
          id: 'task-101',
          ...data,
          collaborators: [],
        };
        return Promise.resolve(createdTaskRecord);
      });

      (db.taskCollaborator.create as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-101',
        userId: 'user-collab-2',
        status: 'NOT_STARTED',
      });

      // When re-fetching or populating fresh collaborators
      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-101',
        title: 'Multi-Collaborator Task',
        assignedToId: 'user-lead-1',
        teamId: 'team-1',
        companyId: 'company-1',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'NOT_STARTED' },
          { id: 'tc-2', userId: 'user-collab-2', status: 'NOT_STARTED' },
        ],
      });

      const request = new Request('http://localhost:3000/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Multi-Collaborator Task',
          teamId: 'team-1',
          dueDate: new Date().toISOString(),
          estimatedHours: 2,
          assignedToId: 'user-lead-1',
          collaboratorIds: ['user-lead-1', 'user-collab-2'],
        }),
      });

      const res = await createTask(request);
      expect(res.status).toBe(201);
      const json = await res.json();

      // Must have assigned lead
      expect(json.assignedToId).toBe('user-lead-1');
      // Collaborator records must be created
      expect(db.taskCollaborator.create).toHaveBeenCalled();
      // Must NOT dispatch unallocated task notification
      expect(db.notification.create).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'UNALLOCATED_TASK' }),
        })
      );
      // Response must contain populated collaborators
      expect(json.collaborators).toBeDefined();
      expect(json.collaborators.length).toBeGreaterThan(0);
    });

    it('promotes the first collaborator to assignedToId when assignedToId is null/omitted', async () => {
      (db.task.create as any).mockImplementation(({ data }: any) => {
        return Promise.resolve({
          id: 'task-102',
          ...data,
          collaborators: [],
        });
      });

      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-102',
        title: 'Collaborative Task without Explicit Lead',
        assignedToId: 'user-collab-2',
        teamId: 'team-1',
        collaborators: [
          { id: 'tc-2', userId: 'user-collab-2', status: 'NOT_STARTED' },
        ],
      });

      const request = new Request('http://localhost:3000/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Collaborative Task without Explicit Lead',
          teamId: 'team-1',
          dueDate: new Date().toISOString(),
          estimatedHours: 1,
          assignedToId: null,
          collaboratorIds: ['user-collab-2'],
        }),
      });

      const res = await createTask(request);
      expect(res.status).toBe(201);
      const json = await res.json();

      // First collaborator is promoted to assignedToId so task is NOT left unallocated
      expect(json.assignedToId).toBe('user-collab-2');
    });
  });

  describe('2. PATCH /api/tasks/[id] (Synchronizing collaborators on update)', () => {
    it('synchronises collaboratorIds: inserts new collaborators and removes deleted ones', async () => {
      const existingTask = {
        id: 'task-103',
        title: 'Existing Task',
        companyId: 'company-1',
        teamId: 'team-1',
        assignedToId: 'user-lead-1',
      };
      (db.task.findUnique as any).mockResolvedValue(existingTask);
      (db.task.update as any).mockImplementation(({ data }: any) => {
        return Promise.resolve({ ...existingTask, ...data, collaborators: [] });
      });

      // Existing collaborators has user-lead-1
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-old-1', taskId: 'task-103', userId: 'user-lead-1' },
      ]);

      const request = new Request('http://localhost:3000/api/tasks/task-103', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Updated Task with Collaborators',
          collaboratorIds: ['user-lead-1', 'user-collab-2'],
        }),
      });

      const res = await updateTask(request, { params: Promise.resolve({ id: 'task-103' }) });
      expect(res.status).toBe(200);

      // Should create collaborator record for user-collab-2
      expect(db.taskCollaborator.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          taskId: 'task-103',
          userId: 'user-collab-2',
        }),
      });
    });

    it('promotes first collaborator to assignedToId when updating a previously unallocated task', async () => {
      const unallocatedTask = {
        id: 'task-104',
        title: 'Unallocated Backlog Task',
        companyId: 'company-1',
        teamId: 'team-1',
        assignedToId: null,
      };
      (db.task.findUnique as any).mockResolvedValue(unallocatedTask);
      (db.task.update as any).mockImplementation(({ data }: any) => {
        return Promise.resolve({ ...unallocatedTask, ...data, collaborators: [] });
      });
      (db.taskCollaborator.findMany as any).mockResolvedValue([]);

      const request = new Request('http://localhost:3000/api/tasks/task-104', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collaboratorIds: ['user-collab-2'],
        }),
      });

      const res = await updateTask(request, { params: Promise.resolve({ id: 'task-104' }) });
      expect(res.status).toBe(200);

      // Task update should set assignedToId to user-collab-2 so it is no longer unallocated
      expect(db.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-104' },
          data: expect.objectContaining({
            assignedToId: 'user-collab-2',
          }),
        })
      );
    });
  });

  describe('3. POST /api/tasks/[id]/collaborators (Adding collaborator to unallocated task)', () => {
    it('sets task.assignedToId if task was previously unallocated (null assignee)', async () => {
      const unallocatedTask = {
        id: 'task-105',
        title: 'Triage Queue Task',
        companyId: 'company-1',
        teamId: 'team-1',
        assignedToId: null,
        createdById: 'user-lead-1',
      };

      (db.task.findUnique as any).mockResolvedValue(unallocatedTask);
      (db.taskCollaborator.findFirst as any).mockResolvedValue(null);
      (db.taskCollaborator.create as any).mockResolvedValue({
        id: 'tc-new-1',
        taskId: 'task-105',
        userId: 'user-collab-2',
        status: 'NOT_STARTED',
      });
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-new-1', taskId: 'task-105', userId: 'user-collab-2', status: 'NOT_STARTED' },
      ]);

      const request = new Request('http://localhost:3000/api/tasks/task-105/collaborators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'user-collab-2',
        }),
      });

      const res = await addCollaborator(request, { params: Promise.resolve({ id: 'task-105' }) });
      expect(res.status).toBe(201);

      // Must update task to allocate user-collab-2 as lead assignee
      expect(db.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-105' },
          data: expect.objectContaining({
            assignedToId: 'user-collab-2',
          }),
        })
      );
    });
  });

  describe('4. GET /api/tasks (Collaborator visibility in task queries)', () => {
    it('queries tasks where user is assigned or collaborator when assignedTo=me', async () => {
      (db.task.findMany as any).mockResolvedValue([
        {
          id: 'task-collab-1',
          title: 'Collaborative Task',
          assignedToId: 'user-other-99',
          collaborators: [
            { id: 'tc-1', userId: 'user-lead-1', user: { id: 'user-lead-1', name: 'Alice Lead' } },
          ],
        },
      ]);

      const request = new Request('http://localhost:3000/api/tasks?assignedTo=me', {
        method: 'GET',
      });

      const res = await getTasks(request);
      expect(res.status).toBe(200);

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { assignedToId: 'user-lead-1' },
              { collaborators: { some: { userId: 'user-lead-1' } } },
            ],
          }),
        })
      );
    });

    it('queries tasks where target user is assigned or collaborator when assignedTo is specific userId', async () => {
      (db.task.findMany as any).mockResolvedValue([]);

      const request = new Request('http://localhost:3000/api/tasks?assignedTo=user-collab-2', {
        method: 'GET',
      });

      const res = await getTasks(request);
      expect(res.status).toBe(200);

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { assignedToId: 'user-collab-2' },
              { collaborators: { some: { userId: 'user-collab-2' } } },
            ],
          }),
        })
      );
    });

    it('includes tasks where actor is a collaborator when querying unfiltered hierarchical tasks', async () => {
      (db.task.findMany as any).mockResolvedValue([]);

      const request = new Request('http://localhost:3000/api/tasks', {
        method: 'GET',
      });

      const res = await getTasks(request);
      expect(res.status).toBe(200);

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { collaborators: { some: { userId: 'user-lead-1' } } },
            ]),
          }),
        })
      );
    });
  });

  describe('5. Solo-Task Collaborator Segregation', () => {
    it('POST /api/tasks: does NOT create TaskCollaborator records when task has a single assignee', async () => {
      (db.teamMember.findFirst as any).mockResolvedValue({ id: 'tm-1' });
      (db.task.create as any).mockImplementation(({ data }: any) => {
        return Promise.resolve({
          id: 'task-solo-1',
          ...data,
          collaborators: [],
        });
      });

      const request = new Request('http://localhost:3000/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Solo Assigned Task',
          teamId: 'team-1',
          dueDate: new Date().toISOString(),
          estimatedHours: 1,
          assignedToId: 'user-lead-1',
          collaboratorIds: ['user-lead-1'],
        }),
      });

      const res = await createTask(request);
      expect(res.status).toBe(201);
      const json = await res.json();

      expect(json.assignedToId).toBe('user-lead-1');
      // Must NOT create collaborator record for solo assignee
      expect(db.taskCollaborator.create).not.toHaveBeenCalled();
    });

    it('PATCH /api/tasks/[id]: prunes existing collaborator records when reducing assignees to 1 or 0', async () => {
      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-102',
        title: 'Existing Task',
        assignedToId: 'user-lead-1',
        teamId: 'team-1',
        companyId: 'company-1',
      });
      (db.task.update as any).mockImplementation(({ data }: any) => {
        return Promise.resolve({
          id: 'task-102',
          ...data,
          collaborators: [],
        });
      });
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-1', userId: 'user-lead-1', taskId: 'task-102' },
        { id: 'tc-2', userId: 'user-collab-2', taskId: 'task-102' },
      ]);

      const request = new Request('http://localhost:3000/api/tasks/task-102', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collaboratorIds: ['user-lead-1'], // reduced to solo assignee
        }),
      });

      const res = await updateTask(request, { params: Promise.resolve({ id: 'task-102' }) });
      expect(res.status).toBe(200);

      // Both former collaborator records should be deleted
      expect(db.taskCollaborator.delete).toHaveBeenCalledWith({ where: { id: 'tc-1' } });
      expect(db.taskCollaborator.delete).toHaveBeenCalledWith({ where: { id: 'tc-2' } });
    });

    it('DELETE /api/tasks/[id]/collaborators: cleans up final collaborator record and sets remaining member as solo assignee', async () => {
      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-102',
        assignedToId: 'user-lead-1',
        companyId: 'company-1',
        status: 'IN_PROGRESS',
      });
      (db.taskCollaborator.findFirst as any).mockResolvedValue({
        id: 'tc-2',
        taskId: 'task-102',
        userId: 'user-collab-2',
      });
      (db.taskCollaborator.delete as any).mockResolvedValue({});
      // After deleting user-collab-2, only user-lead-1 remains
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-1', taskId: 'task-102', userId: 'user-lead-1', status: 'IN_PROGRESS' },
      ]);
      (db.task.update as any).mockResolvedValue({});

      const request = new Request('http://localhost:3000/api/tasks/task-102/collaborators?userId=user-collab-2', {
        method: 'DELETE',
      });

      const res = await removeCollaborator(request, { params: Promise.resolve({ id: 'task-102' }) });
      expect(res.status).toBe(200);

      // The remaining solo record tc-1 should also be deleted so task reverts to clean solo assignment
      expect(db.taskCollaborator.delete).toHaveBeenCalledWith({ where: { id: 'tc-1' } });

      // Task primary assignee remains user-lead-1
      expect(db.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-102' },
          data: expect.objectContaining({
            assignedToId: 'user-lead-1',
          }),
        })
      );
    });
  });

  describe('6. Collaborator Task Status Rollup via PATCH /api/tasks/[id]', () => {
    it('updates actor TaskCollaborator status and rolls up Task.status when Collaborator 1 updates status', async () => {
      // Mock session user is user-lead-1
      (authHelpers.getSessionUser as any).mockResolvedValue({
        id: 'user-lead-1',
        name: 'Alice Lead',
        companyId: 'company-1',
        role: 'USER',
      });

      // Existing task has 2 collaborators, both NOT_STARTED
      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-200',
        title: 'Collaborative Dev Task',
        companyId: 'company-1',
        status: 'NOT_STARTED',
        assignedToId: 'user-lead-1',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'NOT_STARTED' },
          { id: 'tc-2', userId: 'user-collab-2', status: 'NOT_STARTED' },
        ],
      });

      (db.taskCollaborator.findUnique as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-200',
        userId: 'user-lead-1',
        status: 'NOT_STARTED',
      });
      (db.taskCollaborator.findFirst as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-200',
        userId: 'user-lead-1',
        status: 'NOT_STARTED',
      });

      (db.taskCollaborator.update as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-200',
        userId: 'user-lead-1',
        status: 'IN_PROGRESS',
      });

      // After tc-1 is IN_PROGRESS, allCollaborators returns 1 IN_PROGRESS, 1 NOT_STARTED
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-1', userId: 'user-lead-1', status: 'IN_PROGRESS' },
        { id: 'tc-2', userId: 'user-collab-2', status: 'NOT_STARTED' },
      ]);

      (db.task.update as any).mockResolvedValue({
        id: 'task-200',
        status: 'IN_PROGRESS',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'IN_PROGRESS', user: { id: 'user-lead-1', name: 'Alice' } },
          { id: 'tc-2', userId: 'user-collab-2', status: 'NOT_STARTED', user: { id: 'user-collab-2', name: 'Bob' } },
        ],
      });

      const request = new Request('http://localhost:3000/api/tasks/task-200', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      });

      const res = await updateTask(request, { params: Promise.resolve({ id: 'task-200' }) });
      expect(res.status).toBe(200);

      // Collaborator record tc-1 was updated to IN_PROGRESS
      expect(db.taskCollaborator.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tc-1' },
          data: expect.objectContaining({
            status: 'IN_PROGRESS',
          }),
        })
      );
    });

    it('updates actor TaskCollaborator even when body.status === task.status if actor personal status is different', async () => {
      // Mock session user is user-collab-2 (who is still NOT_STARTED)
      (authHelpers.getSessionUser as any).mockResolvedValue({
        id: 'user-collab-2',
        name: 'Bob Collab',
        companyId: 'company-1',
        role: 'USER',
      });

      // Overall task is already IN_PROGRESS because user-lead-1 started it
      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-200',
        title: 'Collaborative Dev Task',
        companyId: 'company-1',
        status: 'IN_PROGRESS',
        assignedToId: 'user-lead-1',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'IN_PROGRESS' },
          { id: 'tc-2', userId: 'user-collab-2', status: 'NOT_STARTED' },
        ],
      });

      (db.taskCollaborator.findUnique as any).mockResolvedValue({
        id: 'tc-2',
        taskId: 'task-200',
        userId: 'user-collab-2',
        status: 'NOT_STARTED',
      });
      (db.taskCollaborator.findFirst as any).mockResolvedValue({
        id: 'tc-2',
        taskId: 'task-200',
        userId: 'user-collab-2',
        status: 'NOT_STARTED',
      });

      (db.taskCollaborator.update as any).mockResolvedValue({
        id: 'tc-2',
        taskId: 'task-200',
        userId: 'user-collab-2',
        status: 'IN_PROGRESS',
      });

      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-1', userId: 'user-lead-1', status: 'IN_PROGRESS' },
        { id: 'tc-2', userId: 'user-collab-2', status: 'IN_PROGRESS' },
      ]);

      (db.task.update as any).mockResolvedValue({
        id: 'task-200',
        status: 'IN_PROGRESS',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'IN_PROGRESS', user: { id: 'user-lead-1', name: 'Alice' } },
          { id: 'tc-2', userId: 'user-collab-2', status: 'IN_PROGRESS', user: { id: 'user-collab-2', name: 'Bob' } },
        ],
      });

      const request = new Request('http://localhost:3000/api/tasks/task-200', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      });

      const res = await updateTask(request, { params: Promise.resolve({ id: 'task-200' }) });
      expect(res.status).toBe(200);

      // Collaborator tc-2 MUST be updated to IN_PROGRESS
      expect(db.taskCollaborator.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tc-2' },
          data: expect.objectContaining({
            status: 'IN_PROGRESS',
          }),
        })
      );
    });

    it('partial completion does NOT complete the overall task when other collaborators are still in progress', async () => {
      // Mock session user is user-lead-1 marking COMPLETE
      (authHelpers.getSessionUser as any).mockResolvedValue({
        id: 'user-lead-1',
        name: 'Alice Lead',
        companyId: 'company-1',
        role: 'USER',
      });

      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-200',
        title: 'Collaborative Dev Task',
        companyId: 'company-1',
        status: 'IN_PROGRESS',
        assignedToId: 'user-lead-1',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'IN_PROGRESS' },
          { id: 'tc-2', userId: 'user-collab-2', status: 'IN_PROGRESS' },
        ],
      });

      (db.taskCollaborator.findUnique as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-200',
        userId: 'user-lead-1',
        status: 'IN_PROGRESS',
      });
      (db.taskCollaborator.findFirst as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-200',
        userId: 'user-lead-1',
        status: 'IN_PROGRESS',
      });

      (db.taskCollaborator.update as any).mockResolvedValue({
        id: 'tc-1',
        taskId: 'task-200',
        userId: 'user-lead-1',
        status: 'COMPLETE',
      });

      // 1 complete, 1 in progress -> overall status remains IN_PROGRESS
      (db.taskCollaborator.findMany as any).mockResolvedValue([
        { id: 'tc-1', userId: 'user-lead-1', status: 'COMPLETE' },
        { id: 'tc-2', userId: 'user-collab-2', status: 'IN_PROGRESS' },
      ]);

      (db.task.update as any).mockResolvedValue({
        id: 'task-200',
        status: 'IN_PROGRESS',
        collaborators: [
          { id: 'tc-1', userId: 'user-lead-1', status: 'COMPLETE', user: { id: 'user-lead-1', name: 'Alice' } },
          { id: 'tc-2', userId: 'user-collab-2', status: 'IN_PROGRESS', user: { id: 'user-collab-2', name: 'Bob' } },
        ],
      });

      const request = new Request('http://localhost:3000/api/tasks/task-200', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETE' }),
      });

      const res = await updateTask(request, { params: Promise.resolve({ id: 'task-200' }) });
      expect(res.status).toBe(200);

      // Task status should NOT be set to COMPLETE yet
      expect(db.task.update).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-200' },
          data: expect.objectContaining({
            status: 'COMPLETE',
          }),
        })
      );
    });
  });
});
