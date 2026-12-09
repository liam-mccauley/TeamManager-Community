import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '@/app/api/users/route';
import { DELETE } from '@/app/api/users/[id]/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    getSessionUser: vi.fn(),
    hasAccessToTenant: vi.fn().mockReturnValue(true),
    canManageUser: vi.fn().mockResolvedValue(true),
  };
});

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    company: {
      findFirst: vi.fn(),
    },
    companyMember: {
      deleteMany: vi.fn(),
      count: vi.fn(),
    },
    teamMember: {
      deleteMany: vi.fn(),
    },
    team: {
      updateMany: vi.fn(),
    },
    task: {
      deleteMany: vi.fn(),
      updateMany: vi.fn(),
    },
    notification: {
      deleteMany: vi.fn(),
    },
    auditLog: {
      deleteMany: vi.fn(),
    },
    taskComment: {
      deleteMany: vi.fn(),
    },
    taskAttachment: {
      deleteMany: vi.fn(),
    },
  },
}));

describe('Super Admin Isolation & Self-Removal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ADMIN_EMAIL = 'admin@platform.com';
  });

  describe('GET /api/users (Visibility Isolation)', () => {
    it('hides Super Admins and ADMIN_EMAIL from COMPANY_ADMIN callers', async () => {
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'ca-1',
        email: 'companyadmin@corp.com',
        name: 'Company Admin',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
        siteId: 'site-1',
      } as any);

      vi.mocked(db.user.findMany).mockResolvedValueOnce([] as any);

      const res = await GET(new Request('http://localhost:3000/api/users'));
      expect(res.status).toBe(200);

      const findManyCall = vi.mocked(db.user.findMany).mock.calls[0][0];
      expect(findManyCall?.where?.AND).toEqual(
        expect.arrayContaining([
          { role: { not: 'SUPER_ADMIN' } },
          { email: { not: 'admin@platform.com' } },
        ])
      );
    });

    it('allows SUPER_ADMIN callers to see all users without hiding super admins', async () => {
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'admin@platform.com',
        name: 'Platform Super Admin',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
        siteId: 'site-1',
      } as any);

      vi.mocked(db.user.findMany).mockResolvedValueOnce([] as any);

      const res = await GET(new Request('http://localhost:3000/api/users'));
      expect(res.status).toBe(200);

      const findManyCall = vi.mocked(db.user.findMany).mock.calls[0][0];
      expect(findManyCall?.where?.AND).toBeUndefined();
    });
  });

  describe('DELETE /api/users/[id] (Super Admin Self-Removal)', () => {
    it('prevents regular users / company admins from deleting themselves', async () => {
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'ca-1',
        email: 'companyadmin@corp.com',
        name: 'Company Admin',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
        siteId: 'site-1',
      } as any);

      const res = await DELETE(new Request('http://localhost:3000/api/users/ca-1'), {
        params: Promise.resolve({ id: 'ca-1' }),
      });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/cannot delete your own user account/i);
    });

    it('allows SUPER_ADMIN to remove self from active company without deleting user account', async () => {
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'admin@platform.com',
        name: 'Platform Super Admin',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
        siteId: 'site-1',
      } as any);

      vi.mocked(db.user.findUnique).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'admin@platform.com',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
      } as any);

      vi.mocked(db.company.findFirst).mockResolvedValueOnce({
        id: 'hq-company',
        sites: [{ id: 'hq-site' }],
      } as any);

      const res = await DELETE(new Request('http://localhost:3000/api/users/sa-1'), {
        params: Promise.resolve({ id: 'sa-1' }),
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);

      // Verify company membership was deleted
      expect(db.companyMember.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'sa-1', companyId: 'comp-1' },
      });

      // Verify team membership was deleted
      expect(db.teamMember.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'sa-1', team: { companyId: 'comp-1' } },
      });

      // Crucial: global user record MUST NOT be deleted
      expect(db.user.delete).not.toHaveBeenCalled();

      // Home company was reassigned to alternative company
      expect(db.user.update).toHaveBeenCalledWith({
        where: { id: 'sa-1' },
        data: {
          companyId: 'hq-company',
          siteId: 'hq-site',
        },
      });
    });
  });
});
