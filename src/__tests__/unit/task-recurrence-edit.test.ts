import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH } from '@/app/api/tasks/[id]/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';
import { logAudit } from '@/lib/audit';

vi.mock('@/lib/db', () => ({
  db: {
    task: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    team: {
      findUnique: vi.fn(),
    },
    teamMember: {
      findFirst: vi.fn(),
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
  logAudit: vi.fn(),
}));

describe('Edit Task Repeat Frequency', () => {
  const mockActor = {
    id: 'user-manager-1',
    name: 'Bob Manager',
    email: 'bob@example.com',
    role: 'MANAGER',
    companyId: 'company-1',
  };

  const mockRootTask = {
    id: 'task-root-1',
    title: 'Daily Equipment Check',
    status: 'NOT_STARTED',
    priority: 'HIGH',
    teamId: 'team-1',
    assignedToId: 'user-staff-1',
    createdById: 'user-manager-1',
    isRecurring: true,
    recurrencePattern: 'DAILY_MF',
    recurringTemplateId: null,
    isConfidential: false,
    dueDate: new Date('2026-10-15T12:00:00Z'),
    estimatedHours: 1,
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
  };

  const mockInstanceTask = {
    ...mockRootTask,
    id: 'task-instance-1',
    recurringTemplateId: 'task-root-1',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);

    (db.task.update as any).mockImplementation(({ where, data }: any) => ({
      ...(where.id === mockRootTask.id ? mockRootTask : mockInstanceTask),
      ...data,
    }));
  });

  it('updates recurrencePattern and isRecurring on a root recurring task', async () => {
    (db.task.findUnique as any).mockResolvedValue(mockRootTask);

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recurrencePattern: 'WEEKLY' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(response.status).toBe(200);

    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          recurrencePattern: 'WEEKLY',
          isRecurring: true,
        }),
      })
    );

    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: 'task-root-1',
        action: 'RECURRENCE_PATTERN_CHANGED',
        details: expect.stringContaining('DAILY_MF to WEEKLY'),
      })
    );
  });

  it('stops recurrence when recurrencePattern is changed to NONE', async () => {
    (db.task.findUnique as any).mockResolvedValue(mockRootTask);

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recurrencePattern: 'NONE' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(response.status).toBe(200);

    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          recurrencePattern: 'NONE',
          isRecurring: false,
        }),
      })
    );
  });

  it('converts a one-off task into a recurring task when pattern is selected', async () => {
    const oneOffTask = {
      ...mockRootTask,
      isRecurring: false,
      recurrencePattern: 'NONE',
    };
    (db.task.findUnique as any).mockResolvedValue(oneOffTask);

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recurrencePattern: 'MONTHLY' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(response.status).toBe(200);

    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          recurrencePattern: 'MONTHLY',
          isRecurring: true,
        }),
      })
    );
  });

  it('synchronises root template when editing a recurring instance', async () => {
    (db.task.findUnique as any).mockResolvedValue(mockInstanceTask);

    const request = new Request('http://localhost:3000/api/tasks/task-instance-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recurrencePattern: 'WEEKLY' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-instance-1' }) });
    expect(response.status).toBe(200);

    // Verify root template was also updated so future spawned tasks adopt the new pattern
    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          recurrencePattern: 'WEEKLY',
          isRecurring: true,
        }),
      })
    );
  });

  it('does not log audit entry if recurrencePattern did not change', async () => {
    (db.task.findUnique as any).mockResolvedValue(mockRootTask);

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recurrencePattern: 'DAILY_MF' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(response.status).toBe(200);

    expect(logAudit).not.toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RECURRENCE_PATTERN_CHANGED',
      })
    );
  });
});
