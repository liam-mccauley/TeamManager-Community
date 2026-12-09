import { describe, it, expect, vi, beforeEach } from 'vitest';
import { canManageUser, hasAccessToTenant, applyTenantFilter } from '@/lib/auth-helpers';
import { authConfig } from '@/lib/auth.config';
import { db } from '@/lib/db';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

describe('TeamManager E2E Smoke & Integration Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Authentication & Middleware Protection', () => {
    const isProtected = (pathname: string, isLoggedIn: boolean) => {
      const auth = isLoggedIn ? { user: { id: 'u1', email: 'test@example.com' } } : null;
      const request = { nextUrl: { pathname } } as any;
      return authConfig.callbacks?.authorized?.({ auth, request } as any);
    };

    it('redirects unauthenticated users attempting to access protected dashboard routes', () => {
      expect(isProtected('/dashboard', false)).toBe(false);
      expect(isProtected('/tasks', false)).toBe(false);
      expect(isProtected('/tasks/123', false)).toBe(false);
      expect(isProtected('/calendar', false)).toBe(false);
      expect(isProtected('/team', false)).toBe(false);
      expect(isProtected('/admin', false)).toBe(false);
      expect(isProtected('/help', false)).toBe(false);
      expect(isProtected('/profile', false)).toBe(false);
    });

    it('allows unauthenticated users to access public routes like /login and /unauthorised', () => {
      expect(isProtected('/login', false)).toBe(true);
      expect(isProtected('/unauthorised', false)).toBe(true);
    });

    it('shows the landing page at / to signed-out visitors and redirects signed-in users to /dashboard', () => {
      const request = { nextUrl: new URL('http://localhost/') } as any;
      expect(authConfig.callbacks?.authorized?.({ auth: null, request } as any)).toBe(true);

      const signedIn = authConfig.callbacks?.authorized?.({
        auth: { user: { id: 'u1', email: 'test@example.com' } },
        request,
      } as any) as Response;
      expect(signedIn.status).toBe(302);
      expect(signedIn.headers.get('location')).toBe('http://localhost/dashboard');
    });

    it('permits authenticated users to access protected routes', () => {
      expect(isProtected('/dashboard', true)).toBe(true);
      expect(isProtected('/tasks', true)).toBe(true);
      expect(isProtected('/calendar', true)).toBe(true);
      expect(isProtected('/help', true)).toBe(true);
    });
  });

  describe('Multi-Tenant Data Isolation & RBAC Gatekeeping', () => {
    const globalSuperAdmin = { id: 'sa-1', role: 'SUPER_ADMIN', companyId: '' } as any;
    const companyAdminA = { id: 'ca-1', role: 'COMPANY_ADMIN', companyId: 'comp-A' } as any;
    const staffA = { id: 'st-1', role: 'STAFF', companyId: 'comp-A' } as any;
    const staffB = { id: 'st-2', role: 'STAFF', companyId: 'comp-B' } as any;

    it('correctly applies tenant filters to database queries', () => {
      // Global Super Admin without active companyId bypasses company filter
      const superAdminFilter = applyTenantFilter(globalSuperAdmin, { status: 'NOT_STARTED' });
      expect(superAdminFilter).toEqual({ status: 'NOT_STARTED' });

      // Company Admin and Staff get scoped to their companyId
      const tenantFilterA = applyTenantFilter(companyAdminA, { status: 'NOT_STARTED' });
      expect(tenantFilterA).toEqual({ status: 'NOT_STARTED', companyId: 'comp-A' });

      const tenantFilterB = applyTenantFilter(staffB);
      expect(tenantFilterB).toEqual({ companyId: 'comp-B' });
    });

    it('enforces tenant boundary access checks', () => {
      const entityInCompA = { companyId: 'comp-A' };
      const entityInCompB = { companyId: 'comp-B' };

      expect(hasAccessToTenant(globalSuperAdmin, entityInCompA)).toBe(true);
      expect(hasAccessToTenant(globalSuperAdmin, entityInCompB)).toBe(true);

      expect(hasAccessToTenant(companyAdminA, entityInCompA)).toBe(true);
      expect(hasAccessToTenant(companyAdminA, entityInCompB)).toBe(false);

      expect(hasAccessToTenant(staffA, entityInCompA)).toBe(true);
      expect(hasAccessToTenant(staffA, entityInCompB)).toBe(false);
    });
  });

  describe('Role Seniority & Management Permissions', () => {
    it('grants Super Admins and Company Admins management authority', async () => {
      const superAdmin = { id: 'sa-1', role: 'SUPER_ADMIN', companyId: '' } as any;
      const companyAdmin = { id: 'ca-1', role: 'COMPANY_ADMIN', companyId: 'comp-1' } as any;

      (db.user.findUnique as any).mockResolvedValue({
        id: 'target-1',
        companyId: 'comp-1',
        role: 'STAFF',
        memberships: [{ companyId: 'comp-1', role: 'STAFF' }],
        reportsToId: null,
      });

      expect(await canManageUser(superAdmin, 'target-1')).toBe(true);
      expect(await canManageUser(companyAdmin, 'target-1')).toBe(true);
    });

    it('prevents Staff members from managing others', async () => {
      const staffUser = { id: 'st-1', role: 'STAFF', companyId: 'comp-1' } as any;

      (db.user.findUnique as any).mockResolvedValue({
        id: 'target-2',
        companyId: 'comp-1',
        role: 'STAFF',
        memberships: [{ companyId: 'comp-1', role: 'STAFF' }],
        reportsToId: null,
      });

      expect(await canManageUser(staffUser, 'target-2')).toBe(false);
    });
  });
});
