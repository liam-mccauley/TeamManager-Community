import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '@/app/api/tasks/route';
import { PATCH } from '@/app/api/tasks/[id]/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';
import * as notifications from '@/lib/notifications';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    teamMember: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    task: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    notification: {
      create: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      findFirst: vi.fn(),
    },
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/lib/notifications', () => ({
  createNotification: vi.fn().mockResolvedValue({ id: 'notif-1' }),
}));

describe('Unallocated Tasks API & Manager Triage Workflow', () => {
  const mockActor = {
    id: 'user-actor-1',
    companyId: 'company-1',
    role: 'MANAGER',
    canReallocateTasks: true,
  };

  const mockTeam = {
    id: 'team-1',
    name: 'Logistics Alpha',
    companyId: 'company-1',
    managerId: 'manager-1',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
  });

  it('allows creating a task without assignedToId (unallocated) and notifies the team manager', async () => {
    (db.team.findUnique as any).mockResolvedValue(mockTeam);
    (db.teamMember.findMany as any).mockResolvedValue([{ userId: 'manager-1' }]);
    (db.task.create as any).mockImplementation(({ data }: any) => {
      return Promise.resolve({
        id: 'task-new-1',
        title: data.title,
        status: data.status,
        priority: data.priority,
        estimatedHours: data.estimatedHours,
        dueDate: data.dueDate,
        companyId: data.companyId,
        assignedToId: data.assignedToId || null,
        createdById: data.createdById,
        teamId: data.teamId,
      });
    });

    const request = new Request('http://localhost:3000/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Unallocated Intake Pallet #502',
        teamId: 'team-1',
        estimatedHours: 2.5,
        dueDate: new Date().toISOString(),
        // assignedToId is intentionally omitted or null
        assignedToId: null,
      }),
    });

    const res = await POST(request);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.assignedToId).toBeNull();
    expect(json.title).toBe('Unallocated Intake Pallet #502');

    // Verify manager notification was dispatched
    expect(db.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'manager-1',
          type: 'UNALLOCATED_TASK',
          relatedTeamId: 'team-1',
        }),
      })
    );
  });

  it('allocates an unallocated task to a team member and notifies the assignee', async () => {
    const existingTask = {
      id: 'task-unallocated-1',
      title: 'Unallocated Intake Pallet #502',
      teamId: 'team-1',
      companyId: 'company-1',
      assignedToId: null,
      team: mockTeam,
    };

    (db.task.findUnique as any).mockResolvedValue(existingTask);
    (db.user.findUnique as any).mockResolvedValue({
      id: 'user-member-1',
      name: 'Elena Rostova',
      companyId: 'company-1',
      memberships: [{ companyId: 'company-1' }],
    });
    (db.teamMember.findFirst as any).mockResolvedValue({
      teamId: 'team-1',
      userId: 'user-member-1',
    });
    (db.task.update as any).mockImplementation(({ data }: any) => {
      return Promise.resolve({
        ...existingTask,
        ...data,
      });
    });

    const request = new Request('http://localhost:3000/api/tasks/task-unallocated-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        assignedToId: 'user-member-1',
      }),
    });

    const res = await PATCH(request, { params: Promise.resolve({ id: 'task-unallocated-1' }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.assignedToId).toBe('user-member-1');

    // Verify assignment notification sent to new assignee
    expect(db.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-member-1',
          type: 'TASK_REASSIGNED',
          relatedTaskId: 'task-unallocated-1',
        }),
      })
    );
  });
});
