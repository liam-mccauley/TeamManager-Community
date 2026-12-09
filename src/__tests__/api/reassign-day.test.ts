import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as previewReassignDay } from '@/app/api/workload/team/[id]/reassign-day/preview/route';
import { POST as applyReassignDay } from '@/app/api/workload/team/[id]/reassign-day/apply/route';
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
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
    taskCollaborator: {
      deleteMany: vi.fn(),
      create: vi.fn(),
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

describe('Reassign Day API Endpoints (preview & apply)', () => {
  const mockCompanyId = 'company-1';
  const targetDateKey = '2026-10-29'; // Thursday

  const mockTeamLeader = {
    id: 'user-leader-1',
    name: 'Liam Leader',
    companyId: mockCompanyId,
    role: 'USER',
    isTeamLeader: true,
    ledTeamIds: ['team-1'],
  };

  const mockStaff = {
    id: 'user-staff-1',
    name: 'Sam Staff',
    companyId: mockCompanyId,
    role: 'USER',
    isTeamLeader: false,
    ledTeamIds: [],
    canReallocateTasks: false,
  };

  const mockTeam = {
    id: 'team-1',
    name: 'Operations Alpha',
    companyId: mockCompanyId,
    managerId: 'user-leader-1',
    members: [
      {
        userId: 'user-bob',
        isLeader: false,
        user: {
          id: 'user-bob',
          name: 'Bob Builder',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          workingDays: '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
          skills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Forklift' } }],
        },
      },
      {
        userId: 'user-alice',
        isLeader: false,
        user: {
          id: 'user-alice',
          name: 'Alice Ace',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          workingDays: '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
          skills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Forklift' } }],
        },
      },
      {
        userId: 'user-charlie',
        isLeader: false,
        user: {
          id: 'user-charlie',
          name: 'Charlie Crew',
          hoursPerWeek: 40,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          // Double-stringified workingDays (regression check for admin/users payload)
          workingDays: JSON.stringify('["Monday","Tuesday","Wednesday","Thursday","Friday"]'),
          skills: [],
        },
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. POST /api/workload/team/[id]/reassign-day/preview', () => {
    it('returns 401 when unauthenticated and 403 for non-leader regular user or cross-tenant', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(null);
      const reqUnauth = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-bob', date: targetDateKey }),
      });
      const resUnauth = await previewReassignDay(reqUnauth, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resUnauth.status).toBe(401);

      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockStaff as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);
      const reqStaff = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-bob', date: targetDateKey }),
      });
      const resStaff = await previewReassignDay(reqStaff, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resStaff.status).toBe(403);

      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockTeamLeader as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(false);
      const reqCrossTenant = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-bob', date: targetDateKey }),
      });
      const resCrossTenant = await previewReassignDay(reqCrossTenant, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resCrossTenant.status).toBe(403);
    });

    it('returns 400 if userId is not in the team or date is invalid YYYY-MM-DD', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockTeamLeader as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);

      const reqBadUser = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-stranger', date: targetDateKey }),
      });
      const resBadUser = await previewReassignDay(reqBadUser, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resBadUser.status).toBe(400);

      const reqBadDate = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-bob', date: 'not-a-date' }),
      });
      const resBadDate = await previewReassignDay(reqBadDate, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resBadDate.status).toBe(400);
    });

    it('returns reassignable tasks, smart suggestions excluding userId, candidates excluding userId, and confidentialCount', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockTeamLeader as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);
      (db.company.findUnique as any).mockResolvedValue({ skillsEnabled: true, defaultLunchMinutes: 60 });

      const mockTasks = [
        {
          id: 'task-assigned-1',
          title: 'Forklift Bay Dispatch',
          priority: 'URGENT',
          status: 'IN_PROGRESS',
          dueDate: new Date(2026, 9, 29, 11, 0, 0),
          estimatedHours: 2,
          teamId: 'team-1',
          assignedToId: 'user-bob',
          isConfidential: false,
          isRollover: false,
          isRecurring: false,
          recurringTemplateId: null,
          collaborators: [],
          requiredSkills: [{ skillId: 'skill-1', skill: { id: 'skill-1', name: 'Forklift' } }],
        },
        {
          id: 'task-collab-1',
          title: 'Two-Person Inventory Count',
          priority: 'HIGH',
          status: 'NOT_STARTED',
          dueDate: new Date(2026, 9, 29, 14, 0, 0),
          estimatedHours: 1.5,
          teamId: 'team-1',
          assignedToId: 'user-alice',
          assignedTo: { id: 'user-alice', name: 'Alice Ace' },
          isConfidential: false,
          isRollover: false,
          isRecurring: false,
          recurringTemplateId: null,
          collaborators: [{ id: 'collab-1', userId: 'user-bob', status: 'NOT_STARTED' }],
          requiredSkills: [],
        },
        {
          id: 'task-conf-1',
          title: 'Confidential HR Review',
          priority: 'HIGH',
          status: 'NOT_STARTED',
          dueDate: new Date(2026, 9, 29, 15, 0, 0),
          estimatedHours: 1,
          teamId: 'team-1',
          assignedToId: 'user-bob',
          isConfidential: true,
          collaborators: [],
          requiredSkills: [],
        },
      ];

      (db.task.findMany as any).mockResolvedValue(mockTasks);

      const req = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-bob', date: targetDateKey }),
      });

      const res = await previewReassignDay(req, { params: Promise.resolve({ id: 'team-1' }) });
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.user).toEqual({ id: 'user-bob', name: 'Bob Builder' });
      expect(data.date).toBe(targetDateKey);
      expect(data.confidentialCount).toBe(1);
      expect(data.candidates.some((c: any) => c.userId === 'user-bob')).toBe(false);
      expect(data.tasks).toHaveLength(2);

      const assignedItem = data.tasks.find((t: any) => t.id === 'task-assigned-1');
      expect(assignedItem.role).toBe('ASSIGNEE');
      expect(assignedItem.suggestedToUserId).toBe('user-alice');

      const collabItem = data.tasks.find((t: any) => t.id === 'task-collab-1');
      expect(collabItem.role).toBe('COLLABORATOR');
      // Alice is already primary assignee on task-collab-1, so Charlie is suggested as replacement collaborator
      expect(collabItem.suggestedToUserId).toBe('user-charlie');
    });
  });

  describe('2. POST /api/workload/team/[id]/reassign-day/apply', () => {
    const eligibleAssignedTask = {
      id: 'task-assigned-1',
      title: 'Forklift Bay Dispatch',
      priority: 'URGENT',
      status: 'IN_PROGRESS',
      dueDate: new Date(2026, 9, 29, 11, 0, 0),
      estimatedHours: 2,
      teamId: 'team-1',
      companyId: mockCompanyId,
      assignedToId: 'user-bob',
      isConfidential: false,
      isRollover: false,
      isRecurring: false,
      recurringTemplateId: null,
      collaborators: [],
    };

    const eligibleCollabTask = {
      id: 'task-collab-1',
      title: 'Two-Person Inventory Count',
      priority: 'HIGH',
      status: 'NOT_STARTED',
      dueDate: new Date(2026, 9, 29, 14, 0, 0),
      estimatedHours: 1.5,
      teamId: 'team-1',
      companyId: mockCompanyId,
      assignedToId: 'user-alice',
      isConfidential: false,
      isRollover: false,
      isRecurring: false,
      recurringTemplateId: null,
      collaborators: [{ id: 'collab-1', userId: 'user-bob', status: 'NOT_STARTED' }],
    };

    it('rejects out-of-scope taskIds (e.g. confidential task, other day, or other user) and rejects toUserId === userId', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockTeamLeader as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);
      (db.task.findMany as any).mockResolvedValue([eligibleAssignedTask]);

      // Attempt to reassign a confidential or out-of-scope task id
      const reqOutOfScope = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'user-bob',
          date: targetDateKey,
          moves: [{ taskId: 'task-confidential-secret', role: 'ASSIGNEE', toUserId: 'user-alice' }],
        }),
      });
      const resOutOfScope = await applyReassignDay(reqOutOfScope, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resOutOfScope.status).toBe(400);

      // Attempt to reassign back to user-bob
      const reqSameUser = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'user-bob',
          date: targetDateKey,
          moves: [{ taskId: 'task-assigned-1', role: 'ASSIGNEE', toUserId: 'user-bob' }],
        }),
      });
      const resSameUser = await applyReassignDay(reqSameUser, { params: Promise.resolve({ id: 'team-1' }) });
      expect(resSameUser.status).toBe(400);
    });

    it('applies ASSIGNEE and COLLABORATOR moves in a transaction, notifies only new owners, logs GDPR-neutral DAY_REASSIGNED audit, and never updates db.user', async () => {
      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockTeamLeader as any);
      vi.spyOn(authHelpers, 'hasAccessToTenant').mockReturnValue(true);
      (db.team.findUnique as any).mockResolvedValue(mockTeam);
      (db.task.findMany as any).mockResolvedValue([eligibleAssignedTask, eligibleCollabTask]);

      const mockTx = {
        task: { update: vi.fn().mockResolvedValue({}) },
        taskCollaborator: {
          deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
          create: vi.fn().mockResolvedValue({}),
        },
        notification: { create: vi.fn().mockResolvedValue({}) },
      };
      (db.$transaction as any).mockImplementation(async (cb: any) => cb(mockTx));

      const req = new Request('http://localhost:3000/api/workload/team/team-1/reassign-day/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'user-bob',
          date: targetDateKey,
          moves: [
            { taskId: 'task-assigned-1', role: 'ASSIGNEE', toUserId: 'user-alice' },
            { taskId: 'task-collab-1', role: 'COLLABORATOR', toUserId: 'user-charlie' },
          ],
        }),
      });

      const res = await applyReassignDay(req, { params: Promise.resolve({ id: 'team-1' }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.appliedCount).toBe(2);

      // Verify ASSIGNEE task updated
      expect(mockTx.task.update).toHaveBeenCalledWith({
        where: { id: 'task-assigned-1' },
        data: { assignedToId: 'user-alice' },
      });

      // Verify COLLABORATOR row deleted for user-bob and created for user-charlie
      expect(mockTx.taskCollaborator.deleteMany).toHaveBeenCalledWith({
        where: { taskId: 'task-collab-1', userId: 'user-bob' },
      });
      expect(mockTx.taskCollaborator.create).toHaveBeenCalledWith({
        data: {
          taskId: 'task-collab-1',
          userId: 'user-charlie',
          status: 'NOT_STARTED',
        },
      });

      // Verify notifications: sent ONLY to new owners ('user-alice', 'user-charlie'), NEVER to 'user-bob'
      const notifiedUsers = mockTx.notification.create.mock.calls.map((c: any) => c[0].data.userId);
      expect(notifiedUsers).toEqual(['user-alice', 'user-charlie']);
      expect(notifiedUsers).not.toContain('user-bob');

      // Verify GDPR-neutral audit logs: action is DAY_REASSIGNED and no absence/sick/leave/reason words
      expect(audit.logAudit).toHaveBeenCalledTimes(2);
      for (const call of (audit.logAudit as any).mock.calls) {
        const arg = call[0];
        expect(arg.action).toBe('DAY_REASSIGNED');
        const detailsLower = String(arg.details).toLowerCase();
        expect(detailsLower).not.toMatch(/absent|sick|leave|reason/);
        const parsedDetails = JSON.parse(arg.details);
        expect(parsedDetails).toEqual({
          fromUserId: 'user-bob',
          toUserId: expect.any(String),
          role: expect.stringMatching(/^(ASSIGNEE|COLLABORATOR)$/),
          byName: 'Liam Leader',
        });
      }

      // Verify zero writes to db.user
      expect(db.user.update).not.toHaveBeenCalled();
    });
  });
});
