import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskCreateModal from '@/components/tasks/TaskCreateModal';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe('Task Status Tracking UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/teams')) {
        return Promise.resolve([
          {
            id: 'team-1',
            name: 'Operations Team',
            members: [
              { user: { id: 'u1', name: 'Alice Dispatcher', email: 'alice@example.com', role: 'STAFF' } },
              { user: { id: 'u2', name: 'Bob Logistics', email: 'bob@example.com', role: 'STAFF' } },
            ],
            manager: { id: 'm1', name: 'Carol Manager', email: 'carol@example.com', role: 'MANAGER' },
          },
        ]);
      }
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/processes')) return Promise.resolve([]);
      return Promise.resolve([]);
    });

    (api.post as any).mockResolvedValue({ id: 'new-task-123' });
  });

  it('renders "Track Status & Notify User" checkbox in TaskCreateModal', async () => {
    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    expect(screen.getByText('Track Status & Notify User')).toBeInTheDocument();
    const checkbox = screen.getByRole('checkbox', { name: /Track Status & Notify User/i });
    expect(checkbox).not.toBeChecked();

    // Dropdown should not be visible before checking
    expect(screen.queryByLabelText(/Notify on Status Change/i)).not.toBeInTheDocument();
  });

  it('reveals the notify user select dropdown when checkbox is checked and populates members', async () => {
    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getAllByText('Operations Team').length).toBeGreaterThanOrEqual(1);
    });

    const checkbox = screen.getByRole('checkbox', { name: /Track Status & Notify User/i });
    fireEvent.click(checkbox);

    expect(checkbox).toBeChecked();
    const select = screen.getByLabelText(/Notify on Status Change/i);
    expect(select).toBeInTheDocument();

    // Verify team members & manager are present as options in the notify select
    expect(select).toHaveTextContent('Alice Dispatcher');
    expect(select).toHaveTextContent('Bob Logistics');
    expect(select).toHaveTextContent('Carol Manager');
  });

  it('submits notifyUserId when tracking is enabled', async () => {
    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getAllByText('Operations Team').length).toBeGreaterThanOrEqual(1);
    });

    // Assign member
    fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
    fireEvent.change(screen.getByLabelText(/Step 2: Choose Member/i), { target: { value: 'u1' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

    // Enter title
    const titleInput = screen.getByLabelText(/Task Title \*/i);
    fireEvent.change(titleInput, { target: { value: 'Tracked Maintenance Task' } });

    // Enable notify checkbox
    const checkbox = screen.getByRole('checkbox', { name: /Track Status & Notify User/i });
    fireEvent.click(checkbox);

    // Select Bob Logistics
    const select = screen.getByLabelText(/Notify on Status Change/i);
    fireEvent.change(select, { target: { value: 'u2' } });

    // Submit form
    const submitBtn = screen.getByRole('button', { name: /Create Task/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/api/tasks',
        expect.objectContaining({
          title: 'Tracked Maintenance Task',
          notifyUserId: 'u2',
        })
      );
    });
  });

  it('sends null notifyUserId when checkbox is not enabled', async () => {
    render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getAllByText('Operations Team').length).toBeGreaterThanOrEqual(1);
    });

    // Assign member
    fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
    fireEvent.change(screen.getByLabelText(/Step 2: Choose Member/i), { target: { value: 'u1' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

    const titleInput = screen.getByLabelText(/Task Title \*/i);
    fireEvent.change(titleInput, { target: { value: 'Untracked Task' } });

    const submitBtn = screen.getByRole('button', { name: /Create Task/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/api/tasks',
        expect.objectContaining({
          title: 'Untracked Task',
          notifyUserId: null,
        })
      );
    });
  });
});
