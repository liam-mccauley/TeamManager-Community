import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SuperAdminPage from '@/app/(dashboard)/super-admin/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/super-admin',
}));

describe('Super Admin Skills Module Tenant Configuration', () => {
  const mockCompanies = [
    {
      id: 'comp-1',
      name: 'Acme Logistics',
      skillsEnabled: true,
      logoData: null,
      users: [{ id: 'u-1', name: 'Alice Admin', role: 'COMPANY_ADMIN' }],
      _count: { users: 5, teams: 2, tasks: 12 },
    },
    {
      id: 'comp-2',
      name: 'Beta Transport',
      skillsEnabled: false,
      logoData: null,
      users: [{ id: 'u-2', name: 'Bob Admin', role: 'COMPANY_ADMIN' }],
      _count: { users: 3, teams: 1, tasks: 4 },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/super-admin/companies') return Promise.resolve(mockCompanies);
      if (url === '/api/super-admin/admins') return Promise.resolve([{ id: 'sa-1', name: 'Super User', email: 'sa@example.com' }]);
      if (url === '/api/users/me') return Promise.resolve({ id: 'sa-1', role: 'SUPER_ADMIN', name: 'Super User' });
      return Promise.resolve([]);
    });
  });

  it('renders company cards with Skills & Qualifications toggle in Super Admin page', async () => {
    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByText('Acme Logistics')).toBeInTheDocument();
      expect(screen.getByText('Beta Transport')).toBeInTheDocument();
    });

    // Check Skills status badges
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Disabled').length).toBeGreaterThan(0);

    const switches = screen.getAllByRole('switch', { name: /Toggle Skills Module for/i });
    expect(switches).toHaveLength(2);
    expect(switches[0]).toHaveAttribute('aria-checked', 'true');
    expect(switches[1]).toHaveAttribute('aria-checked', 'false');
  });

  it('toggles skills module directly from the company card via PATCH /api/super-admin/companies/[id]', async () => {
    (api.patch as any).mockResolvedValue({ id: 'comp-1', skillsEnabled: false });

    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByText('Acme Logistics')).toBeInTheDocument();
    });

    const toggleBtn = screen.getByRole('switch', { name: /Toggle Skills Module for Acme Logistics/i });
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/super-admin/companies/comp-1', {
        skillsEnabled: false,
      });
    });
  });

  it('allows toggling skills module inside the Edit Company modal', async () => {
    (api.patch as any).mockResolvedValue({ id: 'comp-2', name: 'Beta Transport Global', skillsEnabled: true });

    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByText('Beta Transport')).toBeInTheDocument();
    });

    // Open Edit modal for Beta Transport
    const editBtns = screen.getAllByTitle('Rename Company');
    fireEvent.click(editBtns[1]);

    await waitFor(() => {
      expect(screen.getByText(/Edit Company Settings: Beta Transport/i)).toBeInTheDocument();
    });

    // Toggle skills in modal
    const modalSwitch = screen.getByRole('switch', { name: /Toggle Skills & Qualifications module/i });
    expect(modalSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(modalSwitch);
    expect(modalSwitch).toHaveAttribute('aria-checked', 'true');

    // Submit changes
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/super-admin/companies/comp-2', {
        name: 'Beta Transport',
        skillsEnabled: true,
      });
    });
  });
});
