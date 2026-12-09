import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from '@/app/api/workload/team/[id]/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
    },
  },
}));

describe('Task Hours Allocation & Workload Precision Tests', () => {
  const mockActor = {
    id: 'user-manager-1',
    companyId: 'company-1',
    role: 'MANAGER',
  };

  const mockTeam = {
    id: 'team-ops',
    name: 'Operations Team',
    companyId: 'company-1',
    manager: { id: 'user-manager-1', name: 'Ops Manager', email: 'manager@example.com' },
    members: [
      {
        user: {
          id: 'user-alice',
          name: 'Alice Engineer',
          email: 'alice@example.com',
          role: 'STAFF',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
        },
      },
    ],
  };

  // Helper to construct a Monday at 09:00 UTC of the CURRENT week
  const getCurrentWeekDate = (dayOffset: number) => {
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const target = new Date(now);
    target.setDate(diff + dayOffset);
    target.setUTCHours(9, 0, 0, 0);
    return target;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-07T09:00:00.000Z')); // Pin to Monday so Mon–Sun rolling window is deterministic
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
    (db.team.findUnique as any).mockResolvedValue(mockTeam);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Defect A: strictly isolates dailyCapacity so future weeks do not leak into this week by day-of-week', async () => {
    // Current week Wednesday (day offset 2 from Monday)
    const thisWednesday = getCurrentWeekDate(2);
    // Future Wednesday: 4 weeks ahead
    const futureWednesday = new Date(thisWednesday.getTime() + 28 * 24 * 60 * 60 * 1000);

    const mockTasks = [
      {
        id: 'task-this-wed',
        title: 'Current Week Inspection',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: 4,
        status: 'IN_PROGRESS',
        dueDate: thisWednesday.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 'task-future-wed',
        title: 'Quarterly Audit (Future Week)',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: 6,
        status: 'NOT_STARTED',
        dueDate: futureWednesday.toISOString(), // Same day of week (Wednesday), but 4 weeks later!
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-ops');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-ops' }) });
    expect(res.status).toBe(200);

    const json = await res.json();
    const aliceWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-alice');
    expect(aliceWorkload).toBeDefined();

    // Wednesday capacity MUST only count the 4h task due THIS Wednesday, NOT the 6h task due in 4 weeks
    const wedCapacity = aliceWorkload.dailyCapacity.wednesday;
    expect(wedCapacity.allocatedHours).toBe(4);
    expect(wedCapacity.projectHours).toBe(4);
    expect(wedCapacity.taskCount).toBe(1);
    expect(wedCapacity.tasks).toHaveLength(1);
    expect(wedCapacity.tasks[0].id).toBe('task-this-wed');
  });

  it('Defect B: separates weekly allocated hours from total active backlog hours', async () => {
    const thisMonday = getCurrentWeekDate(0);
    const thisTuesday = getCurrentWeekDate(1);
    const futureDate = new Date(thisMonday.getTime() + 35 * 24 * 60 * 60 * 1000); // 5 weeks ahead

    const mockTasks = [
      {
        id: 'task-mon',
        title: 'Monday Line Setup',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: 8,
        status: 'IN_PROGRESS',
        dueDate: thisMonday.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 'task-tue',
        title: 'Tuesday Maintenance',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: 4,
        status: 'IN_PROGRESS',
        dueDate: thisTuesday.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 'task-backlog-1',
        title: 'Far Future Overhaul',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: 20,
        status: 'NOT_STARTED',
        dueDate: futureDate.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-ops');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-ops' }) });
    expect(res.status).toBe(200);

    const json = await res.json();
    const aliceWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-alice');
    expect(aliceWorkload).toBeDefined();

    // Weekly allocated hours = 8h (Mon) + 4h (Tue) = 12h
    // Under the bug, this was 8 + 4 + 20 = 32h!
    expect(aliceWorkload.allocatedHours).toBe(12);
    expect(aliceWorkload.projectTaskHours).toBe(12);
    // Remaining hours for Alice's 40h work week should be 40 - 12 = 28h
    expect(aliceWorkload.remainingHours).toBe(28);

    // Total lifetime backlog hours should report 32h (12h this week + 20h future)
    expect(aliceWorkload.backlogHours).toBe(32);
    expect(aliceWorkload.taskCount).toBe(3);
  });

  it('Defect C: handles fallback values, null estimatedHours, and floating points without NaN', async () => {
    const thisThursday = getCurrentWeekDate(3);

    const mockTasks = [
      {
        id: 'task-null-hours',
        title: 'Quick Check (No estimated hours provided)',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: null,
        status: 'IN_PROGRESS',
        dueDate: thisThursday.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 'task-float-hours',
        title: 'Calibration',
        teamId: 'team-ops',
        companyId: 'company-1',
        assignedToId: 'user-alice',
        estimatedHours: 2.75,
        status: 'IN_PROGRESS',
        dueDate: thisThursday.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
        team: { id: 'team-ops', name: 'Operations Team' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-ops');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-ops' }) });
    expect(res.status).toBe(200);

    const json = await res.json();
    const aliceWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-alice');
    expect(aliceWorkload).toBeDefined();

    // Null hours defaults to 0.5, float is 2.75 -> total = 3.25 -> rounded to 3.3 or exact 3.3
    expect(isNaN(aliceWorkload.allocatedHours)).toBe(false);
    expect(aliceWorkload.allocatedHours).toBeCloseTo(3.3, 1);
    expect(aliceWorkload.remainingHours).toBeCloseTo(36.7, 1);
  });

  describe('Strict One-Off vs Recurring Partition & Projected Tasks in Daily Capacity', () => {
    it('Scenario B: correctly partitions concrete recurring tasks on Monday and does NOT double-count them', async () => {
      const thisMonday = getCurrentWeekDate(0);

      // 4 one-off tasks (3.5h) + 1 concrete recurring task (1.5h)
      const mockTasks = [
        {
          id: 'oneoff-1',
          title: 'One-off Task 1',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.0,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: false,
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        {
          id: 'oneoff-2',
          title: 'One-off Task 2',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.0,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: false,
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        {
          id: 'oneoff-3',
          title: 'One-off Task 3',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.0,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: false,
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        {
          id: 'oneoff-4',
          title: 'One-off Task 4',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 0.5,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: false,
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        {
          id: 'concrete-rec-mon',
          title: 'Daily Fleet Standup',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.5,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          recurringTemplateId: 'tmpl-standup',
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        // The root template for Daily Fleet Standup
        {
          id: 'tmpl-standup',
          title: 'Daily Fleet Standup',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.5,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
      ];

      (db.task.findMany as any).mockResolvedValue(mockTasks);

      const request = new Request('http://localhost:3000/api/workload/team/team-ops');
      const res = await GET(request, { params: Promise.resolve({ id: 'team-ops' }) });
      expect(res.status).toBe(200);

      const json = await res.json();
      const alice = json.membersWorkload.find((m: any) => m.user.id === 'user-alice');
      const monCap = alice.dailyCapacity.monday;

      // In the old buggy code: projectHours = 5.0 (lumped all 5 tasks), recurringHours = 1.5 (virtual recurrence), allocatedHours = 6.5!
      // In correct code: projectHours strictly represents one-off tasks (3.5h), recurring represents recurring (1.5h), allocated = 5.0h!
      expect(monCap.projectHours).toBe(3.5);
      expect(monCap.recurringHours).toBe(1.5);
      expect(monCap.allocatedHours).toBe(5.0);
    });

    it('Scenario A: includes projected recurring tasks in dailyCapacity tasks and taskCount', async () => {
      const thisMonday = getCurrentWeekDate(0);
      const thisTuesday = getCurrentWeekDate(1);

      // On Tuesday, Alice has 2 one-off tasks (2.0h). She also has a DAILY_MF template (1.5h) whose active task is on Monday.
      const mockTasks = [
        {
          id: 'oneoff-tue-1',
          title: 'Tuesday Task 1',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.0,
          status: 'NOT_STARTED',
          dueDate: thisTuesday.toISOString(),
          isRecurring: false,
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        {
          id: 'oneoff-tue-2',
          title: 'Tuesday Task 2',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.0,
          status: 'NOT_STARTED',
          dueDate: thisTuesday.toISOString(),
          isRecurring: false,
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        // Active Monday recurring task
        {
          id: 'active-mon-rec',
          title: 'Daily Fleet Standup',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.5,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          recurringTemplateId: 'tmpl-standup',
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
        // Root template
        {
          id: 'tmpl-standup',
          title: 'Daily Fleet Standup',
          teamId: 'team-ops',
          companyId: 'company-1',
          assignedToId: 'user-alice',
          estimatedHours: 1.5,
          status: 'NOT_STARTED',
          dueDate: thisMonday.toISOString(),
          isRecurring: true,
          recurrencePattern: 'DAILY_MF',
          recurringTemplateId: null,
          assignedTo: { id: 'user-alice', name: 'Alice Engineer', email: 'alice@example.com' },
          team: { id: 'team-ops', name: 'Operations Team' },
        },
      ];

      (db.task.findMany as any).mockResolvedValue(mockTasks);

      const request = new Request('http://localhost:3000/api/workload/team/team-ops');
      const res = await GET(request, { params: Promise.resolve({ id: 'team-ops' }) });
      expect(res.status).toBe(200);

      const json = await res.json();
      const alice = json.membersWorkload.find((m: any) => m.user.id === 'user-alice');
      const tueCap = alice.dailyCapacity.tuesday;

      // Tuesday: 2 one-off tasks (2.0h) + 1 projected recurring task (1.5h) = 3.5h allocated
      expect(tueCap.projectHours).toBe(2.0);
      expect(tueCap.recurringHours).toBe(1.5);
      expect(tueCap.allocatedHours).toBe(3.5);

      // The task count should be 3 (2 concrete + 1 projected recurring task)
      expect(tueCap.taskCount).toBe(3);
      const projectedTask = tueCap.tasks.find((t: any) => t.isProjectedRecurring);
      expect(projectedTask).toBeDefined();
      expect(projectedTask.title).toBe('Daily Fleet Standup');
      expect(projectedTask.isProjectedRecurring).toBe(true);
    });
  });
});
