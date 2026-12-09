import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST, DELETE } from '@/app/api/tasks/[id]/dependencies/route';
import { PATCH as updateTaskPatch } from '@/app/api/tasks/[id]/route';
import { db } from '@/lib/db';
import { inheritRecurringTaskDependencies } from '@/lib/task-dependencies';
import * as authHelpers from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    task: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    taskDependency: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    team: {
      findUnique: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    teamMessage: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn(),
}));

describe('Task Dependencies & Cycle Prevention', () => {
  const mockActor = {
    id: 'user-manager-1',
    name: 'Bob Manager',
    email: 'bob@example.com',
    role: 'MANAGER',
    companyId: 'company-1',
  };

  const taskA = {
    id: 'task-A',
    title: 'Task A: Offload Truck',
    companyId: 'company-1',
    teamId: 'team-ops',
    assignedToId: 'user-staff-1',
    status: 'IN_PROGRESS',
    isConfidential: false,
    team: { id: 'team-ops', companyId: 'company-1' },
    assignedTo: { id: 'user-staff-1', name: 'Alice Staff' },
  };

  const taskB = {
    id: 'task-B',
    title: 'Task B: Sort Inventory',
    companyId: 'company-1',
    teamId: 'team-ops',
    assignedToId: 'user-staff-2',
    status: 'NOT_STARTED',
    isConfidential: false,
    team: { id: 'team-ops', companyId: 'company-1' },
    assignedTo: { id: 'user-staff-2', name: 'Charlie Staff' },
  };

  const taskC = {
    id: 'task-C',
    title: 'Task C: Deliver to Floor',
    companyId: 'company-1',
    teamId: 'team-logistics',
    assignedToId: 'user-staff-3',
    status: 'NOT_STARTED',
    isConfidential: false,
    team: { id: 'team-logistics', companyId: 'company-1' },
    assignedTo: { id: 'user-staff-3', name: 'David Staff' },
  };

  const confidentialTask = {
    id: 'task-confidential',
    title: 'Secret Board Deck Audit',
    companyId: 'company-1',
    teamId: 'team-ops',
    assignedToId: 'user-other',
    status: 'IN_PROGRESS',
    isConfidential: true,
    team: { id: 'team-ops', companyId: 'company-1' },
    assignedTo: { id: 'user-other', name: 'Other User' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
  });

  describe('Cycle Detection and Validation in POST', () => {
    it('rejects self-dependency: task cannot depend on itself', async () => {
      (db.task.findUnique as any).mockResolvedValue(taskA);

      const request = new Request('http://localhost:3000/api/tasks/task-A/dependencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: 'task-A' }),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect(response.status).toBe(400);
      const text = await response.text();
      expect(text).toContain('cannot depend on itself');
    });

    it('rejects direct circular dependency: A depends on B, so B cannot depend on A', async () => {
      // Trying to make A depend on B, but B already depends on A
      (db.task.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'task-A') return Promise.resolve(taskA);
        if (where.id === 'task-B') return Promise.resolve(taskB);
        return Promise.resolve(null);
      });

      // Existing dependency: B depends on A
      (db.taskDependency.findMany as any).mockResolvedValue([
        { taskId: 'task-B', dependsOnId: 'task-A' },
      ]);

      const request = new Request('http://localhost:3000/api/tasks/task-A/dependencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: 'task-B' }),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect(response.status).toBe(400);
      const text = await response.text();
      expect(text.toLowerCase()).toContain('circular dependency');
    });

    it('rejects transitive circular dependency: A -> B -> C -> A', async () => {
      (db.task.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'task-A') return Promise.resolve(taskA);
        if (where.id === 'task-C') return Promise.resolve(taskC);
        return Promise.resolve(null);
      });

      // Existing: C depends on B, B depends on A
      (db.taskDependency.findMany as any).mockResolvedValue([
        { taskId: 'task-C', dependsOnId: 'task-B' },
        { taskId: 'task-B', dependsOnId: 'task-A' },
      ]);

      // Attempting to make A depend on C would close the loop A -> C -> B -> A
      const request = new Request('http://localhost:3000/api/tasks/task-A/dependencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: 'task-C' }),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect(response.status).toBe(400);
      const text = await response.text();
      expect(text.toLowerCase()).toContain('circular dependency');
    });

    it('allows valid cross-team dependency link within same company', async () => {
      (db.task.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'task-B') return Promise.resolve(taskB);
        if (where.id === 'task-C') return Promise.resolve(taskC);
        return Promise.resolve(null);
      });

      (db.taskDependency.findMany as any).mockResolvedValue([]);
      (db.taskDependency.findFirst as any).mockResolvedValue(null);
      (db.taskDependency.create as any).mockResolvedValue({
        id: 'dep-1',
        taskId: 'task-B',
        dependsOnId: 'task-C',
      });

      const request = new Request('http://localhost:3000/api/tasks/task-B/dependencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: 'task-C' }),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'task-B' }) });
      expect(response.status).toBe(201);
      expect(db.taskDependency.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            taskId: 'task-B',
            dependsOnId: 'task-C',
          },
        })
      );
    });

    it('rejects linking to a confidential task if actor is not the assignee', async () => {
      (db.task.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'task-B') return Promise.resolve(taskB);
        if (where.id === 'task-confidential') return Promise.resolve(confidentialTask);
        return Promise.resolve(null);
      });

      const request = new Request('http://localhost:3000/api/tasks/task-B/dependencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: 'task-confidential' }),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'task-B' }) });
      // Should reject confidential task to protect privacy
      expect([403, 404]).toContain(response.status);
    });
  });

  describe('GET Dependencies with Confidential Masking', () => {
    it('masks title of confidential prerequisites for non-assignees', async () => {
      (db.task.findUnique as any).mockResolvedValue(taskB);

      (db.taskDependency.findMany as any).mockImplementation(({ where }: any) => {
        if (where.taskId === 'task-B') {
          return Promise.resolve([
            {
              id: 'dep-conf',
              taskId: 'task-B',
              dependsOnId: 'task-confidential',
              dependsOn: confidentialTask,
            },
          ]);
        }
        return Promise.resolve([]);
      });

      const request = new Request('http://localhost:3000/api/tasks/task-B/dependencies');
      const response = await GET(request, { params: Promise.resolve({ id: 'task-B' }) });
      expect(response.status).toBe(200);

      const json = await response.json();
      expect(json.blockedBy).toHaveLength(1);
      // Title must be masked as "Confidential Task"
      expect(json.blockedBy[0].dependsOn.title).toBe('Confidential Task');
      // Status and metadata remain visible
      expect(json.blockedBy[0].dependsOn.status).toBe('IN_PROGRESS');
    });
  });

  describe('Unblocking Hook and Notifications', () => {
    it('dispatches TASK_UNBLOCKED notification when the final prerequisite reaches COMPLETE', async () => {
      (db.task.findUnique as any).mockResolvedValue({
        ...taskA,
        status: 'IN_PROGRESS',
      });

      (db.task.update as any).mockResolvedValue({
        ...taskA,
        status: 'COMPLETE',
      });

      // Task B depends on Task A. Task A is the only prerequisite, and it just completed!
      (db.taskDependency.findMany as any).mockImplementation(({ where }: any) => {
        if (where.dependsOnId === 'task-A') {
          return Promise.resolve([
            {
              taskId: 'task-B',
              dependsOnId: 'task-A',
              task: {
                ...taskB,
                blockedBy: [
                  { dependsOn: { id: 'task-A', status: 'COMPLETE' } },
                ],
              },
            },
          ]);
        }
        return Promise.resolve([]);
      });

      const request = new Request('http://localhost:3000/api/tasks/task-A', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETE' }),
      });

      const response = await updateTaskPatch(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect(response.status).toBe(200);

      expect(db.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-staff-2',
            type: 'TASK_UNBLOCKED',
            message: expect.stringContaining('Task B: Sort Inventory'),
          }),
        })
      );
    });

    it('does NOT notify downstream task if another prerequisite is still incomplete', async () => {
      (db.task.findUnique as any).mockResolvedValue({
        ...taskA,
        status: 'IN_PROGRESS',
      });

      (db.task.update as any).mockResolvedValue({
        ...taskA,
        status: 'COMPLETE',
      });

      // Task B depends on Task A AND Task C. Task C is still NOT_STARTED.
      (db.taskDependency.findMany as any).mockImplementation(({ where }: any) => {
        if (where.dependsOnId === 'task-A') {
          return Promise.resolve([
            {
              taskId: 'task-B',
              dependsOnId: 'task-A',
              task: {
                ...taskB,
                blockedBy: [
                  { dependsOn: { id: 'task-A', status: 'COMPLETE' } },
                  { dependsOn: { id: 'task-C', status: 'NOT_STARTED' } }, // Still pending!
                ],
              },
            },
          ]);
        }
        return Promise.resolve([]);
      });

      const request = new Request('http://localhost:3000/api/tasks/task-A', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETE' }),
      });

      const response = await updateTaskPatch(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect(response.status).toBe(200);

      // Should not notify Task B assignee because Task C still blocks it
      expect(db.notification.create).not.toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'TASK_UNBLOCKED',
          }),
        })
      );
    });
  });

  describe('Tenant Isolation and DELETE Dependency', () => {
    it('rejects dependency link across different companies', async () => {
      const taskOtherCompany = {
        ...taskC,
        companyId: 'company-2',
      };

      (db.task.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'task-A') return Promise.resolve(taskA);
        if (where.id === 'task-other') return Promise.resolve(taskOtherCompany);
        return Promise.resolve(null);
      });

      const request = new Request('http://localhost:3000/api/tasks/task-A/dependencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dependsOnId: 'task-other' }),
      });

      const response = await POST(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect([403, 404]).toContain(response.status);
    });

    it('successfully deletes a dependency link by dependencyId', async () => {
      (db.task.findUnique as any).mockResolvedValue(taskA);
      (db.taskDependency.findUnique as any).mockResolvedValue({
        id: 'dep-1',
        taskId: 'task-A',
        dependsOnId: 'task-B',
      });
      (db.taskDependency.delete as any).mockResolvedValue({ id: 'dep-1' });

      const request = new Request('http://localhost:3000/api/tasks/task-A/dependencies?dependencyId=dep-1', {
        method: 'DELETE',
      });

      const response = await DELETE(request, { params: Promise.resolve({ id: 'task-A' }) });
      expect(response.status).toBe(200);
      expect(db.taskDependency.delete).toHaveBeenCalledWith({
        where: { id: 'dep-1' },
      });
    });
  });

  describe('Recurring Task Dependency Inheritance', () => {
    it('inherits recurring prerequisite when downstream recurring instance spawns', async () => {
      const completedTaskB1 = {
        id: 'task-B-inst1',
        title: 'Daily Manifest Audit #1',
        isRecurring: true,
        recurringTemplateId: 'task-B-root',
        companyId: 'company-1',
      };

      const newlySpawnedB2 = {
        id: 'task-B-inst2',
        title: 'Daily Manifest Audit #2',
        isRecurring: true,
        recurringTemplateId: 'task-B-root',
        companyId: 'company-1',
      };

      // Dependencies on B1 (blocked by A1)
      const mockBlockedBy = [
        {
          id: 'dep-1',
          taskId: 'task-B-inst1',
          dependsOnId: 'task-A-inst1',
          dependsOn: {
            id: 'task-A-inst1',
            isRecurring: true,
            recurringTemplateId: 'task-A-root',
            status: 'COMPLETE',
          },
        },
      ];

      (db.taskDependency.findMany as any).mockImplementation(({ where }: any) => {
        if (where?.taskId?.in) return Promise.resolve(mockBlockedBy);
        if (where?.dependsOnId?.in) return Promise.resolve([]);
        return Promise.resolve([]);
      });

      // Active instance for series A is task-A-inst2
      (db.task.findFirst as any).mockImplementation(({ where }: any) => {
        return Promise.resolve({
          id: 'task-A-inst2',
          title: 'Daily Truck Offload #2',
          isRecurring: true,
          recurringTemplateId: 'task-A-root',
          status: 'NOT_STARTED',
        });
      });

      (db.taskDependency.findFirst as any).mockResolvedValue(null);
      (db.taskDependency.create as any).mockResolvedValue({ id: 'dep-new' });

      await inheritRecurringTaskDependencies(newlySpawnedB2, completedTaskB1, 'task-B-root', db);

      expect(db.taskDependency.create).toHaveBeenCalledWith({
        data: {
          taskId: 'task-B-inst2',
          dependsOnId: 'task-A-inst2',
        },
      });
    });

    it('links downstream recurring task when prerequisite recurring instance spawns (bidirectional hook)', async () => {
      const completedTaskA1 = {
        id: 'task-A-inst1',
        title: 'Daily Truck Offload #1',
        isRecurring: true,
        recurringTemplateId: 'task-A-root',
        companyId: 'company-1',
      };

      const newlySpawnedA2 = {
        id: 'task-A-inst2',
        title: 'Daily Truck Offload #2',
        isRecurring: true,
        recurringTemplateId: 'task-A-root',
        companyId: 'company-1',
      };

      // Series A blocks series B
      const mockBlocking = [
        {
          id: 'dep-1',
          taskId: 'task-B-inst1',
          dependsOnId: 'task-A-inst1',
          task: {
            id: 'task-B-inst1',
            isRecurring: true,
            recurringTemplateId: 'task-B-root',
            status: 'COMPLETE',
          },
        },
      ];

      (db.taskDependency.findMany as any).mockImplementation(({ where }: any) => {
        if (where?.taskId?.in) return Promise.resolve([]);
        if (where?.dependsOnId?.in) return Promise.resolve(mockBlocking);
        return Promise.resolve([]);
      });

      // Active instance for downstream series B is task-B-inst2
      (db.task.findFirst as any).mockImplementation(({ where }: any) => {
        return Promise.resolve({
          id: 'task-B-inst2',
          title: 'Daily Manifest Audit #2',
          isRecurring: true,
          recurringTemplateId: 'task-B-root',
          status: 'NOT_STARTED',
        });
      });

      (db.taskDependency.findFirst as any).mockResolvedValue(null);
      (db.taskDependency.create as any).mockResolvedValue({ id: 'dep-new-downstream' });

      await inheritRecurringTaskDependencies(newlySpawnedA2, completedTaskA1, 'task-A-root', db);

      expect(db.taskDependency.create).toHaveBeenCalledWith({
        data: {
          taskId: 'task-B-inst2',
          dependsOnId: 'task-A-inst2',
        },
      });
    });

    it('retains incomplete one-off prerequisites, but drops completed one-offs', async () => {
      const completedTaskB1 = {
        id: 'task-B-inst1',
        title: 'Weekly Report #1',
        isRecurring: true,
        recurringTemplateId: 'task-B-root',
        companyId: 'company-1',
      };

      const newlySpawnedB2 = {
        id: 'task-B-inst2',
        title: 'Weekly Report #2',
        isRecurring: true,
        recurringTemplateId: 'task-B-root',
        companyId: 'company-1',
      };

      const mockBlockedBy = [
        {
          id: 'dep-oneoff-open',
          taskId: 'task-B-inst1',
          dependsOnId: 'task-oneoff-pending',
          dependsOn: {
            id: 'task-oneoff-pending',
            isRecurring: false,
            status: 'IN_PROGRESS',
          },
        },
        {
          id: 'dep-oneoff-done',
          taskId: 'task-B-inst1',
          dependsOnId: 'task-oneoff-done',
          dependsOn: {
            id: 'task-oneoff-done',
            isRecurring: false,
            status: 'COMPLETE',
          },
        },
      ];

      (db.taskDependency.findMany as any).mockImplementation(({ where }: any) => {
        if (where?.taskId?.in) return Promise.resolve(mockBlockedBy);
        if (where?.dependsOnId?.in) return Promise.resolve([]);
        return Promise.resolve([]);
      });

      (db.taskDependency.findFirst as any).mockResolvedValue(null);
      (db.taskDependency.create as any).mockResolvedValue({ id: 'dep-retained' });

      await inheritRecurringTaskDependencies(newlySpawnedB2, completedTaskB1, 'task-B-root', db);

      // Should ONLY create dependency for the pending one-off task
      expect(db.taskDependency.create).toHaveBeenCalledTimes(1);
      expect(db.taskDependency.create).toHaveBeenCalledWith({
        data: {
          taskId: 'task-B-inst2',
          dependsOnId: 'task-oneoff-pending',
        },
      });
    });
  });
});

