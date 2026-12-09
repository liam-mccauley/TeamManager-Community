import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminTeamsPage from '@/app/(dashboard)/admin/teams/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockTeams = [
  {
    id: 'team-z',
    name: 'Zebra Dispatch',
    icon: 'truck',
    managerId: 'u-1',
    manager: { id: 'u-1', name: 'Alice Leader' },
    leaders: [{ id: 'u-1', name: 'Alice Leader' }],
    _count: { members: 4 },
  },
  {
    id: 'team-a',
    name: 'Alpha Assembly',
    icon: 'wrench',
    managerId: 'u-2',
    manager: { id: 'u-2', name: 'Bob Manager' },
    leaders: [{ id: 'u-2', name: 'Bob Manager' }],
    _count: { members: 2 },
  },
];

const mockUsers = [
  { id: 'u-1', name: 'Alice Leader', email: 'alice@test.com', role: 'MANAGER' },
  { id: 'u-2', name: 'Bob Manager', email: 'bob@test.com', role: 'MANAGER' },
  { id: 'u-3', name: 'Charlie Staff', email: 'charlie@test.com', role: 'USER' },
];

describe('Milestone 5: Admin Teams Full-Page Directory & Roster Drawer (#174)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/teams') return Promise.resolve(mockTeams);
      if (url === '/api/users') return Promise.resolve(mockUsers);
      if (url === '/api/users/me') return Promise.resolve({ id: 'u-1', role: 'COMPANY_ADMIN' });
      if (url.includes('/members')) {
        return Promise.resolve([
          { userId: 'u-1', isLeader: true, user: { id: 'u-1', name: 'Alice Leader', email: 'alice@test.com' } },
        ]);
      }
      return Promise.resolve([]);
    });
  });

  it('filters teams via live search and sorts by Team Name', async () => {
    render(<AdminTeamsPage />);

    await waitFor(() => {
      expect(screen.getByText('Zebra Dispatch')).toBeInTheDocument();
      expect(screen.getByText('Alpha Assembly')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search teams by name or leader/i);
    fireEvent.change(searchInput, { target: { value: 'Alpha' } });

    expect(screen.getByText('Alpha Assembly')).toBeInTheDocument();
    expect(screen.queryByText('Zebra Dispatch')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '' } });

    // Sort by Team Name
    fireEvent.click(screen.getByTestId('sort-teams-name'));
    const rowsAfterAsc = screen.getAllByRole('row');
    expect(rowsAfterAsc[1]).toHaveTextContent('Alpha Assembly');
  });

  it('opens Team Roster Slide-Over Drawer with inline member addition instead of a stacked modal', async () => {
    (api.post as any).mockResolvedValue({ userId: 'u-3' });

    render(<AdminTeamsPage />);

    await waitFor(() => {
      expect(screen.getByText('Zebra Dispatch')).toBeInTheDocument();
    });

    // Click Manage Roster on Zebra Dispatch
    const manageButtons = screen.getAllByRole('button', { name: /Manage Roster/i });
    fireEvent.click(manageButtons[0]);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.className).toContain('right-0');

    // Inline Add Member selector is present inside the single drawer
    const inlineSelect = screen.getByTestId('inline-add-member-select');
    fireEvent.change(inlineSelect, { target: { value: 'u-3' } });

    fireEvent.click(screen.getByTestId('inline-add-member-submit'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/api/teams/team-z/members', { userId: 'u-3' });
    });
  });
});
