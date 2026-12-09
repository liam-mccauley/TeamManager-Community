import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import Drawer from '@/components/ui/Drawer';
import TaskDrawer from '@/components/tasks/TaskDrawer';
import TaskCard from '@/components/tasks/TaskCard';
import TasksPage from '@/app/(dashboard)/tasks/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/users/me')) return Promise.resolve({ id: 'u1', name: 'Liam', role: 'COMPANY_ADMIN' });
      if (url.includes('/api/tasks')) {
        return Promise.resolve([
          {
            id: 'task-1',
            title: 'Deploy Production Cluster',
            status: 'IN_PROGRESS',
            priority: 'HIGH',
            dueDate: new Date().toISOString(),
            estimatedHours: 2,
            assignedTo: { id: 'u1', name: 'Liam' },
            team: { id: 't1', name: 'DevOps' },
          },
        ]);
      }
      return Promise.resolve([]);
    }),
    patch: vi.fn().mockResolvedValue({}),
    post: vi.fn().mockResolvedValue({}),
  },
}));

describe('Phase 3: Slide-Over Task Drawer', () => {
  describe('Drawer UI Primitive', () => {
    it('does not render when isOpen is false', () => {
      render(
        <Drawer isOpen={false} onClose={vi.fn()} title="Task Details">
          <p>Drawer Content</p>
        </Drawer>
      );
      expect(screen.queryByText('Task Details')).not.toBeInTheDocument();
      expect(screen.queryByText('Drawer Content')).not.toBeInTheDocument();
    });

    it('renders right-anchored slide-over panel when isOpen is true', () => {
      render(
        <Drawer isOpen={true} onClose={vi.fn()} title="Task Details">
          <p>Drawer Content</p>
        </Drawer>
      );
      expect(screen.getByText('Task Details')).toBeInTheDocument();
      expect(screen.getByText('Drawer Content')).toBeInTheDocument();

      const panel = screen.getByText('Task Details').closest('aside') || screen.getByText('Task Details').closest('div[role="dialog"]');
      expect(panel).toBeInTheDocument();
      expect(panel?.className).toContain('right-0');
    });

    it('dismisses when close button is clicked', () => {
      const handleClose = vi.fn();
      render(
        <Drawer isOpen={true} onClose={handleClose} title="Task Details">
          <p>Drawer Content</p>
        </Drawer>
      );
      const closeBtn = screen.getByRole('button', { name: /close/i });
      fireEvent.click(closeBtn);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('dismisses when Escape key is pressed', () => {
      const handleClose = vi.fn();
      render(
        <Drawer isOpen={true} onClose={handleClose} title="Task Details">
          <p>Drawer Content</p>
        </Drawer>
      );
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('dismisses when backdrop is clicked', () => {
      const handleClose = vi.fn();
      render(
        <Drawer isOpen={true} onClose={handleClose} title="Task Details">
          <p>Drawer Content</p>
        </Drawer>
      );
      const backdrop = screen.getByTestId('drawer-backdrop');
      fireEvent.click(backdrop);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('TaskDrawer Integration', () => {
    it('renders TaskDrawer in create mode with title and form fields', () => {
      render(
        <TaskDrawer
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
        />
      );
      expect(screen.getByText(/Create New Task/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Task Title/i)).toBeInTheDocument();
    });

    it('renders TaskDrawer in edit mode with Edit Task title and prefilled values', () => {
      const initialTask = {
        id: 'task-99',
        title: 'Urgent System Migration',
        description: 'Upgrade cluster nodes',
        priority: 'URGENT',
        dueDate: '2026-10-20T12:00:00.000Z',
        estimatedHours: 2,
        teamId: 'team-1',
        team: { id: 'team-1', name: 'DevOps' },
      };

      render(
        <TaskDrawer
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="edit"
          initialTask={initialTask as any}
        />
      );

      expect(screen.getByText(/Edit Task/i)).toBeInTheDocument();
      expect(screen.getByDisplayValue('Urgent System Migration')).toBeInTheDocument();
    });

    it('renders Quick Edit button on TaskCard when onEdit prop is provided and calls onEdit without navigating', () => {
      const onEdit = vi.fn();
      const mockTask = {
        id: 'task-1',
        title: 'Deploy Production Cluster',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: new Date().toISOString(),
        estimatedHours: 2,
      };

      render(<TaskCard task={mockTask as any} onEdit={onEdit} />);
      const editBtn = screen.getByTestId('quick-edit-task-task-1');
      const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      editBtn.dispatchEvent(clickEvent);

      expect(clickEvent.defaultPrevented).toBe(true);
      expect(onEdit).toHaveBeenCalledWith(mockTask);
    });

    it('opens TaskDrawer side-by-side on TasksPage when clicking a task Quick Edit button while preserving the table', async () => {
      render(<TasksPage />);
      expect(await screen.findByText('Deploy Production Cluster')).toBeInTheDocument();

      const editBtn = screen.getByTestId('quick-edit-task-task-1');
      fireEvent.click(editBtn);

      expect(await screen.findByText(/Edit Task/i)).toBeInTheDocument();
      expect(screen.getByDisplayValue('Deploy Production Cluster')).toBeInTheDocument();
      // Background task table row remains mounted
      expect(screen.getByText('Deploy Production Cluster')).toBeInTheDocument();
    });
  });
});
