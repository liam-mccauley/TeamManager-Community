import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DELETE as deleteSuperAdmin } from '@/app/api/super-admin/admins/[id]/route';
import { GET as getSuperAdminCompanies } from '@/app/api/super-admin/companies/route';
import { GET as getSuperAdminAdmins } from '@/app/api/super-admin/admins/route';
import { POST as createUser } from '@/app/api/users/route';
import { PATCH as updateUser } from '@/app/api/users/[id]/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import { cookies } from 'next/headers';
import { auth } from '@/lib/auth';

vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  db: {
    superAdmin: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    company: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    companyMember: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    teamMember: {
      findMany: vi.fn(),
    },
  },
}));

describe('Super Admin Deauthorization & Transactional Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.ADMIN_EMAIL;
  });

  describe('1. Transactional Deletion & Demotion', () => {
    it('deletes SuperAdmin record and demotes any matching db.user records holding SUPER_ADMIN', async () => {
      // Caller is root Super Admin
      (auth as any).mockResolvedValue({
        user: { email: 'root@platform.com', name: 'Root Admin' },
      });
      (db.superAdmin.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'sa-target') {
          return Promise.resolve({ id: 'sa-target', email: 'rogue@corp.com', name: 'Rogue Admin' });
        }
        if (where.email === 'root@platform.com') {
          return Promise.resolve({ id: 'sa-root', email: 'root@platform.com', name: 'Root Admin' });
        }
        return Promise.resolve(null);
      });
      (db.superAdmin.count as any).mockResolvedValue(2);
      (db.superAdmin.delete as any).mockResolvedValue({ id: 'sa-target' });
      (db.user.updateMany as any).mockResolvedValue({ count: 1 });

      const delReq = new Request('http://localhost/api/super-admin/admins/sa-target', { method: 'DELETE' });
      const delRes = await deleteSuperAdmin(delReq, { params: Promise.resolve({ id: 'sa-target' }) });

      expect(delRes.status).toBe(200);
      expect(db.superAdmin.delete).toHaveBeenCalledWith({ where: { id: 'sa-target' } });
      expect(db.user.updateMany).toHaveBeenCalledWith({
        where: {
          email: 'rogue@corp.com',
          role: 'SUPER_ADMIN',
        },
        data: {
          role: 'USER',
        },
      });
    });
  });

  describe('2. Immediate Transaction Rejection in getSessionUser()', () => {
    it('immediately denies Super Admin privileges even if legacy db.user has role SUPER_ADMIN', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'removed@corp.com', name: 'Removed Admin' },
      });

      // Target was deleted from SuperAdmin table
      (db.superAdmin.findUnique as any).mockResolvedValue(null);

      // But db.user still has a legacy record with role 'SUPER_ADMIN' in Company A
      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'user-removed-1',
          email: 'removed@corp.com',
          name: 'Removed Admin',
          role: 'SUPER_ADMIN',
          companyId: 'company-a',
          isAuthorised: true,
          company: { id: 'company-a', name: 'Company A' },
          memberships: [],
        },
      ]);

      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-a' }),
      });

      const sessionUser = await getSessionUser();

      // Crucial assertion: Role must NOT be SUPER_ADMIN!
      expect(sessionUser).not.toBeNull();
      expect(sessionUser?.role).toBe('USER');
      expect(sessionUser?.availableCompanies).toEqual([
        expect.objectContaining({ id: 'company-a', role: 'USER' }),
      ]);
    });

    it('returns null (lockout) if removed Super Admin has no company memberships', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'external-sa@platform.com', name: 'External SA' },
      });

      // Deleted from superAdmin table
      (db.superAdmin.findUnique as any).mockResolvedValue(null);

      // Has no db.user records anywhere
      (db.user.findMany as any).mockResolvedValue([]);

      const sessionUser = await getSessionUser();
      expect(sessionUser).toBeNull();
    });
  });

  describe('3. Virtual Company View & Cross-Tenant Cookie Tampering Block', () => {
    it('blocks removed Super Admin from using active_company_id cookie to access other companies', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'ex-admin@corp.com', name: 'Ex Admin' },
      });

      // Not in SuperAdmin table
      (db.superAdmin.findUnique as any).mockResolvedValue(null);

      // Only authorized in Company A
      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'user-ex-1',
          email: 'ex-admin@corp.com',
          name: 'Ex Admin',
          role: 'COMPANY_ADMIN',
          companyId: 'company-a',
          isAuthorised: true,
          company: { id: 'company-a', name: 'Company A' },
          memberships: [],
        },
      ]);

      // Cookie maliciously attempts to view Company B (Virtual Company View exploit)
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockImplementation((name: string) => {
          if (name === 'active_company_id') return { value: 'company-b-victim' };
          return undefined;
        }),
      });

      const sessionUser = await getSessionUser();

      expect(sessionUser).not.toBeNull();
      // Must NOT be placed in Company B!
      expect(sessionUser?.companyId).toBe('company-a');
      expect(sessionUser?.availableCompanies?.map((c) => c.id)).toEqual(['company-a']);
      // Must NOT be in platform virtual mode
      expect(sessionUser?.role).toBe('COMPANY_ADMIN');
    });

    it('returns 403 on /api/super-admin/companies for removed Super Admin', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'ex-admin@corp.com', name: 'Ex Admin' },
      });
      (db.superAdmin.findUnique as any).mockResolvedValue(null);
      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'user-ex-1',
          email: 'ex-admin@corp.com',
          name: 'Ex Admin',
          role: 'USER',
          companyId: 'company-a',
          isAuthorised: true,
          company: { id: 'company-a', name: 'Company A' },
          memberships: [],
        },
      ]);
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-a' }),
      });

      const res = await getSuperAdminCompanies(new Request('http://localhost/api/super-admin/companies'));
      expect(res.status).toBe(403);
    });

    it('returns 403 on /api/super-admin/admins for removed Super Admin', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'ex-admin@corp.com', name: 'Ex Admin' },
      });
      (db.superAdmin.findUnique as any).mockResolvedValue(null);
      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'user-ex-1',
          email: 'ex-admin@corp.com',
          name: 'Ex Admin',
          role: 'USER',
          companyId: 'company-a',
          isAuthorised: true,
          company: { id: 'company-a', name: 'Company A' },
          memberships: [],
        },
      ]);
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-a' }),
      });

      const res = await getSuperAdminAdmins(new Request('http://localhost/api/super-admin/admins'));
      expect(res.status).toBe(403);
    });
  });

  describe('4. Guarding Company User Creation and Update Endpoints', () => {
    it('rejects creating a company user with role SUPER_ADMIN via POST /api/users', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'super@platform.com', name: 'Super Admin' },
      });
      (db.superAdmin.findUnique as any).mockResolvedValue({
        id: 'sa-root',
        email: 'super@platform.com',
        name: 'Super Admin',
      });
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-a' }),
      });
      (db.company.findMany as any).mockResolvedValue([
        { id: 'company-a', name: 'Company A' },
      ]);

      const postReq = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'newuser@corp.com',
          name: 'New User',
          role: 'SUPER_ADMIN',
          companyId: 'company-a',
        }),
      });

      const res = await createUser(postReq);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Super Admins cannot be created inside tenant companies/i);
    });

    it('rejects updating a company user to role SUPER_ADMIN via PATCH /api/users/[id]', async () => {
      (auth as any).mockResolvedValue({
        user: { email: 'super@platform.com', name: 'Super Admin' },
      });
      (db.superAdmin.findUnique as any).mockResolvedValue({
        id: 'sa-root',
        email: 'super@platform.com',
        name: 'Super Admin',
      });
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-a' }),
      });
      (db.company.findMany as any).mockResolvedValue([
        { id: 'company-a', name: 'Company A' },
      ]);

      (db.user.findUnique as any).mockResolvedValue({
        id: 'user-1',
        email: 'target@corp.com',
        role: 'USER',
        companyId: 'company-a',
        memberships: [],
      });

      const patchReq = new Request('http://localhost/api/users/user-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'SUPER_ADMIN',
        }),
      });

      const res = await updateUser(patchReq, { params: Promise.resolve({ id: 'user-1' }) });
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Super Admins cannot be assigned inside tenant companies/i);
    });
  });
});
