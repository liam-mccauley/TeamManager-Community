import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import TaskCreateModal from '@/components/tasks/TaskCreateModal';
import TaskDetailPage from '@/app/(dashboard)/tasks/[id]/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'task-1' }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe('Team-Scoped Task Assignment and Reassignment UI', () => {
  const mockTeams = [
    {
      id: 'team-alpha',
      name: 'Alpha Team',
      members: [
        { user: { id: 'user-1', name: 'Alice Alpha', email: 'alice@alpha.com', role: 'STAFF' } },
        { user: { id: 'user-2', name: 'Aaron Alpha', email: 'aaron@alpha.com', role: 'STAFF' } },
      ],
      manager: { id: 'mgr-1', name: 'Mary Manager', email: 'mary@alpha.com', role: 'MANAGER' },
    },
    {
      id: 'team-beta',
      name: 'Beta Team',
      members: [
        { user: { id: 'user-3', name: 'Bob Beta', email: 'bob@beta.com', role: 'STAFF' } },
      ],
      manager: null,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('TaskCreateModal', () => {
    it('allows assigning team members using the 2-step selector scoped to team', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        return Promise.resolve([]);
      });

      render(<TaskCreateModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);

      // Wait for teams to load
      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      // Click Assign Member to open 2-step picker
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));

      const step2Select = screen.getByLabelText(/Step 2: Choose Member/i);
      expect(step2Select).toBeInTheDocument();

      const alphaOptions = Array.from(step2Select.querySelectorAll('option')).map((o) => o.textContent);
      expect(alphaOptions).toContain('Alice Alpha');
      expect(alphaOptions).toContain('Aaron Alpha');
      expect(alphaOptions).toContain('Mary Manager');
      expect(alphaOptions).not.toContain('Bob Beta');

      // Switch Step 1 to Beta Team
      const step1Select = screen.getByLabelText(/Step 1: Select Team/i);
      fireEvent.change(step1Select, { target: { value: 'team-beta' } });

      // Step 2 should now display Bob Beta
      const betaOptions = Array.from(step2Select.querySelectorAll('option')).map((o) => o.textContent);
      expect(betaOptions).toContain('Bob Beta');
      expect(betaOptions).not.toContain('Aaron Alpha');

      // Confirm Bob Beta
      fireEvent.change(step2Select, { target: { value: 'user-3' } });
      fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

      expect(screen.getByText('Bob Beta')).toBeInTheDocument();
    });

    it('submits task with correct teamId and scoped assignedToId', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (api.post as any).mockResolvedValue({ id: 'new-task-1' });

      const onSuccess = vi.fn();
      const onClose = vi.fn();

      render(<TaskCreateModal isOpen={true} onClose={onClose} onSuccess={onSuccess} />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByLabelText(/Task Title/i), {
        target: { value: 'Test Scoped Task' },
      });

      // Switch to Beta Team
      fireEvent.change(screen.getByLabelText(/^Team \*/i), {
        target: { value: 'team-beta' },
      });

      // Assign Bob Beta via 2-step selector
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
      fireEvent.change(screen.getByLabelText(/Step 2: Choose Member/i), { target: { value: 'user-3' } });
      fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

      // Click Create Task
      fireEvent.click(screen.getByRole('button', { name: /Create Task/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/api/tasks',
          expect.objectContaining({
            title: 'Test Scoped Task',
            teamId: 'team-beta',
            assignedToId: 'user-3',
          })
        );
        expect(onSuccess).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('allows setting custom Due Time and selecting Day of Week for Weekly recurrence', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (api.post as any).mockResolvedValue({ id: 'new-task-2' });

      const onSuccess = vi.fn();
      const onClose = vi.fn();

      render(<TaskCreateModal isOpen={true} onClose={onClose} onSuccess={onSuccess} />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      // Assign a member so task can be created
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
      fireEvent.change(screen.getByLabelText(/Step 2: Choose Member/i), { target: { value: 'user-1' } });
      fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

      fireEvent.change(screen.getByLabelText(/Task Title/i), {
        target: { value: 'Task With Due Time & Weekly Day' },
      });

      // Change Due Time
      const dueTimeInput = screen.getByLabelText(/Due Time \*/i);
      fireEvent.change(dueTimeInput, { target: { value: '14:30' } });

      // Change Recurrence to WEEKLY
      const recurrenceSelect = screen.getByLabelText(/Recurrence/i);
      fireEvent.change(recurrenceSelect, { target: { value: 'WEEKLY' } });

      // Recur On Day selector should now be visible
      const recurOnDaySelect = await screen.findByLabelText(/Recur On Day/i);
      expect(recurOnDaySelect).toBeInTheDocument();

      // Select Wednesday (value '3')
      fireEvent.change(recurOnDaySelect, { target: { value: '3' } });

      // Click Create Task
      fireEvent.click(screen.getByRole('button', { name: /Create Task/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/api/tasks',
          expect.objectContaining({
            title: 'Task With Due Time & Weekly Day',
            isRecurring: true,
            recurrencePattern: 'WEEKLY',
          })
        );
        expect(onSuccess).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
      });
    });
  });

  describe('TaskDetailPage Quick Reassignment', () => {
    it('scopes sidebar reassignment options to members of the task current team', async () => {
      const mockTask = {
        id: 'task-1',
        title: 'Alpha Operations Task',
        teamId: 'team-alpha',
        assignedToId: 'user-1',
        assignedTo: { id: 'user-1', name: 'Alice Alpha', email: 'alice@alpha.com' },
        team: { id: 'team-alpha', name: 'Alpha Team' },
        status: 'NOT_STARTED',
        priority: 'MEDIUM',
        dueDate: new Date().toISOString(),
        estimatedHours: 1,
      };

      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/tasks/task-1') return Promise.resolve(mockTask);
        if (url === '/api/tasks/task-1/comments') return Promise.resolve([]);
        if (url === '/api/tasks/task-1/attachments') return Promise.resolve([]);
        if (url === '/api/tasks/task-1/audit') return Promise.resolve([]);
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve({ id: 'user-1', role: 'STAFF', canReallocateTasks: true });
        return Promise.resolve([]);
      });

      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Alpha Operations Task')).toBeInTheDocument();
      });

      const reassignSelect = screen.getByLabelText(/Reassign To/i);
      const reassignOptions = Array.from(reassignSelect.querySelectorAll('option')).map((o) => o.textContent);

      // Should contain Aaron Alpha and Mary Manager (members of Alpha Team other than Alice)
      expect(reassignOptions).toContain('Aaron Alpha');
      expect(reassignOptions).toContain('Mary Manager');
      // Should NOT contain Bob Beta (from Beta Team)
      expect(reassignOptions).not.toContain('Bob Beta');
    });
  });
});
