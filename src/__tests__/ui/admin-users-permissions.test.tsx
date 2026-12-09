import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import AdminUsersPage from '@/app/(dashboard)/admin/users/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('@/lib/useIsMobile', () => ({
  default: () => false,
}));

describe('Admin Users Page & Group Whitelists UI', () => {
  const mockUsers = [
    {
      id: 'u-charlie',
      name: 'Charlie Chaplin',
      email: 'charlie@test.com',
      role: 'STAFF',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      hoursPerWeek: 40,
      isAuthorised: true,
      canMarkConfidential: false,
      canReallocateTasks: true,
    },
    {
      id: 'u-alice',
      name: 'Alice Adams',
      email: 'alice@test.com',
      role: 'COMPANY_ADMIN',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      hoursPerWeek: 40,
      isAuthorised: true,
      canMarkConfidential: true,
      canReallocateTasks: true,
    },
    {
      id: 'u-bob',
      name: 'Bob Baker',
      email: 'bob@test.com',
      role: 'MANAGER',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      hoursPerWeek: 40,
      isAuthorised: true,
      canMarkConfidential: true,
      canReallocateTasks: true,
    },
    {
      id: 'u-diana',
      name: 'Diana Prince',
      email: 'diana@test.com',
      role: 'STAFF',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      hoursPerWeek: 40,
      isAuthorised: true,
      canMarkConfidential: true,
      canReallocateTasks: false,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/users') return Promise.resolve(mockUsers);
      if (url === '/api/sites') return Promise.resolve([{ id: 'site-1', name: 'Main HQ' }]);
      if (url === '/api/users/me') {
        return Promise.resolve({ id: 'u-alice', role: 'COMPANY_ADMIN', skillsEnabled: true });
      }
      if (url === '/api/skills') return Promise.resolve([]);
      if (url === '/api/company') return Promise.resolve({ skillsEnabled: true });
      return Promise.resolve([]);
    });
    (api.post as any).mockResolvedValue({ id: 'new-user' });
    (api.patch as any).mockResolvedValue({ success: true });
    (api.delete as any).mockResolvedValue({ success: true });
  });

  it('renders all users sorted strictly in alphabetical order by name on All Users tab', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    });

    const userNames = screen.getAllByText(/Alice Adams|Bob Baker|Charlie Chaplin|Diana Prince/)
      .map((el) => el.textContent?.trim());

    // Alice Adams, Bob Baker, Charlie Chaplin, Diana Prince (A to Z)
    expect(userNames).toEqual([
      'Alice Adams',
      'Bob Baker',
      'Charlie Chaplin',
      'Diana Prince',
    ]);
  });

  it('opens simple user creation modal without permission checkboxes', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Add Whitelisted User')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Add Whitelisted User'));

    expect(screen.getByLabelText(/Google Account Email \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Full Name \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Role \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Shift Start/i)).toBeInTheDocument();

    // Verify permission checkboxes do NOT exist in the creation modal
    expect(screen.queryByText(/Can Mark & View Confidential Tasks/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Can Reallocate Tasks/i)).not.toBeInTheDocument();
  });

  it('switches to Company Admins tab and displays Add Admin button and roster', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Company Admins/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Company Admins/i }));

    // Alice is the only company admin
    expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    expect(screen.queryByText('Charlie Chaplin')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Admin/i })).toBeInTheDocument();
  });

  it('switches to Confidential Tasks tab and displays Inherited vs Direct Whitelist badges', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Confidential Tasks/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confidential Tasks/i }));

    // Diana is direct staff whitelist
    expect(screen.getByText('Diana Prince')).toBeInTheDocument();
    expect(screen.getByText('Direct Whitelist')).toBeInTheDocument();

    // Alice and Bob have inherited access
    expect(screen.getByText('Inherited (Admin)')).toBeInTheDocument();
    expect(screen.getByText('Inherited (Manager)')).toBeInTheDocument();

    // Charlie does not have confidential access
    expect(screen.queryByText('Charlie Chaplin')).not.toBeInTheDocument();

    // Has Add to Whitelist action button
    expect(screen.getByRole('button', { name: /Add to Whitelist/i })).toBeInTheDocument();
  });

  it('switches to Task Reallocation tab and allows removing direct whitelist member', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Task Reallocation/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Task Reallocation/i }));

    // Charlie is a direct staff whitelist member for reallocation
    expect(screen.getByText('Charlie Chaplin')).toBeInTheDocument();
    // Diana does not have reallocation access
    expect(screen.queryByText('Diana Prince')).not.toBeInTheDocument();

    const removeBtn = screen.getByRole('button', { name: /Remove/i });
    expect(removeBtn).toBeInTheDocument();

    fireEvent.click(removeBtn);

    expect(api.patch).toHaveBeenCalledWith('/api/users/u-charlie', {
      canReallocateTasks: false,
    });
  });

  it('opens GroupMemberPickerModal on Add to Whitelist and allows assigning candidate user', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Confidential Tasks/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Confidential Tasks/i }));

    const addWhitelistBtn = screen.getByRole('button', { name: /Add to Whitelist/i });
    fireEvent.click(addWhitelistBtn);

    // Modal opens with candidate search (Charlie is the only candidate without confidential access)
    const dialog = screen.getByRole('dialog');
    expect(screen.getByPlaceholderText(/Search active users by name or email/i)).toBeInTheDocument();
    expect(within(dialog).getByText('Charlie Chaplin')).toBeInTheDocument();

    // Users already having access should be excluded from candidate list
    expect(within(dialog).queryByText('Diana Prince')).not.toBeInTheDocument();

    // Click Add
    const addCharlieBtn = within(dialog).getByRole('button', { name: /Add to Whitelist/i });
    fireEvent.click(addCharlieBtn);

    expect(api.patch).toHaveBeenCalledWith('/api/users/u-charlie', {
      canMarkConfidential: true,
    });
  });
});
