import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskDetailPage from '@/app/(dashboard)/tasks/[id]/page';
import { api } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'task-100' }),
  useRouter: () => ({
    back: vi.fn(),
    push: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Edit Task Repeat Frequency UI', () => {
  const mockTask = {
    id: 'task-100',
    title: 'Bi-Weekly Warehouse Sync',
    description: 'Check stock levels',
    dueDate: '2026-10-15T14:00:00.000Z',
    estimatedHours: 1,
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    teamId: 'team-1',
    assignedToId: 'u1',
    isRecurring: true,
    recurrencePattern: 'DAILY_MF',
    isConfidential: false,
    team: { id: 'team-1', name: 'Operations Team' },
    assignedTo: { id: 'u1', name: 'Alice Dispatcher', email: 'alice@example.com' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/tasks/task-100') return Promise.resolve(mockTask);
      if (url.includes('/comments')) return Promise.resolve([]);
      if (url.includes('/attachments')) return Promise.resolve([]);
      if (url.includes('/audit')) return Promise.resolve([]);
      if (url === '/api/users') return Promise.resolve([{ id: 'u1', name: 'Alice Dispatcher' }]);
      if (url === '/api/teams') {
        return Promise.resolve([
          {
            id: 'team-1',
            name: 'Operations Team',
            members: [{ user: { id: 'u1', name: 'Alice Dispatcher' } }],
          },
        ]);
      }
      if (url === '/api/categories') return Promise.resolve([]);
      if (url === '/api/processes') return Promise.resolve([]);
      if (url === '/api/users/me') return Promise.resolve({ id: 'u1', name: 'Alice Dispatcher', role: 'MANAGER' });
      return Promise.resolve([]);
    });

    (api.patch as any).mockResolvedValue({ ...mockTask, recurrencePattern: 'WEEKLY' });
  });

  it('renders recurrence badge in task detail header for recurring tasks', async () => {
    render(<TaskDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Bi-Weekly Warehouse Sync')).toBeInTheDocument();
    });

    expect(screen.getByText('Daily (Mon-Fri)')).toBeInTheDocument();
  });

  it('opens edit modal and populates current recurrence frequency', async () => {
    render(<TaskDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Bi-Weekly Warehouse Sync')).toBeInTheDocument();
    });

    const editBtn = screen.getByRole('button', { name: /Edit Details/i });
    fireEvent.click(editBtn);

    const recurrenceSelect = screen.getByLabelText(/Repeat Frequency/i);
    expect(recurrenceSelect).toBeInTheDocument();
    expect(recurrenceSelect).toHaveValue('DAILY_MF');

    // Recur On Day should NOT be visible when pattern is DAILY_MF
    expect(screen.queryByLabelText(/Recur On Day/i)).not.toBeInTheDocument();
  });

  it('reveals Recur On Day dropdown when Weekly is selected and submits updated pattern', async () => {
    render(<TaskDetailPage />);

    await waitFor(() => {
      expect(screen.getByText('Bi-Weekly Warehouse Sync')).toBeInTheDocument();
    });

    const editBtn = screen.getByRole('button', { name: /Edit Details/i });
    fireEvent.click(editBtn);

    const recurrenceSelect = screen.getByLabelText(/Repeat Frequency/i);
    fireEvent.change(recurrenceSelect, { target: { value: 'WEEKLY' } });

    // Recur on day should now be visible
    expect(screen.getByLabelText(/Recur On Day/i)).toBeInTheDocument();

    // Save changes
    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        '/api/tasks/task-100',
        expect.objectContaining({
          recurrencePattern: 'WEEKLY',
        })
      );
    });
  });
});
