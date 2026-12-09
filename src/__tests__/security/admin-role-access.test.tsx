import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import AdminLayout from '@/app/(dashboard)/admin/layout';
import AppShell from '@/components/layout/AppShell';

vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn() }),
}));

describe('Admin Route & Sidebar Role-Based Access Control', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Sidebar Navigation (AppShell)', () => {
    it('does NOT render Admin Tools or Operations Admin link for MANAGER role', () => {
      const managerUser = {
        id: 'mgr-1',
        name: 'Manager User',
        email: 'manager@example.com',
        role: 'MANAGER',
      };

      render(<AppShell user={managerUser}>Content</AppShell>);

      expect(screen.queryByText('Admin Tools')).not.toBeInTheDocument();
      expect(screen.queryByText('Operations Admin')).not.toBeInTheDocument();
    });

    it('does NOT render Admin Tools for STAFF role', () => {
      const staffUser = {
        id: 'staff-1',
        name: 'Staff User',
        email: 'staff@example.com',
        role: 'STAFF',
      };

      render(<AppShell user={staffUser}>Content</AppShell>);
      expect(screen.queryByText('Admin Tools')).not.toBeInTheDocument();
    });

    it('renders Admin Tools for COMPANY_ADMIN and SUPER_ADMIN roles', () => {
      const companyAdminUser = {
        id: 'admin-1',
        name: 'Company Admin',
        email: 'companyadmin@example.com',
        role: 'COMPANY_ADMIN',
      };
      const superAdminUser = {
        id: 'super-1',
        name: 'Super Admin',
        email: 'super@example.com',
        role: 'SUPER_ADMIN',
      };

      const { rerender } = render(<AppShell user={companyAdminUser}>Content</AppShell>);
      expect(screen.getByText('Admin Tools')).toBeInTheDocument();

      rerender(<AppShell user={superAdminUser}>Content</AppShell>);
      expect(screen.getByText('Admin Tools')).toBeInTheDocument();
    });
  });

  describe('AdminLayout Server Route Guard', () => {
    it('redirects MANAGER role to /dashboard', async () => {
      (auth as any).mockResolvedValue({
        user: { id: 'mgr-1', role: 'MANAGER' },
      });

      await AdminLayout({ children: <div>Admin Content</div> });

      expect(redirect).toHaveBeenCalledWith('/dashboard');
    });

    it('redirects STAFF role to /dashboard', async () => {
      (auth as any).mockResolvedValue({
        user: { id: 'staff-1', role: 'STAFF' },
      });

      await AdminLayout({ children: <div>Admin Content</div> });

      expect(redirect).toHaveBeenCalledWith('/dashboard');
    });

    it('allows COMPANY_ADMIN and SUPER_ADMIN access without redirect', async () => {
      (auth as any).mockResolvedValue({
        user: { id: 'admin-1', role: 'COMPANY_ADMIN' },
      });

      const result = await AdminLayout({ children: <div data-testid="admin-child">Admin Content</div> });

      expect(redirect).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });
  });
});
