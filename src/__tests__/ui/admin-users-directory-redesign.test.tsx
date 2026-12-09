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

describe('Admin Users Directory Redesign (Option 1: Data Table + Drawer + Sorting & Search)', () => {
  const mockUsers = [
    {
      id: 'u-charlie',
      name: 'Charlie Chaplin',
      email: 'charlie@test.com',
      role: 'USER',
      shiftStart: '08:00',
      shiftEnd: '16:00',
      hoursPerWeek: 37.5,
      isAuthorised: true,
      skills: [{ id: 's-forklift', name: 'Forklift Driving' }],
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
      skills: [{ id: 's-management', name: 'Team Management' }],
    },
    {
      id: 'u-bob',
      name: 'Bob Baker',
      email: 'bob@test.com',
      role: 'MANAGER',
      shiftStart: '10:00',
      shiftEnd: '18:00',
      hoursPerWeek: 45,
      isAuthorised: true,
      skills: [],
    },
    {
      id: 'u-diana',
      name: 'Diana Prince',
      email: 'diana@test.com',
      role: 'USER',
      shiftStart: '09:00',
      shiftEnd: '17:00',
      hoursPerWeek: 20,
      isAuthorised: false,
      skills: [{ id: 's-forklift', name: 'Forklift Driving' }],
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
      if (url === '/api/skills') return Promise.resolve([{ id: 's-forklift', name: 'Forklift Driving' }]);
      if (url === '/api/company') return Promise.resolve({ skillsEnabled: true });
      return Promise.resolve([]);
    });
    (api.post as any).mockResolvedValue({ id: 'new-user' });
    (api.patch as any).mockResolvedValue({ success: true });
    (api.delete as any).mockResolvedValue({ success: true });
  });

  it('renders search input and allows instant searching by user name, email, or skill', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search users by name, email, or role/i);
    expect(searchInput).toBeInTheDocument();

    // 1. Search for Charlie
    fireEvent.change(searchInput, { target: { value: 'charlie' } });

    expect(screen.getByText('Charlie Chaplin')).toBeInTheDocument();
    expect(screen.queryByText('Alice Adams')).not.toBeInTheDocument();
    expect(screen.queryByText('Bob Baker')).not.toBeInTheDocument();

    // 2. Search by skill
    fireEvent.change(searchInput, { target: { value: 'Forklift' } });
    expect(screen.getByText('Charlie Chaplin')).toBeInTheDocument();
    expect(screen.getByText('Diana Prince')).toBeInTheDocument();
    expect(screen.queryByText('Alice Adams')).not.toBeInTheDocument();

    // 3. Search matching nothing
    fireEvent.change(searchInput, { target: { value: 'nonexistent-user' } });
    expect(screen.getByText(/No users match your search/i)).toBeInTheDocument();
    expect(screen.getByText(/Reset search and filters/i)).toBeInTheDocument();

    // 4. Reset
    fireEvent.click(screen.getByText(/Reset search and filters/i));
    expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    expect(screen.getByText('Bob Baker')).toBeInTheDocument();
  });

  it('allows sorting users by clicking table headers (Name, Role, Shift Hours)', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    });

    // Default sort is Name ASC (Alice, Bob, Charlie, Diana)
    let userNames = screen.getAllByText(/Alice Adams|Bob Baker|Charlie Chaplin|Diana Prince/)
      .map((el) => el.textContent?.trim());
    expect(userNames).toEqual(['Alice Adams', 'Bob Baker', 'Charlie Chaplin', 'Diana Prince']);

    // Click User header to toggle to DESC (Diana, Charlie, Bob, Alice)
    const userHeader = screen.getByRole('columnheader', { name: /User/i });
    fireEvent.click(userHeader);

    userNames = screen.getAllByText(/Alice Adams|Bob Baker|Charlie Chaplin|Diana Prince/)
      .map((el) => el.textContent?.trim());
    expect(userNames).toEqual(['Diana Prince', 'Charlie Chaplin', 'Bob Baker', 'Alice Adams']);

    // Click Shift header to sort by weekly hours ASC (Diana: 20h, Charlie: 37.5h, Alice: 40h, Bob: 45h)
    const shiftHeader = screen.getByRole('columnheader', { name: /Shift/i });
    fireEvent.click(shiftHeader);

    userNames = screen.getAllByText(/Alice Adams|Bob Baker|Charlie Chaplin|Diana Prince/)
      .map((el) => el.textContent?.trim());
    expect(userNames).toEqual(['Diana Prince', 'Charlie Chaplin', 'Alice Adams', 'Bob Baker']);
  });

  it('filters users using quick filter chips (Admins, Managers, Revoked)', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    });

    // Click Admins quick filter chip
    fireEvent.click(screen.getByRole('button', { name: 'Admins' }));

    expect(screen.getByText('Alice Adams')).toBeInTheDocument();
    expect(screen.queryByText('Bob Baker')).not.toBeInTheDocument();
    expect(screen.queryByText('Charlie Chaplin')).not.toBeInTheDocument();

    // Click Managers quick filter chip
    fireEvent.click(screen.getByRole('button', { name: 'Managers' }));

    expect(screen.getByText('Bob Baker')).toBeInTheDocument();
    expect(screen.queryByText('Alice Adams')).not.toBeInTheDocument();

    // Click Revoked quick filter chip
    fireEvent.click(screen.getByRole('button', { name: 'Revoked' }));

    expect(screen.getByText('Diana Prince')).toBeInTheDocument();
    expect(screen.queryByText('Charlie Chaplin')).not.toBeInTheDocument();
  });

  it('opens slide-over Drawer for adding new user and editing existing user', async () => {
    render(<AdminUsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Add Whitelisted User')).toBeInTheDocument();
    });

    // 1. Open Add User Drawer
    fireEvent.click(screen.getByText('Add Whitelisted User'));

    // Drawer should have dialog role, slide-over title and backdrop
    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByText('Whitelist New User')).toBeInTheDocument();
    expect(within(drawer).getByLabelText(/Google Account Email \*/i)).toBeInTheDocument();

    // Close Drawer
    fireEvent.click(within(drawer).getByRole('button', { name: /Cancel/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // 2. Open Edit User Drawer
    const editButtons = screen.getAllByRole('button', { name: /Edit/i });
    fireEvent.click(editButtons[0]);

    const editDrawer = screen.getByRole('dialog');
    expect(within(editDrawer).getByText(/Edit User:/i)).toBeInTheDocument();
    expect(within(editDrawer).getByLabelText(/Full Name \*/i)).toBeInTheDocument();
    expect(within(editDrawer).getByRole('button', { name: /Save Changes/i })).toBeInTheDocument();
  });
});
