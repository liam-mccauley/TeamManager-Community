import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PATCH as patchCompany } from '@/app/api/company/route';
import { PATCH as patchSuperAdminCompany } from '@/app/api/super-admin/companies/[id]/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    company: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    user: {
      updateMany: vi.fn(),
    },
    companyMember: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn((promises) => Promise.all(promises)),
  },
}));

vi.mock('@/lib/auth-helpers', () => ({
  getSessionUser: vi.fn(),
}));

describe('Skills Module Permission Boundaries: Super Admin Only', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('PATCH /api/company (Company Tenant Admin)', () => {
    it('rejects skillsEnabled modifications with 403 Forbidden even for COMPANY_ADMIN', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'admin-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });

      const res = await patchCompany(new Request('http://localhost/api/company', {
        method: 'PATCH',
        body: JSON.stringify({ skillsEnabled: false }),
      }));

      expect(res.status).toBe(403);
      const text = await res.text();
      expect(text).toMatch(/Super Admin/i);
      expect(db.company.update).not.toHaveBeenCalled();
    });

    it('allows COMPANY_ADMIN to update company name and lunch policy', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'admin-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (db.company.update as any).mockResolvedValue({ id: 'comp-1', name: 'Acme New' });

      const res = await patchCompany(new Request('http://localhost/api/company', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'Acme New' }),
      }));

      expect(res.status).toBe(200);
      expect(db.company.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'comp-1' },
          data: expect.objectContaining({ name: 'Acme New' }),
        })
      );
    });
  });

  describe('PATCH /api/super-admin/companies/[id] (Super Admin Control Plane)', () => {
    it('returns 403 Forbidden for non-super-admin users', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'admin-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });

      const res = await patchSuperAdminCompany(
        new Request('http://localhost/api/super-admin/companies/comp-1', {
          method: 'PATCH',
          body: JSON.stringify({ skillsEnabled: false }),
        }),
        { params: Promise.resolve({ id: 'comp-1' }) }
      );

      expect(res.status).toBe(403);
    });

    it('allows SUPER_ADMIN to toggle skillsEnabled for any company tenant', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'sa-1',
        role: 'SUPER_ADMIN',
      });
      (db.company.update as any).mockResolvedValue({
        id: 'comp-1',
        name: 'Acme',
        skillsEnabled: false,
      });

      const res = await patchSuperAdminCompany(
        new Request('http://localhost/api/super-admin/companies/comp-1', {
          method: 'PATCH',
          body: JSON.stringify({ skillsEnabled: false }),
        }),
        { params: Promise.resolve({ id: 'comp-1' }) }
      );

      expect(res.status).toBe(200);
      expect(db.company.update).toHaveBeenCalledWith({
        where: { id: 'comp-1' },
        data: { skillsEnabled: false },
      });
    });
  });
});
