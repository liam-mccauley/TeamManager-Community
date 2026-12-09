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
      update: vi.fn().mockResolvedValue({}),
    },
  },
}));

describe('Multi-Team Workload & Cross-Team Aggregation API', () => {
  const mockActor = {
    id: 'user-actor-1',
    companyId: 'company-1',
    role: 'MANAGER',
  };

  const mockTeamAlpha = {
    id: 'team-alpha',
    name: 'Team Alpha',
    companyId: 'company-1',
    manager: { id: 'user-actor-1', name: 'Manager Mary', email: 'mary@example.com' },
    members: [
      {
        user: {
          id: 'user-john',
          name: 'John MultiTeam',
          email: 'john@example.com',
          role: 'STAFF',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          teams: [
            { teamId: 'team-alpha' },
            { teamId: 'team-beta' },
          ],
        },
      },
      {
        user: {
          id: 'user-single',
          name: 'Single Team Sally',
          email: 'sally@example.com',
          role: 'STAFF',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          teams: [
            { teamId: 'team-alpha' },
          ],
        },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-07T09:00:00.000Z')); // Pin to Monday so rolling 7-day window includes Mon–Fri
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor as any);
    vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('aggregates cross-team active workload and returns unallocated tasks for the requested team', async () => {
    (db.team.findUnique as any).mockResolvedValue(mockTeamAlpha);

    // John has 15h in Team Alpha, and 20h in Team Beta
    // Sally has 10h in Team Alpha
    // There is also an unallocated 5h task belonging to Team Alpha
    const mockTasks = [
      {
        id: 'task-alpha-john',
        title: 'Alpha Delivery',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-john',
        estimatedHours: 15,
        status: 'IN_PROGRESS',
        dueDate: new Date().toISOString(),
        assignedTo: { id: 'user-john', name: 'John MultiTeam', email: 'john@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
      {
        id: 'task-beta-john',
        title: 'Beta Freight Audit',
        teamId: 'team-beta', // Task is in another team!
        companyId: 'company-1',
        assignedToId: 'user-john',
        estimatedHours: 20,
        status: 'IN_PROGRESS',
        dueDate: new Date().toISOString(),
        assignedTo: { id: 'user-john', name: 'John MultiTeam', email: 'john@example.com' },
        team: { id: 'team-beta', name: 'Team Beta' },
      },
      {
        id: 'task-alpha-sally',
        title: 'Sally Pallet Inspection',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-single',
        estimatedHours: 10,
        status: 'IN_PROGRESS',
        dueDate: new Date().toISOString(),
        assignedTo: { id: 'user-single', name: 'Single Team Sally', email: 'sally@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
      {
        id: 'task-alpha-unallocated',
        title: 'Incoming Unallocated Pallet',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: null,
        estimatedHours: 5,
        status: 'NOT_STARTED',
        dueDate: new Date().toISOString(),
        assignedTo: null,
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-alpha');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-alpha' }) });
    expect(res.status).toBe(200);

    const json = await res.json();

    // Verify unallocated tasks are isolated in response
    expect(json.unallocatedCount).toBe(1);
    expect(json.unallocatedTasks).toHaveLength(1);
    expect(json.unallocatedTasks[0].title).toBe('Incoming Unallocated Pallet');

    // Verify John's workload incorporates cross-team tasks
    const johnWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-john');
    expect(johnWorkload).toBeDefined();
    // Total allocated hours = 15h (Alpha) + 20h (Beta) = 35h
    expect(johnWorkload.allocatedHours).toBe(35);
    expect(johnWorkload.thisTeamHours).toBe(15);
    expect(johnWorkload.otherTeamHours).toBe(20);
    expect(johnWorkload.remainingHours).toBe(5); // 40 - 35 = 5

    // Verify Sally's workload
    const sallyWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-single');
    expect(sallyWorkload.allocatedHours).toBe(10);
    expect(sallyWorkload.thisTeamHours).toBe(10);
    expect(sallyWorkload.otherTeamHours).toBe(0);
    expect(sallyWorkload.remainingHours).toBe(30);
  });
  it('correctly attributes virtual recurring task hours to this team and does not leak into otherTeamHours for single-team members', async () => {
    (db.team.findUnique as any).mockResolvedValue(mockTeamAlpha);

    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const mondayDate = new Date(now);
    mondayDate.setDate(diff);
    mondayDate.setUTCHours(9, 0, 0, 0);
    const lastWeekMonday = new Date(mondayDate.getTime() - 7 * 24 * 60 * 60 * 1000);

    const mockTasks = [
      {
        id: 'task-alpha-sally-project',
        title: 'Alpha Floor Inspection',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-single',
        estimatedHours: 2.8,
        status: 'IN_PROGRESS',
        dueDate: mondayDate.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-single', name: 'Single Team Sally', email: 'sally@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
      {
        id: 'template-alpha-sally-recurring',
        title: 'Alpha Recurring Review',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-single',
        estimatedHours: 7.1,
        status: 'NOT_STARTED',
        dueDate: lastWeekMonday.toISOString(),
        isRecurring: true,
        recurrencePattern: 'WEEKLY',
        recurringTemplateId: null,
        assignedTo: { id: 'user-single', name: 'Single Team Sally', email: 'sally@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-alpha');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-alpha' }) });
    expect(res.status).toBe(200);

    const json = await res.json();
    const sallyWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-single');
    expect(sallyWorkload).toBeDefined();

    expect(sallyWorkload.allocatedHours).toBe(9.9);
    expect(sallyWorkload.projectTaskHours).toBe(2.8);
    expect(sallyWorkload.recurringCommittedHours).toBe(7.1);

    expect(sallyWorkload.thisTeamHours).toBe(9.9);
    expect(sallyWorkload.otherTeamHours).toBe(0);
    expect(sallyWorkload.remainingHours).toBe(30.1);
  });

  it('partitions recurring workload across both teams for multi-team members', async () => {
    (db.team.findUnique as any).mockResolvedValue(mockTeamAlpha);

    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const mondayDate = new Date(now);
    mondayDate.setDate(diff);
    mondayDate.setUTCHours(9, 0, 0, 0);
    const lastWeekMonday = new Date(mondayDate.getTime() - 7 * 24 * 60 * 60 * 1000);

    // John has tasks and recurring templates in BOTH Team Alpha and Team Beta:
    // Team Alpha: 5.0h project task + 3.0h recurring template = 8.0h this team
    // Team Beta: 4.0h project task + 2.0h recurring template = 6.0h other teams
    const mockTasks = [
      {
        id: 'task-alpha-john-project',
        title: 'Alpha Project Task',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-john',
        estimatedHours: 5.0,
        status: 'IN_PROGRESS',
        dueDate: mondayDate.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-john', name: 'John MultiTeam', email: 'john@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
      {
        id: 'template-alpha-john-recurring',
        title: 'Alpha Weekly Audit',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-john',
        estimatedHours: 3.0,
        status: 'NOT_STARTED',
        dueDate: lastWeekMonday.toISOString(),
        isRecurring: true,
        recurrencePattern: 'WEEKLY',
        recurringTemplateId: null,
        assignedTo: { id: 'user-john', name: 'John MultiTeam', email: 'john@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
      {
        id: 'task-beta-john-project',
        title: 'Beta Freight Audit',
        teamId: 'team-beta',
        companyId: 'company-1',
        assignedToId: 'user-john',
        estimatedHours: 4.0,
        status: 'IN_PROGRESS',
        dueDate: mondayDate.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-john', name: 'John MultiTeam', email: 'john@example.com' },
        team: { id: 'team-beta', name: 'Team Beta' },
      },
      {
        id: 'template-beta-john-recurring',
        title: 'Beta Weekly Sync',
        teamId: 'team-beta',
        companyId: 'company-1',
        assignedToId: 'user-john',
        estimatedHours: 2.0,
        status: 'NOT_STARTED',
        dueDate: lastWeekMonday.toISOString(),
        isRecurring: true,
        recurrencePattern: 'WEEKLY',
        recurringTemplateId: null,
        assignedTo: { id: 'user-john', name: 'John MultiTeam', email: 'john@example.com' },
        team: { id: 'team-beta', name: 'Team Beta' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-alpha');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-alpha' }) });
    expect(res.status).toBe(200);

    const json = await res.json();
    const johnWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-john');
    expect(johnWorkload).toBeDefined();

    expect(johnWorkload.projectTaskHours).toBe(9.0);
    expect(johnWorkload.recurringCommittedHours).toBe(5.0);
    expect(johnWorkload.allocatedHours).toBe(14.0);

    expect(johnWorkload.thisTeamHours).toBe(8.0);
    expect(johnWorkload.otherTeamHours).toBe(6.0);
    expect(johnWorkload.remainingHours).toBe(26.0);
  });

  it('heals mismatched template teamId for single-team members and prevents other-team hours leakage', async () => {
    (db.team.findUnique as any).mockResolvedValue(mockTeamAlpha);

    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const mondayDate = new Date(now);
    mondayDate.setDate(diff);
    mondayDate.setUTCHours(9, 0, 0, 0);
    const lastWeekMonday = new Date(mondayDate.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Sally is only in Team Alpha.
    // She has a 2.8h project task in Team Alpha, but her 7.1h recurring template has a mismatched teamId ('team-beta').
    const mockTasks = [
      {
        id: 'task-alpha-sally-project',
        title: 'Alpha Floor Inspection',
        teamId: 'team-alpha',
        companyId: 'company-1',
        assignedToId: 'user-single',
        estimatedHours: 2.8,
        status: 'IN_PROGRESS',
        dueDate: mondayDate.toISOString(),
        isRecurring: false,
        recurringTemplateId: null,
        assignedTo: { id: 'user-single', name: 'Single Team Sally', email: 'sally@example.com' },
        team: { id: 'team-alpha', name: 'Team Alpha' },
      },
      {
        id: 'template-mismatched-sally-recurring',
        title: 'Legacy Recurring Template with Mismatched Team',
        teamId: 'team-beta', // Mismatched team!
        companyId: 'company-1',
        assignedToId: 'user-single',
        estimatedHours: 7.1,
        status: 'NOT_STARTED',
        dueDate: lastWeekMonday.toISOString(),
        isRecurring: true,
        recurrencePattern: 'WEEKLY',
        recurringTemplateId: null,
        assignedTo: { id: 'user-single', name: 'Single Team Sally', email: 'sally@example.com' },
        team: { id: 'team-beta', name: 'Team Beta' },
      },
    ];

    (db.task.findMany as any).mockResolvedValue(mockTasks);

    const request = new Request('http://localhost:3000/api/workload/team/team-alpha');
    const res = await GET(request, { params: Promise.resolve({ id: 'team-alpha' }) });
    expect(res.status).toBe(200);

    const json = await res.json();
    const sallyWorkload = json.membersWorkload.find((m: any) => m.user.id === 'user-single');
    expect(sallyWorkload).toBeDefined();

    // Sally's 7.1h recurring workload should be attributed to Team Alpha, NOT other teams!
    expect(sallyWorkload.allocatedHours).toBe(9.9);
    expect(sallyWorkload.projectTaskHours).toBe(2.8);
    expect(sallyWorkload.recurringCommittedHours).toBe(7.1);
    expect(sallyWorkload.thisTeamHours).toBe(9.9);
    expect(sallyWorkload.otherTeamHours).toBe(0);
    expect(sallyWorkload.isMultiTeam).toBe(false);

    // Verify self-healing db.task.update was dispatched to correct the template teamId
    expect(db.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'template-mismatched-sally-recurring' },
        data: { teamId: 'team-alpha' },
      })
    );
  });
});
