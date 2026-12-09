import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskCard from '@/components/tasks/TaskCard';
import TaskDetailPage from '@/app/(dashboard)/tasks/[id]/page';
import { api } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'task-101' }),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Task Dependencies UI', () => {
  describe('TaskCard Blocked Badge', () => {
    it('renders "Blocked" badge on TaskCard when incomplete prerequisites exist', () => {
      const task = {
        id: 'task-1',
        title: 'Assemble Subsystem',
        status: 'NOT_STARTED',
        priority: 'HIGH',
        dueDate: '2026-10-15T12:00:00.000Z',
        estimatedHours: 2,
        blockedBy: [
          { dependsOn: { id: 'task-0', status: 'IN_PROGRESS' } },
        ],
      };

      render(<TaskCard task={task} />);
      expect(screen.getByText('Blocked')).toBeInTheDocument();
    });

    it('does NOT render "Blocked" badge if task is already COMPLETE', () => {
      const task = {
        id: 'task-1',
        title: 'Assemble Subsystem',
        status: 'COMPLETE',
        priority: 'HIGH',
        dueDate: '2026-10-15T12:00:00.000Z',
        estimatedHours: 2,
        blockedBy: [
          { dependsOn: { id: 'task-0', status: 'IN_PROGRESS' } },
        ],
      };

      render(<TaskCard task={task} />);
      expect(screen.queryByText('Blocked')).not.toBeInTheDocument();
    });

    it('does NOT render "Blocked" badge if all prerequisites are COMPLETE', () => {
      const task = {
        id: 'task-1',
        title: 'Assemble Subsystem',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-10-15T12:00:00.000Z',
        estimatedHours: 2,
        blockedBy: [
          { dependsOn: { id: 'task-0', status: 'COMPLETE' } },
        ],
      };

      render(<TaskCard task={task} />);
      expect(screen.queryByText('Blocked')).not.toBeInTheDocument();
    });
  });

  describe('TaskDetailPage Dependencies Tab & 2-Step Modal', () => {
    const mockTask = {
      id: 'task-101',
      title: 'Assemble Final Product',
      description: 'Full assembly workflow',
      status: 'NOT_STARTED',
      priority: 'HIGH',
      dueDate: '2026-10-15T12:00:00.000Z',
      estimatedHours: 3,
      teamId: 'team-ops',
      companyId: 'company-1',
      team: { id: 'team-ops', name: 'Operations' },
      assignedTo: { id: 'u1', name: 'Alice Dispatcher' },
      assignedToId: 'u1',
      createdById: 'u1',
    };

    const mockDependencies = {
      blockedBy: [
        {
          id: 'dep-1',
          taskId: 'task-101',
          dependsOnId: 'task-pre-1',
          dependsOn: {
            id: 'task-pre-1',
            title: 'Solder Motherboard',
            status: 'IN_PROGRESS',
            dueDate: '2026-10-14T10:00:00.000Z',
            team: { id: 'team-ops', name: 'Operations' },
            assignedTo: { id: 'u2', name: 'Bob Logistics' },
          },
        },
      ],
      blocking: [
        {
          id: 'dep-2',
          taskId: 'task-down-1',
          dependsOnId: 'task-101',
          task: {
            id: 'task-down-1',
            title: 'Package For Shipping',
            status: 'NOT_STARTED',
            dueDate: '2026-10-16T10:00:00.000Z',
            team: { id: 'team-shipping', name: 'Shipping' },
            assignedTo: { id: 'u3', name: 'Charlie Staff' },
          },
        },
      ],
    };

    beforeEach(() => {
      vi.clearAllMocks();
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/tasks/task-101') return Promise.resolve(mockTask);
        if (url === '/api/tasks/task-101/comments') return Promise.resolve([]);
        if (url === '/api/tasks/task-101/attachments') return Promise.resolve([]);
        if (url === '/api/tasks/task-101/dependencies') return Promise.resolve(mockDependencies);
        if (url === '/api/tasks/task-101/audit') return Promise.resolve([]);
        if (url === '/api/users') return Promise.resolve([]);
        if (url === '/api/teams') {
          return Promise.resolve([
            { id: 'team-ops', name: 'Operations', members: [] },
            { id: 'team-shipping', name: 'Shipping', members: [] },
          ]);
        }
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve({ id: 'u1', name: 'Alice Dispatcher', role: 'MANAGER' });
        if (url.includes('/api/tasks?teamId=')) {
          return Promise.resolve([
            {
              id: 'task-candidate-1',
              title: 'Quality Assurance Check',
              status: 'NOT_STARTED',
              dueDate: '2026-10-14T09:00:00.000Z',
              assignedTo: { id: 'u2', name: 'Bob Logistics' },
              assignedToId: 'u2',
              isConfidential: false,
            },
          ]);
        }
        return Promise.resolve([]);
      });
    });

    it('renders Dependencies tab and lists prerequisites and downstream tasks', async () => {
      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Assemble Final Product')).toBeInTheDocument();
      });

      // Switch to Dependencies tab
      const dependenciesTabButton = screen.getByRole('button', { name: /Dependencies/i });
      expect(dependenciesTabButton).toBeInTheDocument();
      fireEvent.click(dependenciesTabButton);

      // Verify prerequisite is displayed
      expect(screen.getByText('Solder Motherboard')).toBeInTheDocument();
      expect(screen.getByText('Blocked By (Prerequisites)')).toBeInTheDocument();

      // Verify downstream task is displayed
      expect(screen.getByText('Package For Shipping')).toBeInTheDocument();
      expect(screen.getByText('Blocking (Downstream Tasks)')).toBeInTheDocument();

      // Verify header Blocked badge
      expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0);
    });

    it('opens 2-step modal on "Add Prerequisite" click and advances from team selection to tasks', async () => {
      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Assemble Final Product')).toBeInTheDocument();
      });

      const dependenciesTabButton = screen.getByRole('button', { name: /Dependencies/i });
      fireEvent.click(dependenciesTabButton);

      const addPrereqButton = screen.getByRole('button', { name: /Add Prerequisite/i });
      fireEvent.click(addPrereqButton);

      // Verify modal is open at Step 1
      expect(screen.getByText('Add Task Prerequisite')).toBeInTheDocument();
      expect(screen.getByText('1. Select Team')).toBeInTheDocument();

      // Advance to Step 2
      const continueButton = screen.getByRole('button', { name: /Continue to Tasks/i });
      fireEvent.click(continueButton);

      // Verify candidate task from team is loaded in Step 2
      await waitFor(() => {
        expect(screen.getByText('Quality Assurance Check')).toBeInTheDocument();
      });
    });
  });
});
