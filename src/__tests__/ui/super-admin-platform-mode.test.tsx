import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Sidebar from '@/components/layout/Sidebar';
import AppShell from '@/components/layout/AppShell';
import { POST as switchCompanyPOST } from '@/app/api/auth/switch-company/route';
import { getSessionUser } from '@/lib/auth-helpers';
import { db } from '@/lib/db';
import { cookies } from 'next/headers';

vi.mock('next/navigation', () => ({
  usePathname: vi.fn().mockReturnValue('/super-admin'),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  db: {
    superAdmin: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    company: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    $queryRawUnsafe: vi.fn(),
  },
}));

describe('Super Admin Platform Mode & Virtual Company Entry/Exit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (db.superAdmin.findUnique as any).mockResolvedValue({
      id: 'sa-1',
      email: 'super@example.com',
      name: 'Super Admin',
    });
  });

  describe('1. Exit / Enter Company API (POST /api/auth/switch-company)', () => {
    it('sets active_company_id to "__PLATFORM__" when exiting company view', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'super@example.com' },
      });

      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'sa-1',
          email: 'super@example.com',
          role: 'SUPER_ADMIN',
          isAuthorised: true,
          companyId: 'comp-1',
        },
      ]);

      (db.company.findMany as any).mockResolvedValue([
        { id: 'comp-1', name: 'Alpha Corp' },
      ]);

      const mockCookieSet = vi.fn();
      (cookies as any).mockResolvedValue({
        set: mockCookieSet,
        get: vi.fn().mockReturnValue({ value: 'comp-1' }),
      });

      // Call switch-company with action: 'exit' or companyId: null
      const req = new Request('http://localhost:3000/api/auth/switch-company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'exit' }),
      });

      const res = await switchCompanyPOST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.isEnteredCompany).toBe(false);

      expect(mockCookieSet).toHaveBeenCalledWith(
        'active_company_id',
        '__PLATFORM__',
        expect.objectContaining({ path: '/' })
      );
    });

    it('sets active_company_id to the target company when entering company view', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'super@example.com' },
      });

      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'sa-1',
          email: 'super@example.com',
          role: 'SUPER_ADMIN',
          isAuthorised: true,
          companyId: '',
        },
      ]);

      (db.company.findMany as any).mockResolvedValue([
        { id: 'comp-target', name: 'Target Logistics' },
      ]);
      (db.company.findUnique as any).mockResolvedValue({
        id: 'comp-target',
        name: 'Target Logistics',
      });

      const mockCookieSet = vi.fn();
      (cookies as any).mockResolvedValue({
        set: mockCookieSet,
        get: vi.fn().mockReturnValue({ value: '__PLATFORM__' }),
      });

      const req = new Request('http://localhost:3000/api/auth/switch-company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: 'comp-target' }),
      });

      const res = await switchCompanyPOST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.companyId).toBe('comp-target');

      expect(mockCookieSet).toHaveBeenCalledWith(
        'active_company_id',
        'comp-target',
        expect.objectContaining({ path: '/' })
      );
    });
  });

  describe('2. getSessionUser Resolution', () => {
    it('resolves isEnteredCompany: false and empty companyId when active_company_id is __PLATFORM__ or unset for SUPER_ADMIN', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'super@example.com' },
      });

      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'sa-1',
          email: 'super@example.com',
          role: 'SUPER_ADMIN',
          isAuthorised: true,
          companyId: '',
        },
      ]);

      (db.company.findMany as any).mockResolvedValue([
        { id: 'comp-1', name: 'Alpha Corp' },
        { id: 'comp-2', name: 'Beta Corp' },
      ]);

      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: '__PLATFORM__' }),
      });

      const user = await getSessionUser();
      expect(user).not.toBeNull();
      expect(user?.role).toBe('SUPER_ADMIN');
      expect(user?.isEnteredCompany).toBe(false);
      expect(user?.companyId).toBe('');
    });

    it('resolves isEnteredCompany: true and matching companyId when valid cookie is present for SUPER_ADMIN', async () => {
      const { auth } = await import('@/lib/auth');
      (auth as any).mockResolvedValue({
        user: { email: 'super@example.com' },
      });

      (db.user.findMany as any).mockResolvedValue([
        {
          id: 'sa-1',
          email: 'super@example.com',
          role: 'SUPER_ADMIN',
          isAuthorised: true,
          companyId: '',
        },
      ]);

      (db.company.findMany as any).mockResolvedValue([
        { id: 'comp-1', name: 'Alpha Corp' },
        { id: 'comp-2', name: 'Beta Corp' },
      ]);

      (cookies as any).mockResolvedValue({
        get: vi.fn().mockReturnValue({ value: 'comp-2' }),
      });

      const user = await getSessionUser();
      expect(user).not.toBeNull();
      expect(user?.role).toBe('SUPER_ADMIN');
      expect(user?.isEnteredCompany).toBe(true);
      expect(user?.companyId).toBe('comp-2');
      expect(user?.companyName).toBe('Beta Corp');
    });
  });

  describe('3. Sidebar Navigation in Platform Mode vs Entered Company', () => {
    it('in Platform Mode (isEnteredCompany: false): hides tenant operational links and omits redundant super admin menu button', () => {
      render(
        <Sidebar
          userRole="SUPER_ADMIN"
          isEnteredCompany={false}
          companyName="Platform Overview"
        />
      );

      // Super Admin navigation link should NOT be on the sidebar (separate entry mechanism)
      expect(screen.queryByRole('link', { name: /Super Admin/i })).toBeNull();

      // Operational links should NOT be visible
      expect(screen.queryByText('Dashboard')).toBeNull();
      expect(screen.queryByText("Today's Plan vs Actual")).toBeNull();
      expect(screen.queryByText('Tasks')).toBeNull();
      expect(screen.queryByText('Calendar')).toBeNull();
      expect(screen.queryByText('Team')).toBeNull();
      expect(screen.queryByText('Reports')).toBeNull();
      expect(screen.queryByText('Channels')).toBeNull();
    });

    it('when inside an Entered Company (isEnteredCompany: true): renders tenant operational links and Exit Company View button without super admin menu button', () => {
      render(
        <Sidebar
          userRole="SUPER_ADMIN"
          isEnteredCompany={true}
          companyId="comp-1"
          companyName="Alpha Corp"
        />
      );

      // Operational links should be visible
      expect(screen.getByText('Dashboard')).toBeDefined();
      expect(screen.getByText('Tasks')).toBeDefined();
      expect(screen.getByText('Calendar')).toBeDefined();
      expect(screen.getByText('Team')).toBeDefined();

      // Exit Company button should be rendered
      expect(screen.getByTestId('exit-company-view-btn')).toBeDefined();

      // Super Admin menu button should NOT be on the sidebar
      expect(screen.queryByText(/Super Admin \(All Companies\)/i)).toBeNull();
    });
  });
});
