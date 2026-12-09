import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { api } from '@/lib/api';

vi.mock('@/lib/auth', () => ({
  auth: vi.fn().mockResolvedValue({
    user: { id: 'admin-1', role: 'ADMIN' },
  }),
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/users')) return Promise.resolve([{ id: 'u1', name: 'Alice Admin', role: 'ADMIN', email: 'alice@admin.com', isAuthorised: true }]);
      if (url.includes('/api/teams')) return Promise.resolve([{ id: 'tm1', name: 'Ops Team', _count: { members: 3 } }]);
      if (url.includes('/api/categories')) return Promise.resolve([{ id: 'cat1', name: 'Dispatch' }]);
      if (url.includes('/api/processes')) return Promise.resolve([{ id: 'proc1', name: 'Cross-docking' }]);
      if (url.includes('/api/sites')) return Promise.resolve([{ id: 'site1', name: 'London Hub' }]);
      return Promise.resolve([]);
    }),
  },
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn() }),
}));

import AdminDashboardPage from '@/app/(dashboard)/admin/page';

describe('Admin Pages', () => {
  it('renders admin dashboard landing page with navigation cards', async () => {
    render(<AdminDashboardPage />);
    expect(screen.getByText('System Administration')).toBeInTheDocument();
    expect(screen.getByText('User Management')).toBeInTheDocument();
    expect(screen.getByText('Team Rosters & Managers')).toBeInTheDocument();
  });

  it('does NOT render Skills & Qualifications section when skillsEnabled is false', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/users/me') return Promise.resolve({ id: 'u1', role: 'COMPANY_ADMIN', skillsEnabled: false });
      if (url === '/api/company') return Promise.resolve({ id: 'c1', skillsEnabled: false });
      return Promise.resolve([]);
    });

    render(<AdminDashboardPage />);

    expect(screen.queryByText('Skills & Qualifications')).not.toBeInTheDocument();
  });

  it('renders Skills & Qualifications section when skillsEnabled is true', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/users/me') return Promise.resolve({ id: 'u1', role: 'COMPANY_ADMIN', skillsEnabled: true });
      if (url === '/api/company') return Promise.resolve({ id: 'c1', skillsEnabled: true });
      return Promise.resolve([]);
    });

    render(<AdminDashboardPage />);

    await screen.findByText('Skills & Qualifications');
    expect(screen.getByText('Skills & Qualifications')).toBeInTheDocument();
  });
});
