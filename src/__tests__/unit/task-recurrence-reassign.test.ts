import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH as updateTask } from '@/app/api/tasks/[id]/route';
import { POST as reassignTask } from '@/app/api/tasks/[id]/reassign/route';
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
    user: {
      findUnique: vi.fn(),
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

describe('Recurring Task Reallocation - Root Template Synchronization', () => {
  const mockActor = {
    id: 'user-manager-1',
    name: 'Mary Manager',
    email: 'mary@example.com',
    role: 'MANAGER',
    companyId: 'company-1',
  };

  const mockAssigneeBob = {
    id: 'user-bob',
    name: 'Bob Staff',
    email: 'bob@example.com',
    companyId: 'company-1',
    memberships: [{ companyId: 'company-1' }],
  };

  const mockRootTask = {
    id: 'task-root-1',
    title: 'Daily Safety Inspection',
    status: 'NOT_STARTED',
    priority: 'HIGH',
    teamId: 'team-1',
    assignedToId: 'user-alice',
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
      managerId: 'user-manager-1',
    },
    assignedTo: {
      id: 'user-alice',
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
    vi.spyOn(authHelpers, 'canManageUser').mockResolvedValue(true);

    (db.user.findUnique as any).mockResolvedValue(mockAssigneeBob);
    (db.teamMember.findFirst as any).mockResolvedValue({ userId: 'user-bob', teamId: 'team-1' });
    (db.team.findUnique as any).mockResolvedValue(mockRootTask.team);
  });

  it('synchronises root template when reallocating an instance via PATCH /api/tasks/[id]', async () => {
    (db.task.findUnique as any).mockResolvedValue(mockInstanceTask);
    (db.task.update as any).mockImplementation(({ where, data }: any) => ({
      ...mockInstanceTask,
      ...data,
    }));

    const request = new Request('http://localhost:3000/api/tasks/task-instance-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignedToId: 'user-bob' }),
    });

    const response = await updateTask(request, { params: Promise.resolve({ id: 'task-instance-1' }) });
    expect(response.status).toBe(200);

    // Root template should be synchronised to Bob
    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          assignedToId: 'user-bob',
        }),
      })
    );
  });

  it('synchronises root template when reallocating an instance via POST /api/tasks/[id]/reassign', async () => {
    (db.task.findUnique as any).mockResolvedValue(mockInstanceTask);
    (db.task.update as any).mockImplementation(({ where, data }: any) => ({
      ...mockInstanceTask,
      ...data,
    }));

    const request = new Request('http://localhost:3000/api/tasks/task-instance-1/reassign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newAssigneeId: 'user-bob' }),
    });

    const response = await reassignTask(request, { params: Promise.resolve({ id: 'task-instance-1' }) });
    expect(response.status).toBe(200);

    // Root template should be synchronised to Bob
    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          assignedToId: 'user-bob',
        }),
      })
    );
  });
});
