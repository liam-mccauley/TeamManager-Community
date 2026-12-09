import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SuperAdminPage from '@/app/(dashboard)/super-admin/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/super-admin',
}));

describe('Super Admin Whats New Management', () => {
  const mockChangelog = {
    version: 'v1.4',
    date: 'October 2026',
    isEnabled: true,
    items: [
      {
        id: '1',
        type: 'improvement',
        title: 'Human-Friendly Durations',
        description: 'Hours display as 5h 30m',
      },
      {
        id: '2',
        type: 'fix',
        title: 'Rollover Task Time Preservation',
        description: 'Overdue tasks retain original time',
      },
      {
        id: '3',
        type: 'feature',
        title: 'Day-of-Week Workload Filtering',
        description: 'Capacity tabs filter by day',
      },
      {
        id: '4',
        type: 'improvement',
        title: 'Expanded Overdue Task Visibility',
        description: 'Overdue tasks included in week/month',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/super-admin/companies') return Promise.resolve([]);
      if (url === '/api/super-admin/admins') return Promise.resolve([]);
      if (url === '/api/users/me') return Promise.resolve({ id: 'sa-1', role: 'SUPER_ADMIN', name: 'Super Admin' });
      if (url === '/api/super-admin/whats-new') return Promise.resolve(mockChangelog);
      return Promise.resolve([]);
    });
    (api.put as any).mockResolvedValue(mockChangelog);
  });

  it('renders the Platform Changelog card with version, release date, and items', async () => {
    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByText(/Platform Changelog \(What's New\)/i)).toBeInTheDocument();
    });

    expect(screen.getByText('v1.4')).toBeInTheDocument();
    expect(screen.getByText(/October 2026/i)).toBeInTheDocument();
    expect(screen.getByText('Human-Friendly Durations')).toBeInTheDocument();
    expect(screen.getByText('Rollover Task Time Preservation')).toBeInTheDocument();
    expect(screen.getByText('Day-of-Week Workload Filtering')).toBeInTheDocument();
    expect(screen.getByText('Expanded Overdue Task Visibility')).toBeInTheDocument();
  });

  it('allows toggling global visibility on/off via the switch button', async () => {
    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByTestId('whats-new-toggle-visibility')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('whats-new-toggle-visibility'));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/api/super-admin/whats-new', expect.objectContaining({
        isEnabled: false,
      }));
    });
  });

  it('opens the Edit Changelog modal with current values and saves updates', async () => {
    render(<SuperAdminPage />);

    await waitFor(() => {
      expect(screen.getByTestId('open-edit-whats-new-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('open-edit-whats-new-btn'));

    // Modal should be open
    expect(screen.getByText('Edit Platform Changelog')).toBeInTheDocument();
    expect(screen.getByLabelText(/Version/i)).toHaveValue('v1.4');
    expect(screen.getByLabelText(/Release Date/i)).toHaveValue('October 2026');

    // Change version and title
    fireEvent.change(screen.getByLabelText(/Version/i), { target: { value: 'v1.5' } });
    fireEvent.change(screen.getByLabelText(/Release Date/i), { target: { value: 'November 2026' } });

    // Submit form
    fireEvent.click(screen.getByText('Save & Publish'));

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/api/super-admin/whats-new', expect.objectContaining({
        version: 'v1.5',
        date: 'November 2026',
      }));
    });
  });
});
