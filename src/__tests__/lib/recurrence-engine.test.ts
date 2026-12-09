import { describe, it, expect, vi } from 'vitest';
import {
  computeNextDueDate,
  calculateVirtualRecurringWorkload,
  spawnNextRecurringInstance,
  resolveTaskTargetId,
} from '@/lib/recurrence';

describe('Recurrence Engine: Date Calculations (computeNextDueDate)', () => {
  it('advances DAILY_MF from Monday to Tuesday at identical time', () => {
    const monday = new Date('2026-10-05T09:00:00.000Z'); // Monday
    const next = computeNextDueDate(monday, 'DAILY_MF', monday);
    
    expect(next.toISOString()).toBe('2026-10-06T09:00:00.000Z'); // Tuesday
    expect(next.getUTCHours()).toBe(9);
    expect(next.getUTCMinutes()).toBe(0);
  });

  it('advances DAILY_MF over the weekend from Friday to Monday', () => {
    const friday = new Date('2026-10-09T14:30:00.000Z'); // Friday
    const next = computeNextDueDate(friday, 'DAILY_MF', friday);
    
    expect(next.toISOString()).toBe('2026-10-12T14:30:00.000Z'); // Monday
    expect(next.getUTCDay()).toBe(1); // Monday
    expect(next.getUTCHours()).toBe(14);
    expect(next.getUTCMinutes()).toBe(30);
  });

  it('advances DAILY_SS to the immediate next calendar day including weekends', () => {
    const saturday = new Date('2026-10-10T10:00:00.000Z'); // Saturday
    const next = computeNextDueDate(saturday, 'DAILY_SS', saturday);
    
    expect(next.toISOString()).toBe('2026-10-11T10:00:00.000Z'); // Sunday
    expect(next.getUTCDay()).toBe(0); // Sunday
  });

  it('advances WEEKLY by exactly 7 days preserving weekday and time', () => {
    const wednesday = new Date('2026-10-07T11:15:00.000Z'); // Wednesday
    const next = computeNextDueDate(wednesday, 'WEEKLY', wednesday);
    
    expect(next.toISOString()).toBe('2026-10-14T11:15:00.000Z'); // Next Wednesday
    expect(next.getUTCDay()).toBe(3); // Wednesday
  });

  it('advances MONTHLY to the same day next month', () => {
    const midMonth = new Date('2026-03-15T08:00:00.000Z');
    const next = computeNextDueDate(midMonth, 'MONTHLY', midMonth);
    
    expect(next.getUTCFullYear()).toBe(2026);
    expect(next.getUTCMonth()).toBe(3); // April (0-indexed 3)
    expect(next.getUTCDate()).toBe(15);
    expect(next.getUTCHours()).toBe(8);
  });

  it('handles MONTHLY leap/short month end gracefully (e.g. Jan 31 -> Feb 28)', () => {
    const jan31 = new Date('2026-01-31T12:00:00.000Z');
    const next = computeNextDueDate(jan31, 'MONTHLY', jan31);
    
    expect(next.getUTCFullYear()).toBe(2026);
    expect(next.getUTCMonth()).toBe(1); // February (0-indexed 1)
    expect(next.getUTCDate()).toBe(28); // 2026 is non-leap
    expect(next.getUTCHours()).toBe(12);
  });

  it('advances overdue tasks forward past reference date to prevent past instance spawning', () => {
    // Task due 2 weeks ago completed today (Monday Oct 19)
    const overdueTaskDueDate = new Date('2026-10-05T09:00:00.000Z'); // Oct 5
    const completedToday = new Date('2026-10-19T11:00:00.000Z'); // Oct 19 (Monday)

    const next = computeNextDueDate(overdueTaskDueDate, 'DAILY_MF', completedToday);
    
    // Must be Tuesday Oct 20, NOT Oct 6
    expect(next.getUTCDate()).toBe(20);
    expect(next.getUTCMonth()).toBe(9); // October
    expect(next.getUTCHours()).toBe(9);
    expect(next.getTime()).toBeGreaterThan(completedToday.getTime());
  });
});

describe('Recurrence Engine: Virtual Projected Workload', () => {
  const windowStart = new Date('2026-10-05T00:00:00.000Z'); // Monday
  const windowEnd = new Date('2026-10-12T00:00:00.000Z');   // Next Monday (7 days)

  it('projects DAILY_MF recurring template across the 5 weekdays', () => {
    const templates = [
      {
        id: 'tmpl-1',
        title: 'Daily Standup',
        estimatedHours: 1.0,
        isRecurring: true,
        recurrencePattern: 'DAILY_MF',
        dueDate: new Date('2026-10-05T09:00:00.000Z'),
        assignedToId: 'user-1',
        teamId: 'team-1',
      },
    ];

    const result = calculateVirtualRecurringWorkload({
      templates,
      existingTasks: [],
      windowStart,
      windowEnd,
    });

    // 5 weekdays * 1.0h = 5.0h
    expect(result.totalProjectedHours).toBe(5.0);
    expect(result.occurrencesByDay.monday).toBe(1.0);
    expect(result.occurrencesByDay.tuesday).toBe(1.0);
    expect(result.occurrencesByDay.wednesday).toBe(1.0);
    expect(result.occurrencesByDay.thursday).toBe(1.0);
    expect(result.occurrencesByDay.friday).toBe(1.0);
    expect(result.occurrencesByDay.saturday || 0).toBe(0);
    expect(result.occurrencesByDay.sunday || 0).toBe(0);
  });

  it('does NOT double-count days where a concrete task instance already exists', () => {
    const templates = [
      {
        id: 'tmpl-1',
        title: 'Daily Standup',
        estimatedHours: 1.0,
        isRecurring: true,
        recurrencePattern: 'DAILY_MF',
        dueDate: new Date('2026-10-05T09:00:00.000Z'),
        assignedToId: 'user-1',
        teamId: 'team-1',
      },
    ];

    // Monday task already exists as concrete active task
    const existingTasks = [
      {
        id: 'task-monday',
        recurringTemplateId: 'tmpl-1',
        dueDate: new Date('2026-10-05T09:00:00.000Z'),
        status: 'NOT_STARTED',
        estimatedHours: 1.0,
      },
    ];

    const result = calculateVirtualRecurringWorkload({
      templates,
      existingTasks,
      windowStart,
      windowEnd,
    });

    // Monday is already in existingTasks, so only Tue, Wed, Thu, Fri are projected (4.0h)
    expect(result.totalProjectedHours).toBe(4.0);
    expect(result.occurrencesByDay.monday || 0).toBe(0);
    expect(result.occurrencesByDay.tuesday).toBe(1.0);
    expect(result.occurrencesByDay.wednesday).toBe(1.0);
    expect(result.occurrencesByDay.thursday).toBe(1.0);
    expect(result.occurrencesByDay.friday).toBe(1.0);
  });

  describe('Projected Recurring Task Objects & Local Timezone Deduplication', () => {
    it('returns projectedTasksByDay and allProjectedTasks with isProjectedRecurring: true for days without a concrete task', () => {
      const templates = [
        {
          id: 'tmpl-1',
          title: 'Daily Safety Inspection',
          estimatedHours: 1.5,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          assignedToId: 'user-1',
          teamId: 'team-1',
        },
      ];

      const existingTasks = [
        {
          id: 'task-monday',
          recurringTemplateId: 'tmpl-1',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          status: 'NOT_STARTED',
          estimatedHours: 1.5,
        },
      ];

      const result = calculateVirtualRecurringWorkload({
        templates,
        existingTasks,
        windowStart,
        windowEnd,
      });

      expect(result.projectedTasksByDay).toBeDefined();
      expect(result.projectedTasksByDay.monday).toHaveLength(0);
      expect(result.projectedTasksByDay.tuesday).toHaveLength(1);
      expect(result.projectedTasksByDay.tuesday[0]).toMatchObject({
        id: 'projected-tmpl-1-tuesday',
        title: 'Daily Safety Inspection',
        estimatedHours: 1.5,
        isRecurring: true,
        isProjectedRecurring: true,
        recurringTemplateId: 'tmpl-1',
        status: 'NOT_STARTED',
      });
      expect(result.allProjectedTasks).toHaveLength(4); // Tue, Wed, Thu, Fri
    });

    it('deduplicates concrete recurring tasks even when windowStart is local midnight in non-UTC timezone (e.g. BST UTC+1)', () => {
      // 2026-10-04T23:00:00.000Z is Monday 00:00:00 in BST (UTC+1)
      const bstWindowStart = new Date('2026-10-04T23:00:00.000Z');
      const bstWindowEnd = new Date('2026-10-11T23:00:00.000Z');

      const templates = [
        {
          id: 'tmpl-daily',
          title: 'Morning Fleet Check',
          estimatedHours: 1.0,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T08:00:00.000Z'), // Monday 09:00 BST
          assignedToId: 'user-1',
          teamId: 'team-1',
        },
      ];

      const existingTasks = [
        {
          id: 'task-concrete-mon',
          recurringTemplateId: 'tmpl-daily',
          dueDate: new Date('2026-10-05T08:00:00.000Z'), // Monday 09:00 BST
          status: 'NOT_STARTED',
          estimatedHours: 1.0,
        },
      ];

      const result = calculateVirtualRecurringWorkload({
        templates,
        existingTasks,
        windowStart: bstWindowStart,
        windowEnd: bstWindowEnd,
      });

      expect(result.occurrencesByDay.monday || 0).toBe(0);
      expect(result.projectedTasksByDay.monday).toHaveLength(0);
      expect(result.occurrencesByDay.tuesday).toBe(1.0);
    });

    it('deduplicates unlinked concrete recurring tasks matching template title and assignee on the same day', () => {
      const templates = [
        {
          id: 'tmpl-daily',
          title: 'Daily Dispatch Audit',
          estimatedHours: 1.5,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          assignedToId: 'user-1',
          teamId: 'team-1',
        },
      ];

      // Task in DB on Tuesday that has isRecurring: true but null recurringTemplateId
      const existingTasks = [
        {
          id: 'task-concrete-tue',
          recurringTemplateId: null,
          isRecurring: true,
          title: 'Daily Dispatch Audit',
          assignedToId: 'user-1',
          dueDate: new Date('2026-10-06T09:00:00.000Z'), // Tuesday
          status: 'NOT_STARTED',
          estimatedHours: 1.5,
        },
      ];

      const result = calculateVirtualRecurringWorkload({
        templates,
        existingTasks,
        windowStart,
        windowEnd,
      });

      expect(result.occurrencesByDay.tuesday || 0).toBe(0);
      expect(result.projectedTasksByDay.tuesday).toHaveLength(0);
      expect(result.occurrencesByDay.monday).toBe(1.5);
    });
  });

  describe('Single Active Instance, Deduplication & No Projections on Today', () => {
    it('never emits duplicate projected recurring tasks when multiple/orphaned templates exist for the same task and due date/time', () => {
      const templates = [
        {
          id: 'tmpl-root-1',
          title: 'Daily Handover Sync',
          estimatedHours: 1.0,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          assignedToId: 'user-1',
          teamId: 'team-1',
          status: 'COMPLETE',
        },
        {
          id: 'tmpl-orphan-2',
          title: 'Daily Handover Sync',
          estimatedHours: 1.0,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          assignedToId: 'user-1',
          teamId: 'team-1',
          status: 'COMPLETE',
        },
      ];

      const existingTasks = [
        {
          id: 'task-active-tue',
          title: 'Daily Handover Sync',
          recurringTemplateId: 'tmpl-root-1',
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          assignedToId: 'user-1',
          dueDate: new Date('2026-10-06T09:00:00.000Z'), // Tuesday
          status: 'NOT_STARTED',
          estimatedHours: 1.0,
        },
      ];

      const result = calculateVirtualRecurringWorkload({
        templates,
        existingTasks,
        windowStart,
        windowEnd,
      });

      // Wednesday, Thursday, Friday should have at most 1 projected task each
      expect(result.projectedTasksByDay.wednesday).toHaveLength(1);
      expect(result.projectedTasksByDay.thursday).toHaveLength(1);
      expect(result.projectedTasksByDay.friday).toHaveLength(1);
      // And realTaskId points to the active concrete instance
      expect(result.projectedTasksByDay.wednesday[0].realTaskId).toBe('task-active-tue');
    });

    it('never projects a recurring task on Today when excludeToday is true or when completed today', () => {
      const templates = [
        {
          id: 'tmpl-1',
          title: 'Morning Check',
          estimatedHours: 1.0,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          assignedToId: 'user-1',
          teamId: 'team-1',
          status: 'COMPLETE',
        },
      ];

      const existingTasks = [
        {
          id: 'task-completed-mon',
          title: 'Morning Check',
          recurringTemplateId: 'tmpl-1',
          assignedToId: 'user-1',
          dueDate: new Date('2026-10-05T09:00:00.000Z'), // Completed on Monday (Today)
          status: 'COMPLETE',
          estimatedHours: 1.0,
        },
        {
          id: 'task-spawned-tue',
          title: 'Morning Check',
          recurringTemplateId: 'tmpl-1',
          assignedToId: 'user-1',
          dueDate: new Date('2026-10-06T09:00:00.000Z'), // Active on Tuesday
          status: 'NOT_STARTED',
          estimatedHours: 1.0,
        },
      ];

      const result = calculateVirtualRecurringWorkload({
        templates,
        existingTasks,
        windowStart,
        windowEnd,
        excludeToday: true,
      });

      expect(result.projectedTasksByDay.monday).toHaveLength(0);
      expect(result.projectedTasksByDay['2026-10-05']).toHaveLength(0);
      expect(result.projectedTasksByDay.tuesday).toHaveLength(0); // Concrete task exists on Tuesday
      expect(result.projectedTasksByDay.wednesday).toHaveLength(1);
      expect(result.projectedTasksByDay.wednesday[0].realTaskId).toBe('task-spawned-tue');
    });

    it('skips COMPLETE templates that have no active incomplete instance (deleted series)', () => {
      const templates = [
        {
          id: 'tmpl-deleted-series',
          title: 'Deleted Series Task',
          estimatedHours: 1.0,
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          dueDate: new Date('2026-10-05T09:00:00.000Z'),
          assignedToId: 'user-1',
          teamId: 'team-1',
          status: 'COMPLETE',
        },
      ];

      const result = calculateVirtualRecurringWorkload({
        templates,
        existingTasks: [],
        windowStart,
        windowEnd,
      });

      expect(result.allProjectedTasks).toHaveLength(0);
      expect(result.totalProjectedHours).toBe(0);
    });
  });
});

describe('Recurrence Engine: JIT Instance Spawning (spawnNextRecurringInstance)', () => {
  const mockRootTemplate = {
    id: 'task-root-1',
    title: 'Daily Report',
    description: 'Submit daily updates',
    status: 'COMPLETE',
    priority: 'HIGH',
    estimatedHours: 1.0,
    dueDate: new Date('2026-10-05T09:00:00.000Z'),
    companyId: 'company-1',
    assignedToId: 'user-original-alice',
    createdById: 'user-manager',
    teamId: 'team-1',
    categoryId: 'cat-1',
    processId: 'proc-1',
    isRecurring: true,
    recurrencePattern: 'DAILY_MF',
    recurringTemplateId: null,
    isConfidential: false,
    notifyUserId: null,
  };

  const mockCompletedInstance = {
    ...mockRootTemplate,
    id: 'task-instance-1',
    recurringTemplateId: 'task-root-1',
    assignedToId: 'user-latest-bob', // Reallocated to Bob
    dueDate: new Date('2026-10-06T09:00:00.000Z'),
  };

  it('spawns the next instance against the latest allocated user instead of the original template user', async () => {
    const mockPrisma = {
      task: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          if (where.id === 'task-root-1') return Promise.resolve(mockRootTemplate);
          return Promise.resolve(null);
        }),
        findFirst: vi.fn().mockResolvedValue(null), // No active instance pending
        create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'task-instance-2', ...data })),
        update: vi.fn().mockResolvedValue(mockRootTemplate),
      },
      taskDependency: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const spawned = await spawnNextRecurringInstance(mockCompletedInstance, mockPrisma);

    expect(spawned).toBeDefined();
    // Must be assigned to Bob (the latest assignee), NOT Alice (the original template assignee)
    expect(mockPrisma.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assignedToId: 'user-latest-bob',
          recurringTemplateId: 'task-root-1',
        }),
      })
    );
    expect(spawned.assignedToId).toBe('user-latest-bob');

    // Root template assignee should also be synchronised to Bob so future JIT spawning and projections stay aligned
    expect(mockPrisma.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          assignedToId: 'user-latest-bob',
        }),
      })
    );
  });

  it('preserves unassigned status (null) when reallocated to unassigned', async () => {
    const unassignedInstance = {
      ...mockCompletedInstance,
      assignedToId: null,
    };

    const mockPrisma = {
      task: {
        findUnique: vi.fn().mockImplementation(({ where }: any) => {
          if (where.id === 'task-root-1') return Promise.resolve(mockRootTemplate);
          return Promise.resolve(null);
        }),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'task-instance-3', ...data })),
        update: vi.fn().mockResolvedValue(mockRootTemplate),
      },
      taskDependency: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const spawned = await spawnNextRecurringInstance(unassignedInstance, mockPrisma);

    expect(spawned).toBeDefined();
    expect(mockPrisma.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assignedToId: null,
        }),
      })
    );
    expect(mockPrisma.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'task-root-1' },
        data: expect.objectContaining({
          assignedToId: null,
        }),
      })
    );
  });

  it('spawns next instance when root task itself was reallocated and completed', async () => {
    const reallocatedRoot = {
      ...mockRootTemplate,
      assignedToId: 'user-charlie',
    };

    const mockPrisma = {
      task: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'task-instance-from-root', ...data })),
        update: vi.fn(),
      },
      taskDependency: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const spawned = await spawnNextRecurringInstance(reallocatedRoot, mockPrisma);

    expect(spawned).toBeDefined();
    expect(mockPrisma.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          assignedToId: 'user-charlie',
          recurringTemplateId: 'task-root-1',
        }),
      })
    );
  });

  it('does not spawn duplicate instance if active instance already exists (idempotent)', async () => {
    const mockPrisma = {
      task: {
        findUnique: vi.fn().mockResolvedValue(mockRootTemplate),
        findFirst: vi.fn().mockResolvedValue({ id: 'active-task', status: 'IN_PROGRESS' }),
        create: vi.fn(),
        update: vi.fn(),
      },
    };

    const spawned = await spawnNextRecurringInstance(mockCompletedInstance, mockPrisma);
    expect(spawned).toBeNull();
    expect(mockPrisma.task.create).not.toHaveBeenCalled();
  });
});

describe('resolveTaskTargetId', () => {
  it('returns task.id for a concrete spawned recurring instance even when recurringTemplateId is set', () => {
    const concreteInstance = {
      id: 'task-instance-oct-29',
      recurringTemplateId: 'task-template-sep-03',
      isProjectedRecurring: false,
    };
    expect(resolveTaskTargetId(concreteInstance)).toBe('task-instance-oct-29');
  });

  it('returns realTaskId or recurringTemplateId for a virtual projected recurring task', () => {
    const projectedWithReal = {
      id: 'projected-tmpl-1-monday',
      realTaskId: 'task-instance-oct-29',
      recurringTemplateId: 'task-template-sep-03',
      isProjectedRecurring: true,
    };
    expect(resolveTaskTargetId(projectedWithReal)).toBe('task-instance-oct-29');

    const projectedWithoutReal = {
      id: 'projected-tmpl-1-monday',
      recurringTemplateId: 'task-template-sep-03',
      isProjectedRecurring: true,
    };
    expect(resolveTaskTargetId(projectedWithoutReal)).toBe('task-template-sep-03');
  });
});


