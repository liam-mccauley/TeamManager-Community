import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authConfig } from '@/lib/auth';
import { getSessionUser } from '@/lib/auth-helpers';
import { db } from '@/lib/db';
import { cookies } from 'next/headers';
import AdminLayout from '@/app/(dashboard)/admin/layout';
import { redirect } from 'next/navigation';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    company: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    companyMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}));

vi.mock('@/lib/auth', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    auth: vi.fn(),
  };
});

describe('Phase 2 Security: Multi-Tenant Authentication & Session Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Sign-In Callback Isolation (authConfig.callbacks.signIn)', () => {
    it('allows sign-in if at least one company account for the email is authorised, even if another is de-authorised', async () => {
      // User is authorised in Company A, de-authorised in Company B
      (db.user.findFirst as any).mockResolvedValueOnce({
        id: 'user-a-1',
        email: 'alice@example.com',
        companyId: 'company-a',
        isAuthorised: true,
      });

      const canSignIn = await authConfig.callbacks.signIn({
        user: { email: 'alice@example.com' },
      });

      expect(canSignIn).toBe(true);
      expect(db.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email: 'alice@example.com',
            isAuthorised: true,
          }),
        })
      );
    });

    it('denies sign-in if all company accounts for the email are de-authorised', async () => {
      (db.user.findFirst as any).mockResolvedValueOnce(null);

      const canSignIn = await authConfig.callbacks.signIn({
        user: { email: 'inactive@example.com' },
      });

      expect(canSignIn).toBe(false);
    });
  });

  describe('2. Active Tenant Resolution in getSessionUser()', () => {
    const userCompanyA = {
      id: 'uuid-user-a',
      email: 'alice@example.com',
      name: 'Alice in Comp A',
      role: 'COMPANY_ADMIN',
      companyId: 'company-a',
      siteId: 'site-a1',
      isAuthorised: true,
      canMarkConfidential: true,
      canReallocateTasks: true,
      company: {
        id: 'company-a',
        name: 'Company A Corp',
        logoData: null,
      },
    };

    const userCompanyB = {
      id: 'uuid-user-b',
      email: 'alice@example.com',
      name: 'Alice in Comp B',
      role: 'STAFF',
      companyId: 'company-b',
      siteId: 'site-b1',
      isAuthorised: true,
      canMarkConfidential: false,
      canReallocateTasks: false,
      company: {
        id: 'company-b',
        name: 'Company B Ltd',
        logoData: null,
      },
    };

    it('resolves actor to Company A user entity when active_company_id is company-a', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'alice@example.com' },
      });

      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-a' }),
      });

      (db.user.findMany as any).mockResolvedValue([userCompanyA, userCompanyB]);

      const actor = await getSessionUser();

      expect(actor).not.toBeNull();
      expect(actor?.id).toBe('uuid-user-a');
      expect(actor?.companyId).toBe('company-a');
      expect(actor?.siteId).toBe('site-a1');
      expect(actor?.role).toBe('COMPANY_ADMIN');
      expect(actor?.availableCompanies).toHaveLength(2);
    });

    it('resolves actor to Company B user entity when active_company_id is company-b', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'alice@example.com' },
      });

      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-b' }),
      });

      (db.user.findMany as any).mockResolvedValue([userCompanyA, userCompanyB]);

      const actor = await getSessionUser();

      expect(actor).not.toBeNull();
      expect(actor?.id).toBe('uuid-user-b');
      expect(actor?.companyId).toBe('company-b');
      expect(actor?.siteId).toBe('site-b1');
      expect(actor?.role).toBe('USER');
    });

    it('excludes de-authorised company accounts from availableCompanies and ignores cookie tampering', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'alice@example.com' },
      });

      // Company B has isAuthorised = false
      const revokedUserB = { ...userCompanyB, isAuthorised: false };

      // User attempts to force active_company_id = 'company-b'
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-b' }),
      });

      (db.user.findMany as any).mockResolvedValue([userCompanyA, revokedUserB]);

      const actor = await getSessionUser();

      expect(actor).not.toBeNull();
      // Should fall back to company-a
      expect(actor?.id).toBe('uuid-user-a');
      expect(actor?.companyId).toBe('company-a');
      expect(actor?.availableCompanies).toEqual([
        expect.objectContaining({ id: 'company-a' }),
      ]);
      expect(actor?.availableCompanies?.some((c) => c.id === 'company-b')).toBe(false);
    });
  });

  describe('3. Admin Layout Protection with Active Tenant Role', () => {
    it('redirects to /dashboard if user is STAFF in the currently active company, even if they are COMPANY_ADMIN in another company', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'alice@example.com', role: 'COMPANY_ADMIN' }, // Static token role from Company A
      });

      // Active company in cookie is company-b where she is STAFF
      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'company-b' }),
      });

      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'uuid-user-b',
          email: 'alice@example.com',
          role: 'STAFF',
          companyId: 'company-b',
          siteId: 'site-b1',
          isAuthorised: true,
          company: { id: 'company-b', name: 'Company B' },
        },
      ]);

      await AdminLayout({ children: 'Admin Page Content' as any });

      expect(redirect).toHaveBeenCalledWith('/dashboard');
    });
  });
});
