import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH } from '@/app/api/tasks/[id]/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';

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
      findMany: vi.fn(),
    },
    teamMessage: {
      create: vi.fn(),
    },
    notification: {
      create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn(),
}));

describe('Automated Support Required Team Channel Alert & Manager Escalation', () => {
  const mockActor = {
    id: 'user-staff-1',
    name: 'Alice Staff',
    email: 'alice@example.com',
    role: 'STAFF',
    companyId: 'company-1',
  };

  const mockExistingTask = {
    id: 'task-100',
    title: 'Inspect Conveyor Belt B',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    teamId: 'team-ops',
    assignedToId: 'user-staff-1',
    createdById: 'user-staff-1',
    dueDate: new Date('2026-10-15T12:00:00Z'),
    team: {
      id: 'team-ops',
      name: 'Operations',
      companyId: 'company-1',
      managerId: 'user-manager-1',
    },
    assignedTo: {
      id: 'user-staff-1',
      name: 'Alice Staff',
      email: 'alice@example.com',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
    (db.task.findUnique as any).mockResolvedValue(mockExistingTask);
    (db.team.findUnique as any).mockResolvedValue({
      id: 'team-ops',
      name: 'Operations',
      managerId: 'user-manager-1',
    });
    (db.teamMember.findMany as any).mockResolvedValue([{ userId: 'user-manager-1' }]);
    (db.task.update as any).mockImplementation(({ data }: any) => ({
      ...mockExistingTask,
      ...data,
      team: mockExistingTask.team,
      assignedTo: mockExistingTask.assignedTo,
    }));
  });

  it('posts a team channel message and alerts manager when task status changes to SUPPORT_REQUIRED', async () => {
    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'SUPPORT_REQUIRED' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    // 1. Verify team channel message was created
    expect(db.teamMessage.create).toHaveBeenCalledTimes(1);
    const messageCall = (db.teamMessage.create as any).mock.calls[0][0];
    expect(messageCall.data.teamId).toBe('team-ops');
    expect(messageCall.data.userId).toBe('user-staff-1');
    expect(messageCall.data.content).toContain('[SUPPORT_ALERT');
    expect(messageCall.data.content).toContain('Inspect Conveyor Belt B');

    // 2. Verify notification was dispatched to the team manager
    expect(db.notification.create).toHaveBeenCalledTimes(1);
    const notifCall = (db.notification.create as any).mock.calls[0][0];
    expect(notifCall.data.userId).toBe('user-manager-1');
    expect(notifCall.data.type).toBe('TASK_SUPPORT_REQUIRED');
    expect(notifCall.data.relatedTaskId).toBe('task-100');
  });

  it('does not send a manager notification if the actor is the team manager themselves', async () => {
    const managerActor = {
      id: 'user-manager-1',
      name: 'Bob Manager',
      email: 'manager@example.com',
      role: 'MANAGER',
      companyId: 'company-1',
    };
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(managerActor as any);

    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'SUPPORT_REQUIRED' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    // Channel alert still posted
    expect(db.teamMessage.create).toHaveBeenCalledTimes(1);
    // But no notification to self
    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it('does not trigger support alert if status changes to COMPLETE or IN_PROGRESS', async () => {
    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETE' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    expect(db.teamMessage.create).not.toHaveBeenCalled();
    expect(db.notification.create).not.toHaveBeenCalled();
  });

  it('does not trigger support alert if status was already SUPPORT_REQUIRED', async () => {
    (db.task.findUnique as any).mockResolvedValue({
      ...mockExistingTask,
      status: 'SUPPORT_REQUIRED',
    });

    const request = new Request('http://localhost:3000/api/tasks/task-100', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'SUPPORT_REQUIRED' }),
    });

    const response = await PATCH(request, { params: Promise.resolve({ id: 'task-100' }) });
    expect(response.status).toBe(200);

    expect(db.teamMessage.create).not.toHaveBeenCalled();
    expect(db.notification.create).not.toHaveBeenCalled();
  });
});
