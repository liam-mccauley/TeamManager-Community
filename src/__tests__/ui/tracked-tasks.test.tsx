import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TasksPage from '@/app/(dashboard)/tasks/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

let mockSearchParams = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => mockSearchParams,
  usePathname: () => '/tasks',
}));

describe('View Tracked Tasks in My Tasks', () => {
  const currentUser = {
    id: 'user-current-1',
    name: 'Current User',
    email: 'current@example.com',
    role: 'STAFF',
  };

  const assignedTasks = [
    {
      id: 'assigned-1',
      title: 'Inspect Conveyor Belt',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      estimatedHours: 2,
      dueDate: new Date().toISOString(),
      assignedTo: { id: 'user-current-1', name: 'Current User' },
      team: { id: 'team-1', name: 'Maintenance' },
      category: { id: 'cat-1', name: 'Operations' },
    },
  ];

  const trackedTasks = [
    {
      id: 'tracked-1',
      title: 'Supervise Heavy Machinery Repair',
      status: 'SUPPORT_REQUIRED',
      priority: 'URGENT',
      estimatedHours: 4,
      dueDate: new Date().toISOString(),
      assignedTo: { id: 'user-other-2', name: 'Bob Engineer' },
      notifyUserId: 'user-current-1',
      team: { id: 'team-1', name: 'Maintenance' },
      category: { id: 'cat-1', name: 'Operations' },
    },
    {
      id: 'tracked-2',
      title: 'Warehouse Pallet Relocation',
      status: 'NOT_STARTED',
      priority: 'LOW',
      estimatedHours: 1.5,
      dueDate: new Date().toISOString(),
      assignedTo: { id: 'user-other-3', name: 'Alice Dispatcher' },
      notifyUserId: 'user-current-1',
      team: { id: 'team-2', name: 'Logistics' },
      category: { id: 'cat-2', name: 'Warehouse' },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();

    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/users/me')) return Promise.resolve(currentUser);
      if (url.includes('/api/categories')) return Promise.resolve([{ id: 'cat-1', name: 'Operations' }, { id: 'cat-2', name: 'Warehouse' }]);
      if (url.includes('/api/teams')) return Promise.resolve([{ id: 'team-1', name: 'Maintenance' }, { id: 'team-2', name: 'Logistics' }]);
      if (url.includes('/api/users')) return Promise.resolve([currentUser, { id: 'user-other-2', name: 'Bob Engineer' }]);

      if (url.includes('/api/tasks')) {
        if (url.includes('trackedOnly=true')) {
          return Promise.resolve(trackedTasks);
        }
        return Promise.resolve(assignedTasks);
      }
      return Promise.resolve([]);
    });

    (api.patch as any).mockResolvedValue({ success: true });
  });

  it('renders tab toggle between "Assigned to Me" and "Tracked Tasks"', async () => {
    render(<TasksPage />);

    await waitFor(() => {
      expect(screen.getByText('Inspect Conveyor Belt')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /assigned to me/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tracked tasks/i })).toBeInTheDocument();
  });

  it('switches to Tracked Tasks view when clicking the Tracked Tasks tab', async () => {
    render(<TasksPage />);

    await waitFor(() => {
      expect(screen.getByText('Inspect Conveyor Belt')).toBeInTheDocument();
    });

    const trackedTabButton = screen.getByRole('button', { name: /tracked tasks/i });
    fireEvent.click(trackedTabButton);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('trackedOnly=true'));
      expect(screen.getByText('Supervise Heavy Machinery Repair')).toBeInTheDocument();
      expect(screen.getByText('Warehouse Pallet Relocation')).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/tracked tasks/i);
  });

  it('allows 1-click "Stop Tracking" action which patches notifyUserId to null', async () => {
    render(<TasksPage />);

    // Switch to tracked tasks
    const trackedTabButton = screen.getByRole('button', { name: /tracked tasks/i });
    fireEvent.click(trackedTabButton);

    await waitFor(() => {
      expect(screen.getByText('Supervise Heavy Machinery Repair')).toBeInTheDocument();
    });

    // Find stop tracking button
    const stopTrackingButtons = screen.getAllByRole('button', { name: /stop tracking/i });
    expect(stopTrackingButtons.length).toBeGreaterThan(0);

    fireEvent.click(stopTrackingButtons[0]);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/tracked-1', { notifyUserId: null });
      expect(screen.getByText(/stopped tracking/i)).toBeInTheDocument();
    });
  });

  it('initializes in Tracked Tasks view when query parameter ?tab=tracked is present', async () => {
    mockSearchParams = new URLSearchParams('tab=tracked');

    render(<TasksPage />);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('trackedOnly=true'));
      expect(screen.getByText('Supervise Heavy Machinery Repair')).toBeInTheDocument();
    });
  });

  it('renders tracked tasks in Board view with Stop Tracking available', async () => {
    mockSearchParams = new URLSearchParams('tab=tracked');

    render(<TasksPage />);

    await waitFor(() => {
      expect(screen.getByText('Supervise Heavy Machinery Repair')).toBeInTheDocument();
    });

    // Switch to board view
    const boardButton = screen.getByRole('button', { name: /board/i });
    fireEvent.click(boardButton);

    await waitFor(() => {
      expect(screen.getByText('Supervise Heavy Machinery Repair')).toBeInTheDocument();
    });

    const stopTrackingButtons = screen.getAllByRole('button', { name: /stop tracking/i });
    expect(stopTrackingButtons.length).toBeGreaterThan(0);
  });
});
