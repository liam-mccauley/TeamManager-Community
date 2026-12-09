import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GET as getArchiveTasksGET, POST as archiveTasksPOST } from '@/app/api/super-admin/archive-tasks/route';
import { GET as getCompaniesGET } from '@/app/api/super-admin/companies/route';
import SuperAdminPage from '@/app/(dashboard)/super-admin/page';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import { api } from '@/lib/api';

vi.mock('next/navigation', () => ({
  usePathname: () => '/super-admin',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    getSessionUser: vi.fn(),
  };
});

vi.mock('@/lib/db', () => ({
  db: {
    company: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      count: vi.fn(),
      deleteMany: vi.fn(),
    },
    taskAttachment: {
      count: vi.fn(),
    },
    hRContract: {
      count: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Usage Stats & Completed Task Purge Engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Archive Tasks API (GET & POST /api/super-admin/archive-tasks)', () => {
    it('GET dry-runs count of completed tasks older than X days', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'sa-1',
        role: 'SUPER_ADMIN',
      });

      (db.task.count as any).mockResolvedValue(42);

      const req = new Request('http://localhost:3000/api/super-admin/archive-tasks?olderThanDays=60&companyId=comp-1');
      const res = await getArchiveTasksGET(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.count).toBe(42);
      expect(json.olderThanDays).toBe(60);
      expect(json.cutoffDate).toBeDefined();

      expect(db.task.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'COMPLETE',
            companyId: 'comp-1',
          }),
        })
      );
    });

    it('POST permanently purges completed tasks older than X days', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'sa-1',
        role: 'SUPER_ADMIN',
      });

      (db.task.deleteMany as any).mockResolvedValue({ count: 18 });

      const req = new Request('http://localhost:3000/api/super-admin/archive-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ olderThanDays: 90, companyId: 'comp-1' }),
      });

      const res = await archiveTasksPOST(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.success).toBe(true);
      expect(json.deletedCount).toBe(18);

      expect(db.task.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'COMPLETE',
            companyId: 'comp-1',
          }),
        })
      );
    });

    it('rejects non-SUPER_ADMIN callers with 403', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'user-1',
        role: 'COMPANY_ADMIN',
      });

      const req = new Request('http://localhost:3000/api/super-admin/archive-tasks');
      const res = await getArchiveTasksGET(req);
      expect(res.status).toBe(403);
    });
  });

  describe('2. Enhanced GET /api/super-admin/companies Usage Stats', () => {
    it('returns rich usageStats including active vs completed tasks and authorised users', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'sa-1',
        role: 'SUPER_ADMIN',
      });

      (db.company.findMany as any).mockResolvedValue([
        {
          id: 'comp-1',
          name: 'Apex Corp',
          skillsEnabled: true,
          users: [{ id: 'admin-1', name: 'Alice Admin', role: 'COMPANY_ADMIN' }],
          sites: [{ id: 'site-1', name: 'Main HQ' }],
          _count: { users: 10, teams: 3, tasks: 50 },
          tasks: [
            { id: 't1', status: 'IN_PROGRESS', updatedAt: new Date('2026-10-21') },
            { id: 't2', status: 'COMPLETE', updatedAt: new Date('2026-10-20') },
          ],
        },
      ]);

      (db.user.count as any).mockResolvedValue(8); // 8 authorised users
      (db.task.count as any)
        .mockResolvedValueOnce(35) // active tasks
        .mockResolvedValueOnce(15); // completed tasks

      const req = new Request('http://localhost:3000/api/super-admin/companies');
      const res = await getCompaniesGET(req);
      expect(res.status).toBe(200);
      const companies = await res.json();
      expect(companies.length).toBe(1);
      const comp = companies[0];

      expect(comp.usageStats).toBeDefined();
      expect(comp.usageStats.totalUsersCount).toBe(10);
      expect(comp.usageStats.activeTasksCount).toBeDefined();
      expect(comp.usageStats.completedTasksCount).toBeDefined();
      expect(comp.usageStats.dailyActiveUsersCount).toBeDefined();
      expect(comp.usageStats.weeklyActiveUsersCount).toBeDefined();
      expect(comp.usageStats.monthlyActiveUsersCount).toBeDefined();
    });
  });

  describe('3. Super Admin Page UI: Enter Company & Archive Button', () => {
    it('renders Enter Company View button and Task Purge button on /super-admin', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/super-admin/companies')) {
          return Promise.resolve([
            {
              id: 'comp-1',
              name: 'Alpha Global',
              skillsEnabled: true,
              users: [{ id: 'a1', name: 'Alpha Admin', role: 'COMPANY_ADMIN' }],
              _count: { users: 5, teams: 2, tasks: 20 },
              usageStats: {
                totalUsersCount: 5,
                authorisedUsersCount: 4,
                dailyActiveUsersCount: 2,
                weeklyActiveUsersCount: 4,
                monthlyActiveUsersCount: 5,
                activeTasksCount: 12,
                completedTasksCount: 8,
                attachmentsCount: 3,
                lastActivityAt: '2026-10-22T12:00:00Z',
              },
            },
          ]);
        }
        if (url.includes('/api/super-admin/admins')) return Promise.resolve([]);
        if (url.includes('/api/users/me')) return Promise.resolve({ id: 'sa-1', role: 'SUPER_ADMIN' });
        if (url.includes('/api/super-admin/whats-new')) return Promise.resolve({ isEnabled: false, version: '1.0.0', date: '', items: [] });
        return Promise.resolve([]);
      });

      render(<SuperAdminPage />);

      await waitFor(() => {
        expect(screen.getByText('Alpha Global')).toBeDefined();
      });

      // Enter Company View button should be rendered for Alpha Global
      const enterBtn = screen.getByTestId('enter-company-btn-comp-1');
      expect(enterBtn).toBeDefined();

      // Archive / Purge Completed Tasks button should be rendered in header controls
      const openArchiveBtn = screen.getByTestId('open-archive-tasks-modal-btn');
      expect(openArchiveBtn).toBeDefined();

      // Login activity badges (24h, 7d, 30d) should be rendered
      expect(screen.getAllByText('Past 24h').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Past 7d').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Past 30d').length).toBeGreaterThan(0);
    });
  });
});
