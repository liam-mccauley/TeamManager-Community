import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import ChannelsPage from '@/app/(dashboard)/channels/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Team Channels Chat Page', () => {
  const mockUser = {
    id: 'user-1',
    name: 'Alice Member',
    email: 'alice@company.com',
    role: 'STAFF',
  };

  const mockTeams = [
    {
      id: 'team-alpha',
      name: 'Warehouse Operations',
      managerId: 'user-mgr',
      manager: { id: 'user-mgr', name: 'Mike Manager', email: 'mike@company.com', role: 'MANAGER' },
      members: [
        { userId: 'user-1', user: { id: 'user-1', name: 'Alice Member', email: 'alice@company.com', role: 'STAFF' } },
        { userId: 'user-2', user: { id: 'user-2', name: 'Bob Logistics', email: 'bob@company.com', role: 'STAFF' } },
      ],
    },
    {
      id: 'team-beta',
      name: 'Customer Dispatch',
      managerId: 'user-1',
      manager: { id: 'user-1', name: 'Alice Member', email: 'alice@company.com', role: 'STAFF' },
      members: [
        { userId: 'user-1', user: { id: 'user-1', name: 'Alice Member', email: 'alice@company.com', role: 'STAFF' } },
      ],
    },
  ];

  const mockMessages = [
    {
      id: 'msg-1',
      teamId: 'team-alpha',
      userId: 'user-2',
      content: 'Hey @[User:Alice Member](user-1) please check #[Task:Urgent Pallet Packaging](task-101)!',
      createdAt: new Date().toISOString(),
      user: { id: 'user-2', name: 'Bob Logistics', email: 'bob@company.com', role: 'STAFF' },
    },
  ];

  const mockTasks = [
    {
      id: 'task-101',
      teamId: 'team-alpha',
      title: 'Urgent Pallet Packaging',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      dueDate: new Date().toISOString(),
      estimatedHours: 2,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders only the channels for teams the user is a member of', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/users/me') return Promise.resolve(mockUser);
      if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
      if (url.includes('/messages')) return Promise.resolve(mockMessages);
      if (url === '/api/tasks') return Promise.resolve(mockTasks);
      return Promise.resolve([]);
    });

    render(<ChannelsPage />);

    // Verify channel list shows both teams
    await waitFor(() => {
      expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
      expect(screen.getByText('Customer Dispatch')).toBeInTheDocument();
    });

    // Verify messages feed shows message from Bob
    await waitFor(() => {
      expect(screen.getAllByText('Bob Logistics').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Alice Member').length).toBeGreaterThan(0);
      expect(screen.getByText('Urgent Pallet Packaging')).toBeInTheDocument();
    });
  });

  it('allows user to switch between channels', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/users/me') return Promise.resolve(mockUser);
      if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
      if (url === '/api/teams/team-beta/messages') return Promise.resolve([]);
      if (url.includes('/messages')) return Promise.resolve(mockMessages);
      if (url === '/api/tasks') return Promise.resolve(mockTasks);
      return Promise.resolve([]);
    });

    render(<ChannelsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
    });

    // Click on second channel
    const dispatchChannelBtn = screen.getByRole('button', { name: /Customer Dispatch/i });
    fireEvent.click(dispatchChannelBtn);

    // Verify team-beta messages fetched
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/api/teams/team-beta/messages');
    });
  });

  it('sends a new message in the team channel', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/users/me') return Promise.resolve(mockUser);
      if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
      if (url.includes('/messages')) return Promise.resolve(mockMessages);
      if (url === '/api/tasks') return Promise.resolve(mockTasks);
      return Promise.resolve([]);
    });

    const newCreatedMessage = {
      id: 'msg-2',
      teamId: 'team-alpha',
      userId: 'user-1',
      content: 'Working on it right now!',
      createdAt: new Date().toISOString(),
      user: { id: 'user-1', name: 'Alice Member', email: 'alice@company.com', role: 'STAFF' },
    };

    (api.post as any).mockResolvedValue(newCreatedMessage);

    render(<ChannelsPage />);

    await waitFor(() => {
      expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
    });

    const input = screen.getByPlaceholderText(/Message #Warehouse Operations/i);
    fireEvent.change(input, { target: { value: 'Working on it right now!' } });

    const sendBtn = screen.getByRole('button', { name: /Send/i });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/api/teams/team-alpha/messages', {
        content: 'Working on it right now!',
      });
      expect(screen.getByText('Working on it right now!')).toBeInTheDocument();
    });
  });

  describe('Channel Task Link Filtering & Search Bar', () => {
    const multiStatusTasks = [
      {
        id: 'task-101',
        teamId: 'team-alpha',
        title: 'Urgent Pallet Packaging',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: new Date().toISOString(),
        estimatedHours: 2,
      },
      {
        id: 'task-102',
        teamId: 'team-alpha',
        title: 'Forklift Maintenance Routine',
        status: 'NOT_STARTED',
        priority: 'MEDIUM',
        dueDate: new Date().toISOString(),
        estimatedHours: 1,
      },
      {
        id: 'task-103',
        teamId: 'team-alpha',
        title: 'Customs Support Documentation',
        status: 'SUPPORT_REQUIRED',
        priority: 'URGENT',
        dueDate: new Date().toISOString(),
        estimatedHours: 3,
      },
      {
        id: 'task-104',
        teamId: 'team-alpha',
        title: 'Completed Manifest Inspection',
        status: 'COMPLETE',
        priority: 'LOW',
        dueDate: new Date().toISOString(),
        estimatedHours: 0.5,
      },
    ];

    it('renders task picker with search input and default active status filters (hiding Complete by default)', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve(mockUser);
        if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
        if (url.includes('/messages')) return Promise.resolve([]);
        if (url === '/api/tasks') return Promise.resolve(multiStatusTasks);
        return Promise.resolve([]);
      });

      render(<ChannelsPage />);

      await waitFor(() => {
        expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
      });

      // Click "Link Task" button
      const linkTaskBtn = screen.getByRole('button', { name: /Link Task/i });
      fireEvent.click(linkTaskBtn);

      // Search input should be present
      const searchInput = screen.getByPlaceholderText(/Search tasks/i);
      expect(searchInput).toBeInTheDocument();

      // Status selector chips should be present
      expect(screen.getByRole('button', { name: /Filter by Not Started/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Filter by In Progress/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Filter by Support Required/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Filter by Complete/i })).toBeInTheDocument();

      // Active tasks should be visible by default
      await waitFor(() => {
        expect(screen.getByText('Urgent Pallet Packaging')).toBeInTheDocument();
      });
      expect(screen.getByText('Forklift Maintenance Routine')).toBeInTheDocument();
      expect(screen.getByText('Customs Support Documentation')).toBeInTheDocument();

      // Completed task should be hidden by default
      expect(screen.queryByText('Completed Manifest Inspection')).not.toBeInTheDocument();
    });

    it('filters task picker by search query', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve(mockUser);
        if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
        if (url.includes('/messages')) return Promise.resolve([]);
        if (url === '/api/tasks') return Promise.resolve(multiStatusTasks);
        return Promise.resolve([]);
      });

      render(<ChannelsPage />);

      await waitFor(() => {
        expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getByRole('button', { name: /Link Task/i }));

      const searchInput = screen.getByPlaceholderText(/Search tasks/i);
      fireEvent.change(searchInput, { target: { value: 'Forklift' } });

      // Only Forklift task should remain
      await waitFor(() => {
        expect(screen.getByText('Forklift Maintenance Routine')).toBeInTheDocument();
        expect(screen.queryByText('Urgent Pallet Packaging')).not.toBeInTheDocument();
        expect(screen.queryByText('Customs Support Documentation')).not.toBeInTheDocument();
      });
    });

    it('toggling status chips updates displayed tasks in the task picker', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve(mockUser);
        if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
        if (url.includes('/messages')) return Promise.resolve([]);
        if (url === '/api/tasks') return Promise.resolve(multiStatusTasks);
        return Promise.resolve([]);
      });

      render(<ChannelsPage />);

      await waitFor(() => {
        expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getByRole('button', { name: /Link Task/i }));

      // Complete task is not shown initially
      expect(screen.queryByText('Completed Manifest Inspection')).not.toBeInTheDocument();

      // Click "Complete" status filter chip to activate it
      const completeChip = screen.getByRole('button', { name: /Filter by Complete/i });
      fireEvent.click(completeChip);

      // Now Completed task is displayed
      await waitFor(() => {
        expect(screen.getByText('Completed Manifest Inspection')).toBeInTheDocument();
      });

      // Toggle off "In Progress" chip
      const inProgressChip = screen.getByRole('button', { name: /Filter by In Progress/i });
      fireEvent.click(inProgressChip);

      // In Progress task is now hidden
      await waitFor(() => {
        expect(screen.queryByText('Urgent Pallet Packaging')).not.toBeInTheDocument();
      });
    });

    it('clicking a filtered task inserts task mention and closes the picker', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users/me') return Promise.resolve(mockUser);
        if (url.includes('/api/teams?memberOnly=true')) return Promise.resolve(mockTeams);
        if (url.includes('/messages')) return Promise.resolve([]);
        if (url === '/api/tasks') return Promise.resolve(multiStatusTasks);
        return Promise.resolve([]);
      });

      render(<ChannelsPage />);

      await waitFor(() => {
        expect(screen.getAllByText('Warehouse Operations').length).toBeGreaterThan(0);
      });

      fireEvent.click(screen.getByRole('button', { name: /Link Task/i }));

      const taskItem = await screen.findByText('Forklift Maintenance Routine');
      fireEvent.click(taskItem);

      // Textarea should contain task mention tag
      const input = screen.getByPlaceholderText(/Message #Warehouse Operations/i) as HTMLTextAreaElement;
      expect(input.value).toContain('#[Task:Forklift Maintenance Routine](task-102)');

      // Picker should now be closed
      expect(screen.queryByPlaceholderText(/Search tasks/i)).not.toBeInTheDocument();
    });
  });
});
