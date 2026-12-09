import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH, DELETE, GET } from '@/app/api/tasks/[id]/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';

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
    },
    task: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    taskDependency: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
    notification: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn().mockResolvedValue(true),
}));

describe('JIT Recurring Task Generation on Completion (PATCH /api/tasks/[id])', () => {
  const mockActor = {
    id: 'user-actor-1',
    companyId: 'company-1',
    role: 'STAFF',
  };

  const mockTeam = {
    id: 'team-1',
    name: 'Ops Team',
    companyId: 'company-1',
    managerId: 'manager-1',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
    (db.team.findUnique as any).mockResolvedValue(mockTeam);
  });

  it('spawns the next recurring instance when a recurring task is marked COMPLETE', async () => {
    const mondayDueDate = new Date('2026-10-05T09:00:00.000Z'); // Monday
    const recurringTask = {
      id: 'task-root-1',
      title: 'Daily Logistics Briefing',
      description: 'Review shipment manifest',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      estimatedHours: 1.5,
      dueDate: mondayDueDate,
      companyId: 'company-1',
      assignedToId: 'user-actor-1',
      createdById: 'user-actor-1',
      teamId: 'team-1',
      categoryId: null,
      processId: null,
      isRecurring: true,
      recurrencePattern: 'DAILY_MF',
      recurringTemplateId: null,
      team: mockTeam,
    };

    (db.task.findUnique as any).mockResolvedValue(recurringTask);
    (db.task.update as any).mockImplementation(({ data }: any) =>
      Promise.resolve({ ...recurringTask, ...data })
    );

    // No active instance currently exists
    (db.task.findFirst as any).mockResolvedValue(null);
    (db.task.create as any).mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'task-instance-2', ...data })
    );

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETE' }),
    });

    const res = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(res.status).toBe(200);

    // Verify task update marked it COMPLETE
    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({ status: 'COMPLETE' }),
      })
    );

    // Verify next instance was created with status NOT_STARTED and recurringTemplateId pointing to root
    expect(db.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Daily Logistics Briefing',
          status: 'NOT_STARTED',
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          recurringTemplateId: 'task-root-1',
          estimatedHours: 1.5,
          teamId: 'team-1',
          assignedToId: 'user-actor-1',
        }),
      })
    );
  });

  it('does NOT spawn a next instance when a non-recurring task is marked COMPLETE', async () => {
    const nonRecurringTask = {
      id: 'task-normal-1',
      title: 'Fix Warehouse Scanner #3',
      status: 'IN_PROGRESS',
      isRecurring: false,
      recurrencePattern: 'NONE',
      recurringTemplateId: null,
      team: mockTeam,
    };

    (db.task.findUnique as any).mockResolvedValue(nonRecurringTask);
    (db.task.update as any).mockImplementation(({ data }: any) =>
      Promise.resolve({ ...nonRecurringTask, ...data })
    );

    const request = new Request('http://localhost:3000/api/tasks/task-normal-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETE' }),
    });

    const res = await PATCH(request, { params: Promise.resolve({ id: 'task-normal-1' }) });
    expect(res.status).toBe(200);

    expect(db.task.create).not.toHaveBeenCalled();
  });

  it('enforces idempotency and skips creation if an active instance already exists', async () => {
    const recurringTask = {
      id: 'task-root-1',
      title: 'Daily Standup',
      status: 'IN_PROGRESS',
      isRecurring: true,
      recurrencePattern: 'DAILY_MF',
      recurringTemplateId: null,
      team: mockTeam,
      dueDate: new Date(),
    };

    (db.task.findUnique as any).mockResolvedValue(recurringTask);
    (db.task.update as any).mockImplementation(({ data }: any) =>
      Promise.resolve({ ...recurringTask, ...data })
    );

    // Simulate that an incomplete instance already exists
    (db.task.findFirst as any).mockResolvedValue({
      id: 'task-already-open',
      status: 'NOT_STARTED',
      recurringTemplateId: 'task-root-1',
    });

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETE' }),
    });

    const res = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(res.status).toBe(200);

    // db.task.create should NOT be called due to idempotency guard
    expect(db.task.create).not.toHaveBeenCalled();
  });

  it('does NOT spawn a next instance when updating non-status fields (e.g. priority)', async () => {
    const recurringTask = {
      id: 'task-root-1',
      title: 'Daily Standup',
      status: 'IN_PROGRESS',
      priority: 'LOW',
      isRecurring: true,
      recurrencePattern: 'DAILY_MF',
      recurringTemplateId: null,
      team: mockTeam,
      dueDate: new Date(),
    };

    (db.task.findUnique as any).mockResolvedValue(recurringTask);
    (db.task.update as any).mockImplementation(({ data }: any) =>
      Promise.resolve({ ...recurringTask, ...data })
    );

    const request = new Request('http://localhost:3000/api/tasks/task-root-1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: 'HIGH' }),
    });

    const res = await PATCH(request, { params: Promise.resolve({ id: 'task-root-1' }) });
    expect(res.status).toBe(200);

    expect(db.task.create).not.toHaveBeenCalled();
  });

  describe('Recurring Task Deletion Modes & Projected ID Resolution', () => {
    it('stops the entire recurring series when DELETE is called with mode=series (default)', async () => {
      const activeInstance = {
        id: 'task-active-2',
        title: 'Daily Logistics Briefing',
        status: 'NOT_STARTED',
        isRecurring: true,
        recurrencePattern: 'DAILY_MF',
        recurringTemplateId: 'task-root-1',
        companyId: 'company-1',
        assignedToId: 'user-actor-1',
        createdById: 'user-actor-1',
        teamId: 'team-1',
        team: mockTeam,
      };

      (db.task.findUnique as any).mockResolvedValue(activeInstance);
      (db.task.updateMany as any).mockResolvedValue({ count: 1 });
      (db.task.deleteMany as any).mockResolvedValue({ count: 1 });
      (db.task.delete as any).mockResolvedValue(activeInstance);

      const request = new Request('http://localhost:3000/api/tasks/task-active-2?mode=series', {
        method: 'DELETE',
      });

      const res = await DELETE(request, { params: Promise.resolve({ id: 'task-active-2' }) });
      expect(res.status).toBe(200);

      // Completed history should have isRecurring set to false so it never re-projects
      expect(db.task.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            isRecurring: false,
            recurrencePattern: 'NONE',
            recurringTemplateId: null,
          },
        })
      );
      expect(db.task.delete).toHaveBeenCalledWith({ where: { id: 'task-active-2' } });
    });

    it('advances to the next occurrence and deletes only the current task when DELETE is called with mode=occurrence', async () => {
      const activeInstance = {
        id: 'task-active-2',
        title: 'Daily Logistics Briefing',
        status: 'NOT_STARTED',
        priority: 'HIGH',
        estimatedHours: 1.5,
        dueDate: new Date('2026-10-05T09:00:00.000Z'),
        isRecurring: true,
        recurrencePattern: 'DAILY_MF',
        recurringTemplateId: 'task-root-1',
        companyId: 'company-1',
        assignedToId: 'user-actor-1',
        createdById: 'user-actor-1',
        teamId: 'team-1',
        team: mockTeam,
      };

      (db.task.findUnique as any).mockResolvedValue(activeInstance);
      (db.task.findFirst as any).mockResolvedValue(null);
      (db.task.create as any).mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'task-next-3', ...data })
      );
      (db.task.delete as any).mockResolvedValue(activeInstance);

      const request = new Request('http://localhost:3000/api/tasks/task-active-2?mode=occurrence', {
        method: 'DELETE',
      });

      const res = await DELETE(request, { params: Promise.resolve({ id: 'task-active-2' }) });
      expect(res.status).toBe(200);

      expect(db.task.create).toHaveBeenCalled();
      expect(db.task.delete).toHaveBeenCalledWith({ where: { id: 'task-active-2' } });
    });
  });

  describe('GET /api/tasks/[id] activeRecurringInstance lookup', () => {
    it('attaches activeRecurringInstance when fetching a completed recurring template that has an open instance', async () => {
      (db.task.findUnique as any).mockResolvedValue({
        id: 'task-root-1',
        title: 'Weekly Sync',
        status: 'COMPLETE',
        companyId: 'company-1',
        isRecurring: true,
        recurrencePattern: 'WEEKLY',
        recurringTemplateId: null,
        isConfidential: false,
      });
      (db.task.findFirst as any).mockResolvedValue({
        id: 'task-active-oct29',
        title: 'Weekly Sync',
        dueDate: new Date('2026-10-29T07:00:00.000Z'),
        status: 'IN_PROGRESS',
      });

      const req = new Request('http://localhost:3000/api/tasks/task-root-1');
      const res = await GET(req, { params: Promise.resolve({ id: 'task-root-1' }) });
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.activeRecurringInstance).toEqual(
        expect.objectContaining({
          id: 'task-active-oct29',
          status: 'IN_PROGRESS',
        })
      );
    });
  });
});
