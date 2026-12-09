import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TeamPage from '@/app/(dashboard)/team/page';
import TasksPage from '@/app/(dashboard)/tasks/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('Team and Tasks Board 10-Task Progressive Loading', () => {
  // Generate 25 tasks in NOT_STARTED status
  const generateTasks = (count: number, status = 'NOT_STARTED') => {
    return Array.from({ length: count }, (_, idx) => ({
      id: `task-prog-${status}-${idx + 1}`,
      title: `${status} Item #${idx + 1}`,
      description: `Task description for item ${idx + 1}`,
      status,
      priority: 'MEDIUM',
      estimatedHours: 1,
      dueDate: new Date().toISOString(),
      teamId: 'team-1',
      assignedTo: { id: 'user-1', name: 'Liam Operations' },
      team: { id: 'team-1', name: 'Logistics Desk' },
    }));
  };

  const mockTeam = {
    id: 'team-1',
    name: 'Logistics Desk',
    members: [{ userId: 'user-1', user: { id: 'user-1', name: 'Liam Operations' } }],
  };

  const mockWorkload = {
    team: mockTeam,
    members: [{ user: { id: 'user-1', name: 'Liam Operations' }, allocatedHours: 10, availableHours: 40, taskCount: 25 }],
    membersWorkload: [{ user: { id: 'user-1', name: 'Liam Operations' }, allocatedHours: 10, availableHours: 40, taskCount: 25 }],
    teamTasks: generateTasks(25, 'NOT_STARTED'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders maximum 10 tasks initially in TeamPage board column and supports progressive loading', async () => {
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/teams')) return Promise.resolve([mockTeam]);
      if (url === '/api/categories') return Promise.resolve([]);
      if (url === '/api/users/me') return Promise.resolve({ id: 'user-1', name: 'Liam Operations' });
      if (url.includes('/api/workload/team/')) return Promise.resolve(mockWorkload);
      return Promise.resolve([]);
    });

    render(<TeamPage />);

    // Wait for tasks to render
    expect(await screen.findByText('NOT_STARTED Item #1')).toBeInTheDocument();
    expect(screen.getByText('NOT_STARTED Item #10')).toBeInTheDocument();

    // 11th item should NOT be rendered yet (capped at 10)
    expect(screen.queryByText('NOT_STARTED Item #11')).not.toBeInTheDocument();

    // Pagination controls should be rendered
    const next10Btn = screen.getByRole('button', { name: /Display next 10 tasks/i });
    const allTasksBtn = screen.getByRole('button', { name: /Display all tasks \(25\)/i });
    expect(next10Btn).toBeInTheDocument();
    expect(allTasksBtn).toBeInTheDocument();

    // Click "Display next 10 tasks"
    fireEvent.click(next10Btn);

    // Now items 1 through 20 should be visible
    expect(screen.getByText('NOT_STARTED Item #20')).toBeInTheDocument();
    expect(screen.queryByText('NOT_STARTED Item #21')).not.toBeInTheDocument();

    // Click "Display all tasks (25)"
    fireEvent.click(allTasksBtn);

    // All 25 items should now be visible
    expect(screen.getByText('NOT_STARTED Item #25')).toBeInTheDocument();

    // Controls should now be hidden
    expect(screen.queryByRole('button', { name: /Display next 10 tasks/i })).not.toBeInTheDocument();
  });

  it('renders maximum 10 tasks initially in TasksPage Board view and supports progressive loading', async () => {
    const tasks25 = generateTasks(25, 'NOT_STARTED');

    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/tasks')) return Promise.resolve(tasks25);
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/teams')) return Promise.resolve([mockTeam]);
      if (url.includes('/api/users/me')) return Promise.resolve({ id: 'user-1', name: 'Liam Operations' });
      if (url.includes('/api/users')) return Promise.resolve([]);
      return Promise.resolve([]);
    });

    render(<TasksPage />);

    expect(await screen.findByText('NOT_STARTED Item #1')).toBeInTheDocument();

    // Switch to Board view
    const boardBtn = screen.getByRole('button', { name: /Board/i });
    fireEvent.click(boardBtn);

    // Only 10 tasks initially
    expect(screen.getByText('NOT_STARTED Item #10')).toBeInTheDocument();
    expect(screen.queryByText('NOT_STARTED Item #11')).not.toBeInTheDocument();

    // Controls should appear
    const next10Btn = screen.getByRole('button', { name: /Display next 10 tasks/i });
    expect(next10Btn).toBeInTheDocument();

    fireEvent.click(next10Btn);
    expect(screen.getByText('NOT_STARTED Item #20')).toBeInTheDocument();
    expect(screen.queryByText('NOT_STARTED Item #21')).not.toBeInTheDocument();
  });
});
