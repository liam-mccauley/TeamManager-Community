import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH } from '@/app/api/tasks/bulk-status/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';
import * as recurrence from '@/lib/recurrence';
import { logAudit } from '@/lib/audit';

vi.mock('@/lib/db', () => ({
  db: {
    task: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn().mockImplementation(async (callback) => {
      if (typeof callback === 'function') {
        return callback(db);
      }
      return Promise.all(callback);
    }),
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/lib/recurrence', async () => {
  const actual = await vi.importActual<any>('@/lib/recurrence');
  return {
    ...actual,
    spawnNextRecurringInstance: vi.fn().mockResolvedValue({ id: 'task-next-spawned' }),
  };
});

describe('Bulk Task Status Update API (PATCH /api/tasks/bulk-status)', () => {
  const mockActor = {
    id: 'user-actor-1',
    companyId: 'company-1',
    role: 'STAFF',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
  });

  it('returns 401 if user is not authenticated', async () => {
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(null);

    const req = new Request('http://localhost/api/tasks/bulk-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds: ['task-1'], status: 'COMPLETE' }),
    });

    const res = await PATCH(req);
    expect(res.status).toBe(401);
  });

  it('returns 400 for empty taskIds array or invalid status string', async () => {
    const reqEmpty = new Request('http://localhost/api/tasks/bulk-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds: [], status: 'COMPLETE' }),
    });

    const resEmpty = await PATCH(reqEmpty);
    expect(resEmpty.status).toBe(400);

    const reqInvalid = new Request('http://localhost/api/tasks/bulk-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds: ['task-1'], status: 'NOT_A_VALID_STATUS' }),
    });

    const resInvalid = await PATCH(reqInvalid);
    expect(resInvalid.status).toBe(400);
  });

  it('updates task statuses within company boundaries and returns count', async () => {
    const tasksInCompany = [
      { id: 'task-1', companyId: 'company-1', isRecurring: false, status: 'NOT_STARTED' },
      { id: 'task-2', companyId: 'company-1', isRecurring: false, status: 'IN_PROGRESS' },
    ];

    (db.task.findMany as any).mockResolvedValue(tasksInCompany);
    (db.task.updateMany as any).mockResolvedValue({ count: 2 });

    const req = new Request('http://localhost/api/tasks/bulk-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds: ['task-1', 'task-2'], status: 'IN_PROGRESS' }),
    });

    const res = await PATCH(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.updatedCount).toBe(2);

    expect(db.task.updateMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['task-1', 'task-2'] },
        companyId: 'company-1',
      },
      data: expect.objectContaining({
        status: 'IN_PROGRESS',
        completedAt: null,
      }),
    });

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'task-1',
        action: 'STATUS_CHANGED',
      }),
      expect.anything()
    );
  });

  it('triggers JIT recurrence spawning when recurring tasks are bulk-updated to COMPLETE', async () => {
    const tasksWithRecurring = [
      { id: 'task-1', companyId: 'company-1', isRecurring: true, recurrencePattern: 'DAILY_MF', status: 'NOT_STARTED' },
      { id: 'task-2', companyId: 'company-1', isRecurring: false, status: 'IN_PROGRESS' },
    ];

    (db.task.findMany as any).mockResolvedValue(tasksWithRecurring);
    (db.task.updateMany as any).mockResolvedValue({ count: 2 });

    const req = new Request('http://localhost/api/tasks/bulk-status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskIds: ['task-1', 'task-2'], status: 'COMPLETE' }),
    });

    const res = await PATCH(req);
    expect(res.status).toBe(200);

    expect(db.task.updateMany).toHaveBeenCalledWith({
      where: {
        id: { in: ['task-1', 'task-2'] },
        companyId: 'company-1',
      },
      data: expect.objectContaining({
        status: 'COMPLETE',
        completedAt: expect.any(Date),
      }),
    });

    // spawnNextRecurringInstance should be invoked for the recurring task
    expect(recurrence.spawnNextRecurringInstance).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'task-1', isRecurring: true }),
      expect.anything()
    );
    // Should NOT be called for task-2 (not recurring)
    expect(recurrence.spawnNextRecurringInstance).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: 'task-2' }),
      expect.anything()
    );
  });
});
