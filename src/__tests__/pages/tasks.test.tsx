import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { api } from '@/lib/api';

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/tasks',
}));

// Mock api helper
vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/tasks')) {
        return Promise.resolve([
          {
            id: 'task-1',
            title: 'Load Container A',
            description: 'Pack pallet boxes into 40ft container',
            status: 'IN_PROGRESS',
            priority: 'HIGH',
            estimatedHours: 3,
            dueDate: new Date().toISOString(),
            assignedTo: { id: 'user-1', name: 'John Logistics' },
            team: { id: 'team-1', name: 'Shipping' },
          },
          {
            id: 'task-2',
            title: 'Audit Inventory',
            description: 'Count stock in Zone B',
            status: 'NOT_STARTED',
            priority: 'LOW',
            estimatedHours: 1,
            dueDate: new Date().toISOString(),
            assignedTo: { id: 'user-2', name: 'Sarah Warehouse' },
            team: { id: 'team-1', name: 'Shipping' },
          },
          {
            id: 'task-3',
            title: 'Completed Task Item',
            description: 'Already finished',
            status: 'COMPLETE',
            priority: 'LOW',
            estimatedHours: 0.5,
            dueDate: new Date().toISOString(),
            assignedTo: { id: 'user-1', name: 'John Logistics' },
            team: { id: 'team-1', name: 'Shipping' },
          },
          {
            id: 'task-4',
            title: 'Future Task Next Year',
            description: 'Scheduled for later',
            status: 'NOT_STARTED',
            priority: 'MEDIUM',
            estimatedHours: 2,
            dueDate: '2029-06-15T12:00:00.000Z',
            assignedTo: { id: 'user-1', name: 'John Logistics' },
            team: { id: 'team-1', name: 'Shipping' },
          },
          {
            id: 'task-overdue-incomplete',
            title: 'Overdue Urgent Delivery',
            description: 'Due yesterday',
            status: 'SUPPORT_REQUIRED',
            priority: 'URGENT',
            estimatedHours: 1,
            dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000 * 2).toISOString(),
            assignedTo: { id: 'user-1', name: 'John Logistics' },
            team: { id: 'team-1', name: 'Shipping' },
          },
          {
            id: 'task-overdue-complete',
            title: 'Old Past Finished Task',
            description: 'Finished last week',
            status: 'COMPLETE',
            priority: 'LOW',
            estimatedHours: 1,
            dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000 * 7).toISOString(),
            assignedTo: { id: 'user-1', name: 'John Logistics' },
            team: { id: 'team-1', name: 'Shipping' },
          },
        ]);
      }
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/processes')) return Promise.resolve([]);
      if (url.includes('/api/teams')) return Promise.resolve([]);
      if (url.includes('/api/users')) return Promise.resolve([]);
      return Promise.resolve([]);
    }),
    post: vi.fn().mockResolvedValue({ id: 'task-new' }),
  },
}));

import TasksPage from '@/app/(dashboard)/tasks/page';

describe('TasksPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders heading and task table by default hiding completed tasks', async () => {
    render(<TasksPage />);
    expect(await screen.findByText('My Tasks')).toBeInTheDocument();
    expect(await screen.findByText('Load Container A')).toBeInTheDocument();
    expect(screen.getByText('Audit Inventory')).toBeInTheDocument();
    // Completed task is hidden by default
    expect(screen.queryByText('Completed Task Item')).not.toBeInTheDocument();
  });

  it('includes overdue items not marked as complete in Due Today view', async () => {
    render(<TasksPage />);
    expect(await screen.findByText('Overdue Urgent Delivery')).toBeInTheDocument();
    expect(screen.queryByText('Old Past Finished Task')).not.toBeInTheDocument();
  });

  it('shows completed tasks when Complete status checkbox is checked', async () => {
    render(<TasksPage />);
    expect(await screen.findByText('Load Container A')).toBeInTheDocument();
    expect(screen.queryByText('Completed Task Item')).not.toBeInTheDocument();

    const completeCheckbox = screen.getByRole('checkbox', { name: /Complete/i });
    fireEvent.click(completeCheckbox);

    expect(await screen.findByText('Completed Task Item')).toBeInTheDocument();
  });

  it('filters by due date timeframe and manual calendar date picker range', async () => {
    render(<TasksPage />);
    expect(await screen.findByText('Load Container A')).toBeInTheDocument();
    // Default timeframe is ALL: Future task is visible by default in backlog
    expect(screen.getByText('Future Task Next Year')).toBeInTheDocument();

    // Click Due Today to filter out future tasks
    const dueTodayBtn = screen.getByRole('button', { name: /Due Today/i });
    fireEvent.click(dueTodayBtn);
    expect(screen.queryByText('Future Task Next Year')).not.toBeInTheDocument();

    // Click Custom Range and set picker dates
    const customRangeBtn = screen.getByRole('button', { name: /Custom Range/i });
    fireEvent.click(customRangeBtn);

    const fromInput = screen.getByLabelText('Due Date From');
    const toInput = screen.getByLabelText('Due Date To');
    fireEvent.change(fromInput, { target: { value: '2029-06-01' } });
    fireEvent.change(toInput, { target: { value: '2029-06-30' } });

    expect(screen.getByText('Future Task Next Year')).toBeInTheDocument();
    expect(screen.queryByText('Load Container A')).not.toBeInTheDocument();
  });

  it('switches to Kanban board and responsively displays only columns actively checked', async () => {
    render(<TasksPage />);
    const boardBtn = await screen.findByRole('button', { name: /Board/i });
    fireEvent.click(boardBtn);

    // By default, Not Started, In Progress, and Support Required are checked
    expect(screen.getByRole('heading', { name: 'Not Started' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'In Progress' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Support Required' })).toBeInTheDocument();
    // Complete column is NOT shown when unchecked
    expect(screen.queryByRole('heading', { name: 'Complete' })).not.toBeInTheDocument();

    // Check Complete checkbox
    const completeCheckbox = screen.getByRole('checkbox', { name: /Complete/i });
    fireEvent.click(completeCheckbox);

    // Complete column now appears
    expect(screen.getByRole('heading', { name: 'Complete' })).toBeInTheDocument();
  });

  it('renders Pagination and handles page size change', async () => {
    render(<TasksPage />);
    expect(await screen.findByText('Load Container A')).toBeInTheDocument();

    const perPageSelect = screen.getByLabelText(/Tasks per page/i);
    expect(perPageSelect).toBeInTheDocument();
    fireEvent.change(perPageSelect, { target: { value: '10' } });
    expect(perPageSelect).toHaveValue('10');
  });

  it('allows filtering by assignee', async () => {
    render(<TasksPage />);
    expect(await screen.findByText('Load Container A')).toBeInTheDocument();

    const assigneeSelects = screen.getAllByDisplayValue('★ Assigned to Me');
    expect(assigneeSelects.length).toBeGreaterThanOrEqual(1);
  });

  it('persists selected viewMode (list vs board) in localStorage and loads saved viewMode', async () => {
    localStorage.setItem('team_manager_tasks_view_mode', 'board');
    render(<TasksPage />);
    expect(await screen.findByRole('heading', { name: 'Not Started' })).toBeInTheDocument();

    const listBtn = screen.getByRole('button', { name: /List/i });
    fireEvent.click(listBtn);
    expect(localStorage.getItem('team_manager_tasks_view_mode')).toBe('list');
  });

  it('does not display tasks assigned to others where user is only a notifier in Assigned to Me view', async () => {
    const defaultTasksMock = (api.get as any).getMockImplementation();
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/users/me')) {
        return Promise.resolve({ id: 'user-1', name: 'John Logistics' });
      }
      if (url.includes('/api/tasks')) {
        return Promise.resolve([
          {
            id: 'task-1',
            title: 'Load Container A',
            status: 'IN_PROGRESS',
            priority: 'HIGH',
            estimatedHours: 3,
            dueDate: new Date().toISOString(),
            assignedToId: 'user-1',
            assignedTo: { id: 'user-1', name: 'John Logistics' },
          },
          {
            id: 'task-tracked-only',
            title: 'Tracked Machine Check',
            status: 'IN_PROGRESS',
            priority: 'MEDIUM',
            estimatedHours: 2,
            dueDate: new Date().toISOString(),
            assignedToId: 'user-2',
            assignedTo: { id: 'user-2', name: 'Sarah Warehouse' },
            notifyUserId: 'user-1',
          },
        ]);
      }
      if (url.includes('/api/categories') || url.includes('/api/teams') || url.includes('/api/users')) {
        return Promise.resolve([]);
      }
      return Promise.resolve([]);
    });

    try {
      render(<TasksPage />);
      // "Load Container A" (assigned to user-1) must be displayed
      expect(await screen.findByText('Load Container A')).toBeInTheDocument();

      // "Tracked Machine Check" (assigned to user-2, where user-1 is only a notifier) must NOT be displayed
      expect(screen.queryByText('Tracked Machine Check')).not.toBeInTheDocument();
    } finally {
      if (defaultTasksMock) {
        (api.get as any).mockImplementation(defaultTasksMock);
      }
    }
  });
});
