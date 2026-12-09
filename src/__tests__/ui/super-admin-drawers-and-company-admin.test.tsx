import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SuperAdminPage from '@/app/(dashboard)/super-admin/page';
import { POST as addCompanyUserPOST } from '@/app/api/super-admin/companies/[id]/users/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import { api } from '@/lib/api';

vi.mock('next/navigation', () => ({
  usePathname: () => '/super-admin',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/lib/auth-helpers', () => ({
  getSessionUser: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  db: {
    company: { findUnique: vi.fn() },
    user: { findFirst: vi.fn(), create: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Milestone 4: Super Admin Slide-Over Drawers & Company Admin Provisioning (#174)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/super-admin/companies') {
        return Promise.resolve([
          { id: 'c1', name: 'Acme Logistics', _count: { users: 2, teams: 1, tasks: 5 } },
          { id: 'c2', name: 'Beta Corp', _count: { users: 1, teams: 1, tasks: 2 } },
        ]);
      }
      if (url === '/api/super-admin/admins') {
        return Promise.resolve([{ id: 'sa1', name: 'Liam Admin', email: 'liam@test.com', role: 'SUPER_ADMIN' }]);
      }
      if (url === '/api/users/me') {
        return Promise.resolve({ id: 'sa1', name: 'Liam Admin', email: 'liam@test.com', role: 'SUPER_ADMIN' });
      }
      if (url === '/api/super-admin/companies/c1') {
        return Promise.resolve({
          id: 'c1',
          name: 'Acme Logistics',
          users: [
            { id: 'u1', name: 'Jane Admin', email: 'jane@acme.com', role: 'COMPANY_ADMIN', isAuthorised: true },
          ],
        });
      }
      return Promise.resolve({});
    });
  });

  it('POST /api/super-admin/companies/[id]/users rejects non-COMPANY_ADMIN roles and provisions COMPANY_ADMIN only', async () => {
    (getSessionUser as any).mockResolvedValue({ id: 'sa1', role: 'SUPER_ADMIN' });
    (db.company.findUnique as any).mockResolvedValue({ id: 'c1', name: 'Acme Logistics', sites: [{ id: 's1' }] });
    (db.user.findFirst as any).mockResolvedValue(null);
    (db.user.create as any).mockImplementation(({ data }: any) => Promise.resolve({ id: 'new-u', ...data }));

    // 1. Rejects USER role
    const badReq = new Request('http://localhost/api/super-admin/companies/c1/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Staff Bob', email: 'bob@acme.com', role: 'USER' }),
    });
    const badRes = await addCompanyUserPOST(badReq, { params: Promise.resolve({ id: 'c1' }) });
    expect(badRes.status).toBe(400);

    // 2. Accepts / defaults to COMPANY_ADMIN
    const okReq = new Request('http://localhost/api/super-admin/companies/c1/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'New CoAdmin', email: 'coadmin@acme.com' }),
    });
    const okRes = await addCompanyUserPOST(okReq, { params: Promise.resolve({ id: 'c1' }) });
    expect(okRes.status).toBe(201);
    expect(db.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ role: 'COMPANY_ADMIN' }),
      })
    );
  });

  it('opens a single Slide-Over Drawer for Tenant Users with inline "+ Add Company Admin" form and "Enter Company View" CTA', async () => {
    (api.post as any).mockResolvedValue({ id: 'u2', name: 'Second Admin', email: 'second@acme.com', role: 'COMPANY_ADMIN' });

    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByText('Acme Logistics')).toBeInTheDocument();
    });

    const manageUsersBtns = screen.getAllByRole('button', { name: /Manage Users/i });
    fireEvent.click(manageUsersBtns[0]);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.className).toContain('right-0');

    // Has "Enter Company View" button inside the drawer
    expect(screen.getByTestId('drawer-enter-company-view-btn')).toBeInTheDocument();

    // Clicking "+ Add Company Admin" expands inline form (no second dialog!)
    fireEvent.click(screen.getByRole('button', { name: /\+ Add Company Admin/i }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    fireEvent.change(screen.getByPlaceholderText(/Alex Smith/i), { target: { value: 'Second Admin' } });
    fireEvent.change(screen.getByPlaceholderText(/alex.smith@company.com/i), { target: { value: 'second@acme.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Provision Company Admin/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/api/super-admin/companies/c1/users',
        expect.objectContaining({
          name: 'Second Admin',
          email: 'second@acme.com',
          role: 'COMPANY_ADMIN',
        })
      );
    });
  });
});
