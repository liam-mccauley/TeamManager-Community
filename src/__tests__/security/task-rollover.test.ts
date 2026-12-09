import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncOverdueRollovers, resetRolloverSyncCache } from '@/lib/rollover';

describe('Automatic Overdue Task Rollover Engine (syncOverdueRollovers)', () => {
  beforeEach(() => {
    resetRolloverSyncCache();
    vi.clearAllMocks();
  });

  it('rolls forward incomplete tasks with dueDate < startOfToday to Today with time preserved', async () => {
    const mockTasks = [
      {
        id: 'task-1',
        title: 'Overdue Project Audit',
        dueDate: new Date('2026-10-20T14:30:00Z'),
        originalDueDate: null,
      },
    ];

    const mockPrisma = {
      task: {
        findMany: vi.fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce(mockTasks)
          .mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    };

    const referenceDate = new Date('2026-10-22T09:00:00Z');
    const result = await syncOverdueRollovers(
      { companyId: 'comp-1', referenceDate, force: true },
      mockPrisma as any
    );

    expect(result.rolledOverCount).toBe(1);
    expect(mockPrisma.task.findMany).toHaveBeenCalledWith({
      where: {
        status: { not: 'COMPLETE' },
        dueDate: { lt: expect.any(Date) },
        isRecurring: false,
        recurringTemplateId: null,
        companyId: 'comp-1',
      },
      select: expect.any(Object),
    });

    expect(mockPrisma.task.update).toHaveBeenCalledWith({
      where: { id: 'task-1' },
      data: {
        dueDate: expect.any(Date),
        originalDueDate: mockTasks[0].dueDate,
        isRollover: true,
      },
    });

    // Check updated dueDate has target year/month/day of referenceDate and hours/mins of old dueDate
    const updateCall = mockPrisma.task.update.mock.calls[0][0];
    const updatedDueDate = new Date(updateCall.data.dueDate);
    const oldDueDate = new Date(mockTasks[0].dueDate);
    expect(updatedDueDate.getHours()).toBe(oldDueDate.getHours());
    expect(updatedDueDate.getMinutes()).toBe(oldDueDate.getMinutes());
    expect(updatedDueDate.getDate()).toBe(referenceDate.getDate());
  });

  it('preserves the very first originalDueDate across multiple subsequent rollovers', async () => {
    const originalFirstDeadline = new Date('2026-10-18T10:00:00Z');
    const yesterdayDate = new Date('2026-10-21T10:00:00Z');

    const mockTasks = [
      {
        id: 'task-multi-roll',
        title: 'Multi-day slipped task',
        dueDate: yesterdayDate,
        originalDueDate: originalFirstDeadline, // Already rolled over previously
      },
    ];

    const mockPrisma = {
      task: {
        findMany: vi.fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce(mockTasks)
          .mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({}),
      },
    };

    const referenceDate = new Date('2026-10-22T08:00:00Z');
    const result = await syncOverdueRollovers(
      { referenceDate, force: true },
      mockPrisma as any
    );

    expect(result.rolledOverCount).toBe(1);
    expect(mockPrisma.task.update).toHaveBeenCalledWith({
      where: { id: 'task-multi-roll' },
      data: {
        dueDate: expect.any(Date),
        originalDueDate: originalFirstDeadline, // MUST NOT be overwritten with yesterday's date
        isRollover: true,
      },
    });
  });

  it('does nothing when no incomplete overdue tasks exist', async () => {
    const mockPrisma = {
      task: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
    };

    const result = await syncOverdueRollovers(
      { companyId: 'comp-1', force: true },
      mockPrisma as any
    );

    expect(result.rolledOverCount).toBe(0);
    expect(mockPrisma.task.update).not.toHaveBeenCalled();
  });

  it('rolls forward an uncompleted recurring task to Today as a single active instance with originalDueDate preserved', async () => {
    const originalDate = new Date('2026-10-23T07:00:00Z');
    const mockOverdueRecurring = [
      {
        id: 'rec-task-1',
        title: 'Management Comms Cell',
        dueDate: originalDate,
        originalDueDate: null,
        assignedToId: 'user-1',
        recurringTemplateId: 'tmpl-comms',
      },
    ];

    const mockPrisma = {
      task: {
        findMany: vi.fn()
          // 1. todayRolloverTasks
          .mockResolvedValueOnce([])
          // 2. overdueNonRecurring
          .mockResolvedValueOnce([])
          // 3. todayActiveRecurring
          .mockResolvedValueOnce([])
          // 4. overdueRecurring
          .mockResolvedValueOnce(mockOverdueRecurring),
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({}),
      },
    };

    const referenceDate = new Date('2026-10-25T09:00:00Z');
    const result = await syncOverdueRollovers(
      { companyId: 'comp-1', referenceDate, force: true },
      mockPrisma as any
    );

    expect(result.rolledOverCount).toBe(1);
    expect(mockPrisma.task.update).toHaveBeenCalledWith({
      where: { id: 'rec-task-1' },
      data: {
        dueDate: expect.any(Date),
        originalDueDate: originalDate,
        isRollover: true,
      },
    });

    const updateCall = mockPrisma.task.update.mock.calls[0][0];
    const newDueDate = new Date(updateCall.data.dueDate);
    expect(newDueDate.getDate()).toBe(referenceDate.getDate());
    expect(newDueDate.getHours()).toBe(originalDate.getHours());
  });

  it('collapses multiple historical overdue instances of the same recurring series into exactly ONE active task on Today', async () => {
    const fridayDate = new Date('2026-10-23T07:00:00Z');
    const thursdayDate = new Date('2026-10-22T07:00:00Z');
    const wednesdayDate = new Date('2026-10-21T07:00:00Z');

    const mockOverdueOccurrences = [
      {
        id: 'rec-friday',
        title: 'Management Comms Cell',
        dueDate: fridayDate, // Latest
        originalDueDate: null,
        assignedToId: 'user-1',
        recurringTemplateId: 'tmpl-comms',
      },
      {
        id: 'rec-thursday',
        title: 'Management Comms Cell',
        dueDate: thursdayDate,
        originalDueDate: null,
        assignedToId: 'user-1',
        recurringTemplateId: 'tmpl-comms',
      },
      {
        id: 'rec-wednesday',
        title: 'Management Comms Cell',
        dueDate: wednesdayDate,
        originalDueDate: null,
        assignedToId: 'user-1',
        recurringTemplateId: 'tmpl-comms',
      },
    ];

    const mockPrisma = {
      task: {
        findMany: vi.fn()
          // 1. todayRolloverTasks
          .mockResolvedValueOnce([])
          // 2. overdueNonRecurring
          .mockResolvedValueOnce([])
          // 3. todayActiveRecurring
          .mockResolvedValueOnce([])
          // 4. overdueRecurring (returns all 3 missed days)
          .mockResolvedValueOnce(mockOverdueOccurrences),
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({}),
      },
    };

    const referenceDate = new Date('2026-10-25T09:00:00Z');
    const result = await syncOverdueRollovers(
      { companyId: 'comp-1', referenceDate, force: true },
      mockPrisma as any
    );

    // EXACTLY 1 instance rolled over (the latest - Friday)
    expect(result.rolledOverCount).toBe(1);
    expect(mockPrisma.task.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.task.update).toHaveBeenCalledWith({
      where: { id: 'rec-friday' },
      data: {
        dueDate: expect.any(Date),
        originalDueDate: fridayDate,
        isRollover: true,
      },
    });
  });

  it('does NOT roll over an overdue recurring task if Today already has an active task for that series', async () => {
    const fridayDate = new Date('2026-10-23T07:00:00Z');
    const mockOverdueOccurrences = [
      {
        id: 'rec-friday',
        title: 'Management Comms Cell',
        dueDate: fridayDate,
        originalDueDate: null,
        assignedToId: 'user-1',
        recurringTemplateId: 'tmpl-comms',
      },
    ];

    const todayActive = [
      {
        id: 'today-comms-task',
        title: 'Management Comms Cell',
        assignedToId: 'user-1',
        recurringTemplateId: 'tmpl-comms',
      },
    ];

    const mockPrisma = {
      task: {
        findMany: vi.fn()
          // 1. todayRolloverTasks
          .mockResolvedValueOnce([])
          // 2. overdueNonRecurring
          .mockResolvedValueOnce([])
          // 3. todayActiveRecurring (Today already has an active task!)
          .mockResolvedValueOnce(todayActive)
          // 4. overdueRecurring
          .mockResolvedValueOnce(mockOverdueOccurrences),
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({}),
      },
    };

    const referenceDate = new Date('2026-10-25T09:00:00Z');
    const result = await syncOverdueRollovers(
      { companyId: 'comp-1', referenceDate, force: true },
      mockPrisma as any
    );

    // Rolled over count is 0 because Today is already active with that routine
    expect(result.rolledOverCount).toBe(0);
    expect(mockPrisma.task.update).not.toHaveBeenCalled();
  });
});
