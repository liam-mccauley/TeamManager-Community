import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getUserWorkload, getUserDailySchedule } from '@/lib/workload';
import { GET as getLeave, POST as updateLeave } from '@/app/api/users/[id]/leave/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    companyMember: {
      updateMany: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    getSessionUser: vi.fn(),
  };
});

describe('Phase 4 Security: Workload, Schedule & Leave Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const actorCompanyB = {
    id: 'admin-b-uuid',
    email: 'admin@companyb.com',
    role: 'COMPANY_ADMIN',
    companyId: 'company-b',
    siteId: 'site-b',
  };

  describe('1. Workload Query Isolation by Company ID', () => {
    it('scopes tasks query to the active company in getUserWorkload', async () => {
      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        hoursPerWeek: 40,
        companyId: 'company-b',
      });

      (db.task.findMany as any).mockResolvedValue([]);

      await getUserWorkload('user-b-uuid', new Date('2026-10-19T00:00:00Z'), 'company-b');

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-b',
          }),
        })
      );
    });

    it('scopes tasks query to the active company in getUserDailySchedule', async () => {
      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        shiftStart: '09:00',
        shiftEnd: '17:00',
        lunchMinutes: 60,
        workingDays: '["Monday"]',
        companyId: 'company-b',
      });

      (db.task.findMany as any).mockResolvedValue([]);

      await getUserDailySchedule('user-b-uuid', new Date('2026-10-19T00:00:00Z'), 'company-b');

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-b',
          }),
        })
      );
    });
  });

  describe('2. Leave Management Overlapping Tasks Scoping', () => {
    it('filters overlappingTasks by actor active company in GET /api/users/[id]/leave', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        companyId: 'company-b',
        role: 'STAFF',
        memberships: [],
      });

      (db.task.findMany as any).mockResolvedValueOnce([]);

      const request = new Request('http://localhost/api/users/user-b-uuid/leave?startDate=2026-10-20&endDate=2026-10-22');
      const response = await getLeave(request, { params: Promise.resolve({ id: 'user-b-uuid' }) });

      expect(response.status).toBe(200);
      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            assignedToId: 'user-b-uuid',
            companyId: 'company-b',
          }),
        })
      );
    });

    it('only updates leave fields on the target user in actor company in POST /api/users/[id]/leave', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        companyId: 'company-b',
        role: 'STAFF',
        memberships: [],
      });

      (db.user.update as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        companyId: 'company-b',
      });

      const request = new Request('http://localhost/api/users/user-b-uuid/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leaveStart: '2026-10-20',
          leaveEnd: '2026-10-22',
          leaveReason: 'Doctor appointment',
        }),
      });

      const response = await updateLeave(request, { params: Promise.resolve({ id: 'user-b-uuid' }) });
      expect(response.status).toBe(200);

      // Verify db.user.update is called for target user
      expect(db.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-b-uuid' },
        })
      );
    });
  });
});
