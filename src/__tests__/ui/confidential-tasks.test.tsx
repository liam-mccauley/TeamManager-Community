import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { maskConfidentialTask, maskConfidentialTasks } from '@/lib/task-privacy';
import TaskCard from '@/components/tasks/TaskCard';
import TaskCreateModal from '@/components/tasks/TaskCreateModal';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/teams')) {
        return Promise.resolve([
          {
            id: 'team-1',
            name: 'Operations Team',
            members: [{ user: { id: 'u1', name: 'Alice Dispatcher', email: 'alice@example.com', role: 'STAFF' } }],
          },
        ]);
      }
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/processes')) return Promise.resolve([]);
      if (url.includes('/api/users/me')) return Promise.resolve({ id: 'user-alice', role: 'MANAGER', canMarkConfidential: true });
      return Promise.resolve([]);
    }),
    post: vi.fn().mockResolvedValue({ id: 'task-new-1' }),
  },
}));

describe('Confidential Tasks Privacy Feature', () => {
  describe('Privacy Masking Utility (maskConfidentialTask)', () => {
    const rawConfidentialTask = {
      id: 't-conf-1',
      title: 'Secret Board Meeting Prep',
      description: 'Review quarterly acquisition deck',
      dueDate: '2026-09-15T10:00:00.000Z',
      estimatedHours: 2.5,
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      assignedToId: 'user-alice',
      isConfidential: true,
      comments: [{ id: 'c1', content: 'Top secret comment' }],
      attachments: [{ id: 'a1', fileName: 'deck.pdf' }],
    };

    it('masks title, description, comments, and attachments for other users while preserving duration and date', () => {
      const masked = maskConfidentialTask(rawConfidentialTask, 'user-bob');
      expect(masked?.title).toBe('Confidential Task');
      expect(masked?.description).toBeNull();
      expect(masked?.comments).toEqual([]);
      expect(masked?.attachments).toEqual([]);
      // Preserves timeline & metrics
      expect(masked?.dueDate).toBe('2026-09-15T10:00:00.000Z');
      expect(masked?.estimatedHours).toBe(2.5);
      expect(masked?.status).toBe('IN_PROGRESS');
      expect(masked?.priority).toBe('HIGH');
      expect(masked?.assignedToId).toBe('user-alice');
      expect(masked?.isConfidential).toBe(true);
    });

    it('preserves full task name and details for the allocated assignee', () => {
      const unmasked = maskConfidentialTask(rawConfidentialTask, 'user-alice');
      expect(unmasked?.title).toBe('Secret Board Meeting Prep');
      expect(unmasked?.description).toBe('Review quarterly acquisition deck');
      expect(unmasked?.comments?.length).toBe(1);
      expect(unmasked?.attachments?.length).toBe(1);
    });

    it('does not mask non-confidential tasks', () => {
      const publicTask = {
        id: 't-pub-1',
        title: 'Public Restocking',
        description: 'Restock supply shelves',
        assignedToId: 'user-alice',
        isConfidential: false,
      };
      const result = maskConfidentialTask(publicTask, 'user-bob');
      expect(result?.title).toBe('Public Restocking');
      expect(result?.description).toBe('Restock supply shelves');
    });

    it('batch masks an array of tasks with maskConfidentialTasks', () => {
      const tasks = [
        rawConfidentialTask,
        { id: 't2', title: 'Normal Task', assignedToId: 'user-alice', isConfidential: false },
      ];
      const batchResult = maskConfidentialTasks(tasks, 'user-bob');
      expect(batchResult[0].title).toBe('Confidential Task');
      expect(batchResult[1].title).toBe('Normal Task');
    });
  });

  describe('TaskCreateModal Confidential Toggle', () => {
    it('renders Mark as Confidential checkbox and submits with isConfidential: true', async () => {
      const { api } = await import('@/lib/api');
      const handleSuccess = vi.fn();
      const handleClose = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onSuccess={handleSuccess}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Operations Team')).toBeInTheDocument();
      });

      // Assign member via 2-step selector
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
      fireEvent.change(screen.getByLabelText(/Step 2: Choose Member/i), { target: { value: 'u1' } });
      fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

      // Fill in title
      const titleInput = screen.getByLabelText(/Task Title/i);
      fireEvent.change(titleInput, { target: { value: 'Confidential Audit' } });

      // Check Mark as Confidential
      const confidentialCheckbox = screen.getByRole('checkbox', { name: /Mark as Confidential/i });
      expect(confidentialCheckbox).toBeInTheDocument();
      expect(confidentialCheckbox).not.toBeChecked();

      fireEvent.click(confidentialCheckbox);
      expect(confidentialCheckbox).toBeChecked();

      // Submit form
      const submitBtn = await screen.findByRole('button', { name: /Create Task/i });
      fireEvent.click(submitBtn);

      expect(api.post).toHaveBeenCalledWith(
        '/api/tasks',
        expect.objectContaining({
          title: 'Confidential Audit',
          isConfidential: true,
        })
      );
    });
  });

  describe('TaskCard Component with Confidential Indicator', () => {
    it('renders task card with lock icon for confidential task', () => {
      const task = {
        id: 't-card-1',
        title: 'Confidential Task',
        status: 'IN_PROGRESS',
        priority: 'MEDIUM',
        dueDate: '2026-10-01T12:00:00Z',
        estimatedHours: 1.5,
        isConfidential: true,
      };

      const { container } = render(<TaskCard task={task} />);
      expect(screen.getByText('Confidential Task')).toBeInTheDocument();
      // Check for lock icon in SVG
      const lockIcon = container.querySelector('.lucide-lock');
      expect(lockIcon).toBeInTheDocument();
    });
  });
});
