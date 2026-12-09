import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as previewRebalance } from '@/app/api/workload/rebalance/preview/route';
import { POST as applyRebalance } from '@/app/api/workload/rebalance/apply/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';
import * as audit from '@/lib/audit';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
    },
    company: {
      findUnique: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/audit', () => ({
  logAudit: vi.fn().mockResolvedValue(true),
}));

describe('Smart Workload Rebalancer: API Endpoints (preview & apply)', () => {
  const mockCompanyId = 'company-1';

  const mockManager = {
    id: 'user-manager-1',
    name: 'Morgan Manager',
    companyId: mockCompanyId,
    role: 'MANAGER',
  };

  const mockStaff = {
    id: 'user-staff-1',
    name: 'Sam Staff',
    companyId: mockCompanyId,
    role: 'STAFF',
    canReallocateTasks: false,
  };

  const mockTeam = {
    id: 'team-1',
    name: 'Logistics Alpha',
    companyId: mockCompanyId,
    managerId: 'user-manager-1',
    members: [
      {
        userId: 'user-overloaded-alice',
        user: {
          id: 'user-overloaded-alice',
          name: 'Alice',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          workingDays: '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
          skills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Logistics' } }],
        },
      },
      {
        userId: 'user-available-bob',
        user: {
          id: 'user-available-bob',
          name: 'Bob',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          workingDays: '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
          skills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Logistics' } }],
        },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. RBAC & Tenant Security', () => {
    it('denies regular STAFF without permissions with 403 Forbidden', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockStaff as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);

      const req = new Request('http://localhost:3000/api/workload/rebalance/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: 'team-1', date: '2026-10-26' }),
      });

      const res = await previewRebalance(req);
      expect(res.status).toBe(403);
    });

    it('denies cross-tenant access with 403 Forbidden', async () => {
      const crossTenantManager = {
        ...mockManager,
        companyId: 'company-other',
      };
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(crossTenantManager as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(false);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);

      const req = new Request('http://localhost:3000/api/workload/rebalance/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: 'team-1', date: '2026-10-26' }),
      });

      const res = await previewRebalance(req);
      expect(res.status).toBe(403);
    });
  });

  describe('2. POST /api/workload/rebalance/preview', () => {
    it('calculates rebalance plan for overloaded members on target date', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockManager as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);
      (db.company.findUnique as any).mockResolvedValue({ skillsEnabled: true });

      // Alice has 9h of work on target date (available: 8h, util: 113% > 95%)
      // Bob has 2h of work on target date (available: 8h, util: 25%)
      const mockTasks = [
        {
          id: 'task-1',
          title: 'Heavy Logistics Audit',
          priority: 'LOW',
          status: 'NOT_STARTED',
          estimatedHours: 2.0,
          assignedToId: 'user-overloaded-alice',
          companyId: mockCompanyId,
          teamId: 'team-1',
          isConfidential: false,
          requiredSkills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Logistics' } }],
          blockedBy: [],
          collaborators: [],
        },
        {
          id: 'task-2',
          title: 'Urgent Dispatch',
          priority: 'URGENT',
          status: 'NOT_STARTED',
          estimatedHours: 7.0,
          assignedToId: 'user-overloaded-alice',
          companyId: mockCompanyId,
          teamId: 'team-1',
          isConfidential: false,
          requiredSkills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Logistics' } }],
          blockedBy: [],
          collaborators: [],
        },
        {
          id: 'task-3',
          title: 'Bob Light Task',
          priority: 'MEDIUM',
          status: 'NOT_STARTED',
          estimatedHours: 2.0,
          assignedToId: 'user-available-bob',
          companyId: mockCompanyId,
          teamId: 'team-1',
          isConfidential: false,
          requiredSkills: [],
          blockedBy: [],
          collaborators: [],
        },
      ];

      (db.task.findMany as any).mockResolvedValue(mockTasks);

      const req = new Request('http://localhost:3000/api/workload/rebalance/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId: 'team-1', date: '2026-10-26' }),
      });

      const res = await previewRebalance(req);
      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.moves).toBeDefined();
      expect(body.moves.length).toBeGreaterThan(0);
      expect(body.moves[0].taskId).toBe('task-1');
      expect(body.moves[0].fromUserId).toBe('user-overloaded-alice');
      expect(body.moves[0].toUserId).toBe('user-available-bob');
      expect(body.memberCapacities).toBeDefined();

      // Enriched interactive tasks and available teams
      expect(body.tasks).toBeDefined();
      expect(body.tasks.length).toBeGreaterThan(0);
      expect(body.tasks[0].id).toBe('task-1');
      expect(body.tasks[0].candidateSuggestions).toBeDefined();
      expect(body.availableTeams).toBeDefined();
    });
  });

  describe('3. POST /api/workload/rebalance/apply', () => {
    it('executes task transfers in transaction, logs audit entries, and sends notifications', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockManager as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);

      (db.$transaction as any).mockImplementation(async (callback: any) => {
        return callback(db);
      });

      (db.task.findMany as any).mockResolvedValue([
        {
          id: 'task-1',
          title: 'Heavy Logistics Audit',
          assignedToId: 'user-overloaded-alice',
          companyId: mockCompanyId,
          status: 'NOT_STARTED',
        },
      ]);

      (db.task.update as any).mockResolvedValue({ id: 'task-1', assignedToId: 'user-available-bob' });
      (db.notification.create as any).mockResolvedValue({});

      const req = new Request('http://localhost:3000/api/workload/rebalance/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: 'team-1',
          moves: [{ taskId: 'task-1', toUserId: 'user-available-bob' }],
        }),
      });

      const res = await applyRebalance(req);
      expect(res.status).toBe(200);

      // Verify db.task.update was called
      expect(db.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-1' },
          data: { assignedToId: 'user-available-bob' },
        })
      );

      // Verify notifications dispatched for both previous and new assignees
      expect(db.notification.create).toHaveBeenCalledTimes(2);

      // Verify audit log recorded
      expect(audit.logAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'AUTO_REBALANCED',
          userId: 'user-manager-1',
        })
      );
    });

    it('allows managers to reallocate tasks across different teams and unallocate into team pool', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockManager as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);

      (db.$transaction as any).mockImplementation(async (callback: any) => {
        return callback(db);
      });

      (db.task.findMany as any).mockResolvedValue([
        {
          id: 'task-2',
          title: 'Cross-Team Machinery Repair',
          assignedToId: 'user-overloaded-alice',
          companyId: mockCompanyId,
          teamId: 'team-1',
          status: 'NOT_STARTED',
        },
      ]);

      (db.task.update as any).mockResolvedValue({});
      (db.notification.create as any).mockResolvedValue({});

      // Manager reallocates task to team-2 and leaves it unallocated for team-2 leader
      const req = new Request('http://localhost:3000/api/workload/rebalance/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: 'team-1',
          moves: [{ taskId: 'task-2', toUserId: null, toTeamId: 'team-2' }],
        }),
      });

      const res = await applyRebalance(req);
      expect(res.status).toBe(200);

      expect(db.task.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'task-2' },
          data: { assignedToId: null, teamId: 'team-2' },
        })
      );
    });

    it('forbids Team Leaders from reallocating tasks to teams they do not lead', async () => {
      const mockTeamLeader = {
        id: 'user-leader-1',
        name: 'Leo Leader',
        companyId: mockCompanyId,
        role: 'USER',
        isTeamLeader: true,
        ledTeamIds: ['team-1'], // only leads team-1
      };

      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockTeamLeader as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue({
        ...mockTeam,
        leaderIds: ['user-leader-1'],
      });

      (db.$transaction as any).mockImplementation(async (callback: any) => {
        return callback(db);
      });

      (db.task.findMany as any).mockResolvedValue([
        {
          id: 'task-3',
          title: 'Restricted Task',
          assignedToId: 'user-overloaded-alice',
          companyId: mockCompanyId,
          teamId: 'team-1',
          status: 'NOT_STARTED',
        },
      ]);

      // Team Leader attempts to reallocate task to unauthorised team-other
      const req = new Request('http://localhost:3000/api/workload/rebalance/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: 'team-1',
          moves: [{ taskId: 'task-3', toUserId: null, toTeamId: 'team-other' }],
        }),
      });

      const res = await applyRebalance(req);
      expect(res.status).toBe(403);
    });
  });
});
