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
  },
}));

describe('Employee Tasks Multi-Select and Batch Status Update UI', () => {
  const mockTasks = [
    {
      id: 'task-1',
      title: 'Load Container Alpha',
      status: 'NOT_STARTED',
      priority: 'HIGH',
      estimatedHours: 2,
      dueDate: new Date().toISOString(),
      assignedTo: { id: 'user-1', name: 'John Doe' },
      team: { id: 'team-1', name: 'Shipping' },
    },
    {
      id: 'task-2',
      title: 'Inspect Pallet Freight',
      status: 'NOT_STARTED',
      priority: 'MEDIUM',
      estimatedHours: 1.5,
      dueDate: new Date().toISOString(),
      assignedTo: { id: 'user-1', name: 'John Doe' },
      team: { id: 'team-1', name: 'Shipping' },
    },
    {
      id: 'task-3',
      title: 'Safety Compliance Check',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      estimatedHours: 1,
      dueDate: new Date().toISOString(),
      assignedTo: { id: 'user-2', name: 'Sarah Connor' },
      team: { id: 'team-1', name: 'Shipping' },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/tasks')) return Promise.resolve(mockTasks);
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/teams')) return Promise.resolve([]);
      if (url.includes('/api/users/me')) return Promise.resolve({ id: 'user-1', name: 'John Doe' });
      if (url.includes('/api/users')) return Promise.resolve([]);
      return Promise.resolve([]);
    });
    (api.patch as any).mockResolvedValue({ success: true, updatedCount: 2 });
  });

  it('renders selection checkboxes and shows batch action toolbar when tasks are checked', async () => {
    render(<TasksPage />);

    expect(await screen.findByText('Load Container Alpha')).toBeInTheDocument();

    // Checkboxes should exist for each task and in the header
    const selectAllCheckbox = screen.getByLabelText(/Select all tasks/i);
    expect(selectAllCheckbox).toBeInTheDocument();

    const rowCheckboxes = screen.getAllByRole('checkbox', { name: /Select task/i });
    expect(rowCheckboxes.length).toBe(3);

    // Initially batch bar should not be visible
    expect(screen.queryByText(/tasks selected/i)).not.toBeInTheDocument();

    // Select first two tasks
    fireEvent.click(rowCheckboxes[0]);
    fireEvent.click(rowCheckboxes[1]);

    // Batch toolbar should appear indicating 2 tasks selected
    expect(await screen.findByText(/2 tasks selected/i)).toBeInTheDocument();
  });

  it('applies batch status change en masse and refreshes task list', async () => {
    render(<TasksPage />);

    expect(await screen.findByText('Load Container Alpha')).toBeInTheDocument();

    const rowCheckboxes = screen.getAllByRole('checkbox', { name: /Select task/i });
    fireEvent.click(rowCheckboxes[0]);
    fireEvent.click(rowCheckboxes[1]);

    expect(await screen.findByText(/2 tasks selected/i)).toBeInTheDocument();

    // Select "Complete" in the floating dock's batch status radio group
    screen.getByRole('radiogroup', { name: /Batch status action/i });
    fireEvent.click(screen.getByRole('radio', { name: 'Complete' }));

    // Click Apply button
    const applyBtn = screen.getByRole('button', { name: /Apply Status|Update Status/i });
    fireEvent.click(applyBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/bulk-status', {
        taskIds: ['task-1', 'task-2'],
        status: 'COMPLETE',
      });
    });

    // Selection bar should clear after applying
    await waitFor(() => {
      expect(screen.queryByText(/2 tasks selected/i)).not.toBeInTheDocument();
    });
  });

  it('selects all tasks on page when clicking the master header checkbox', async () => {
    render(<TasksPage />);

    expect(await screen.findByText('Load Container Alpha')).toBeInTheDocument();

    const selectAllCheckbox = screen.getByLabelText(/Select all tasks/i);
    fireEvent.click(selectAllCheckbox);

    // All 3 tasks should be selected
    expect(await screen.findByText(/3 tasks selected/i)).toBeInTheDocument();

    // Clicking again should deselect all
    fireEvent.click(selectAllCheckbox);
    expect(screen.queryByText(/3 tasks selected/i)).not.toBeInTheDocument();
  });
});
