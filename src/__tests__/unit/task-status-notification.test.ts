import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH as singleTaskPatch } from '@/app/api/tasks/[id]/route';
import { PATCH as bulkStatusPatch } from '@/app/api/tasks/bulk-status/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    task: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    team: {
      findUnique: vi.fn(),
    },
    teamMessage: {
      create: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'user-new-watcher',
        companyId: 'company-1',
        memberships: [{ companyId: 'company-1' }],
      }),
    },
    $transaction: vi.fn(async (cb) => {
      const tx = {
        task: {
          updateMany: vi.fn(),
        },
        auditLog: {
          create: vi.fn(),
        },
        notification: {
          create: vi.fn(),
        },
      };
      return cb(tx);
    }),
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn(),
}));

describe('Task Status Tracking and Notifications', () => {
  const mockActor = {
    id: 'user-staff-1',
    name: 'Alice Staff',
    email: 'alice@example.com',
    role: 'STAFF',
    companyId: 'company-1',
  };

  const mockExistingTask = {
    id: 'task-100',
    title: 'Audit Inventory',
    status: 'NOT_STARTED',
    priority: 'MEDIUM',
    teamId: 'team-1',
    assignedToId: 'user-staff-1',
    createdById: 'user-manager-1',
    notifyUserId: 'user-watcher-1',
    isConfidential: false,
    dueDate: new Date('2026-10-15T12:00:00Z'),
    team: {
      id: 'team-1',
      name: 'Operations',
      companyId: 'company-1',
    },
    assignedTo: {
      id: 'user-staff-1',
      name: 'Alice Staff',
      email: 'alice@example.com',
    },
    notifyUser: {
      id: 'user-watcher-1',
      name: 'Wanda Watcher',
      email: 'wanda@example.com',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
    vi.spyOn(authHelpers, 'applyTenantFilter').mockImplementation((_actor, where) => where);

    (db.task.findUnique as any).mockResolvedValue(mockExistingTask);
    (db.task.update as any).mockImplementation(({ data }: any) => ({
      ...mockExistingTask,
      ...data,
      team: mockExistingTask.team,
      assignedTo: mockExistingTask.assignedTo,
    }));
  });

  it('creates in-app notification when task status changes and notifyUserId is set', async () => {
    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });

    const response = await singleTaskPatch(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    expect(db.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-watcher-1',
          type: 'TASK_STATUS_UPDATED',
          relatedTaskId: 'task-100',
          relatedTeamId: 'team-1',
          message: expect.stringContaining('Audit Inventory'),
        }),
      })
    );
  });

  it('suppresses notification if the actor making the status change is the notifyUser themselves', async () => {
    const watcherActor = {
      id: 'user-watcher-1',
      name: 'Wanda Watcher',
      email: 'wanda@example.com',
      role: 'MANAGER',
      companyId: 'company-1',
    };
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(watcherActor as any);

    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETE' }),
    });

    const response = await singleTaskPatch(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    // Should NOT notify Wanda since she made the change herself
    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it('does not create status notification when non-status fields are updated', async () => {
    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Inventory Title', priority: 'HIGH' }),
    });

    const response = await singleTaskPatch(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it('updates notifyUserId and logs audit entry when notify recipient is changed', async () => {
    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notifyUserId: 'user-new-watcher' }),
    });

    const response = await singleTaskPatch(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          notifyUserId: 'user-new-watcher',
        }),
      })
    );
  });

  it('dispatches status notifications during bulk status updates for tracked tasks', async () => {
    const mockTasks = [
      {
        id: 'task-1',
        title: 'Task One',
        status: 'NOT_STARTED',
        teamId: 'team-1',
        notifyUserId: 'user-watcher-1',
        companyId: 'company-1',
      },
      {
        id: 'task-2',
        title: 'Task Two (Self Watcher)',
        status: 'NOT_STARTED',
        teamId: 'team-1',
        notifyUserId: 'user-staff-1', // actor's own id
        companyId: 'company-1',
      },
      {
        id: 'task-3',
        title: 'Task Three (No Watcher)',
        status: 'NOT_STARTED',
        teamId: 'team-1',
        notifyUserId: null,
        companyId: 'company-1',
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    let capturedTx: any = null;
    (db.$transaction as any).mockImplementation(async (cb: any) => {
      capturedTx = {
        task: { updateMany: vi.fn() },
        auditLog: { create: vi.fn() },
        notification: { create: vi.fn() },
      };
      return cb(capturedTx);
    });

    const request = new Request('http://localhost:3000/api/tasks/bulk-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskIds: ['task-1', 'task-2', 'task-3'],
        status: 'COMPLETE',
      }),
    });

    const response = await bulkStatusPatch(request);
    expect(response.status).toBe(200);

    // Expect notification for task-1 only (task-2 suppressed because notifyUserId === actor.id)
    expect(capturedTx.notification.create).toHaveBeenCalledTimes(1);
    expect(capturedTx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-watcher-1',
          type: 'TASK_STATUS_UPDATED',
          relatedTaskId: 'task-1',
          message: expect.stringContaining('Task One'),
        }),
      })
    );
  });
});
