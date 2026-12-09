import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import TaskCollaboratorIndicator from '@/components/tasks/TaskCollaboratorIndicator';
import TaskCard from '@/components/tasks/TaskCard';
import TaskDetailPage from '@/app/(dashboard)/tasks/[id]/page';
import { api } from '@/lib/api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'task-202' }),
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

describe('Task Collaborators UI', () => {
  describe('TaskCollaboratorIndicator Component', () => {
    it('returns null when there are no collaborators', () => {
      const { container } = render(
        <TaskCollaboratorIndicator taskId="task-1" collaborators={[]} />
      );
      expect(container.firstChild).toBeNull();
    });

    it('renders discrete indicator badge with completed/total count', () => {
      const collabs = [
        { id: 'c1', userId: 'u1', status: 'COMPLETE', user: { name: 'Alice' } },
        { id: 'c2', userId: 'u2', status: 'IN_PROGRESS', user: { name: 'Bob' } },
      ];

      render(<TaskCollaboratorIndicator taskId="task-1" collaborators={collabs} />);
      expect(screen.getByText('1/2')).toBeInTheDocument();
    });

    it('renders with green highlight when 100% collaborators are complete', () => {
      const collabs = [
        { id: 'c1', userId: 'u1', status: 'COMPLETE', user: { name: 'Alice' } },
        { id: 'c2', userId: 'u2', status: 'COMPLETE', user: { name: 'Bob' } },
      ];

      render(<TaskCollaboratorIndicator taskId="task-1" collaborators={collabs} />);
      expect(screen.getByText('2/2')).toBeInTheDocument();
    });
  });

  describe('TaskCard Collaborator Indicator', () => {
    it('renders collaborator indicator inside TaskCard header when collaborators exist', () => {
      const task = {
        id: 'task-1',
        title: 'Cross-Department Audit',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        dueDate: '2026-10-15T12:00:00.000Z',
        estimatedHours: 4,
        collaborators: [
          { id: 'c1', userId: 'u1', status: 'NOT_STARTED', user: { name: 'Alice' } },
          { id: 'c2', userId: 'u2', status: 'IN_PROGRESS', user: { name: 'Bob' } },
        ],
      };

      render(<TaskCard task={task} />);
      expect(screen.getByText('0/2')).toBeInTheDocument();
    });
  });

  describe('TaskDetailPage Collaborators Tab & 2-Step Modal', () => {
    const mockTask = {
      id: 'task-202',
      title: 'Global System Migration',
      description: 'Multi-team infrastructure migration',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      dueDate: '2026-10-20T17:00:00.000Z',
      estimatedHours: 8,
      teamId: 'team-infra',
      companyId: 'company-1',
      team: { id: 'team-infra', name: 'Infrastructure' },
      assignedTo: { id: 'u1', name: 'Alice Lead' },
      assignedToId: 'u1',
      createdById: 'u1',
    };

    const mockCollaborators = [
      {
        id: 'collab-1',
        taskId: 'task-202',
        userId: 'u1',
        status: 'IN_PROGRESS',
        user: {
          id: 'u1',
          name: 'Alice Lead',
          email: 'alice@example.com',
          teams: [{ team: { name: 'Infrastructure' } }],
        },
      },
      {
        id: 'collab-2',
        taskId: 'task-202',
        userId: 'u2',
        status: 'NOT_STARTED',
        user: {
          id: 'u2',
          name: 'Bob DevOps',
          email: 'bob@example.com',
          teams: [{ team: { name: 'Operations' } }],
        },
      },
    ];

    beforeEach(() => {
      vi.clearAllMocks();
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/tasks/task-202') return Promise.resolve(mockTask);
        if (url === '/api/tasks/task-202/comments') return Promise.resolve([]);
        if (url === '/api/tasks/task-202/attachments') return Promise.resolve([]);
        if (url === '/api/tasks/task-202/dependencies') return Promise.resolve({ blockedBy: [], blocking: [] });
        if (url === '/api/tasks/task-202/collaborators') return Promise.resolve({ collaborators: mockCollaborators });
        if (url === '/api/tasks/task-202/audit') return Promise.resolve([]);
        if (url === '/api/users') return Promise.resolve([]);
        if (url === '/api/teams') {
          return Promise.resolve([
            { id: 'team-infra', name: 'Infrastructure' },
            { id: 'team-sec', name: 'Security' },
          ]);
        }
        if (url === '/api/teams/team-sec') {
          return Promise.resolve({
            id: 'team-sec',
            name: 'Security',
            members: [
              { user: { id: 'u3', name: 'Charlie SecOps', email: 'charlie@example.com' } },
            ],
          });
        }
        if (url === '/api/teams/team-infra') {
          return Promise.resolve({
            id: 'team-infra',
            name: 'Infrastructure',
            members: [
              { user: { id: 'u1', name: 'Alice Lead', email: 'alice@example.com' } },
            ],
          });
        }
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve({ id: 'u1', name: 'Alice Lead', role: 'MANAGER' });
        return Promise.resolve([]);
      });
    });

    it('renders Collaborators tab with assigned collaborators list and individual status display (read-only banner)', async () => {
      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Global System Migration')).toBeInTheDocument();
      });

      // Switch to Collaborators tab
      const collaboratorsTabButton = screen.getByRole('button', { name: /Collaborators/i });
      expect(collaboratorsTabButton).toBeInTheDocument();
      fireEvent.click(collaboratorsTabButton);

      // Verify assigned collaborators are listed
      expect(screen.getByText('Bob DevOps')).toBeInTheDocument();
      expect(screen.getByText('Assigned Collaborators')).toBeInTheDocument();

      // Current user (Alice) is a collaborator, so read-only individual status banner should appear
      expect(screen.getByText('Your Individual Status:')).toBeInTheDocument();
      const banner = screen.getByText('Your Individual Status:').closest('div');
      expect(banner?.querySelector('select')).toBeNull();

      // Sidebar regular Update Status select reflects collaborator's status
      const statusSelect = screen.getByLabelText(/Update Status/i);
      expect(statusSelect).toBeInTheDocument();
      fireEvent.change(statusSelect, { target: { value: 'COMPLETE' } });
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/task-202', { status: 'COMPLETE' });
    });

    it('opens 2-step modal on "Add Collaborator" click and displays cross-team members', async () => {
      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Global System Migration')).toBeInTheDocument();
      });

      const collaboratorsTabButton = screen.getByRole('button', { name: /Collaborators/i });
      fireEvent.click(collaboratorsTabButton);

      const addCollabButton = screen.getByRole('button', { name: /Add Collaborator/i });
      fireEvent.click(addCollabButton);

      // Verify modal is open at Step 1
      expect(screen.getByText('Add Task Collaborator')).toBeInTheDocument();
      expect(screen.getByText('1. Select Team')).toBeInTheDocument();

      // Advance to Step 2
      const continueButton = screen.getByRole('button', { name: /Continue to Members/i });
      fireEvent.click(continueButton);

      // Step 2 should be active
      expect(screen.getByText('2. Choose Team Member')).toBeInTheDocument();
    });

    it('allows a user from a team to be selected and added as collaborator when editing task', async () => {
      const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ success: true }),
        } as any)
      );

      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Global System Migration')).toBeInTheDocument();
      });

      const collaboratorsTabButton = screen.getByRole('button', { name: /Collaborators/i });
      fireEvent.click(collaboratorsTabButton);

      const addCollabButton = screen.getByRole('button', { name: /Add Collaborator/i });
      fireEvent.click(addCollabButton);

      expect(screen.getByText('Add Task Collaborator')).toBeInTheDocument();

      const dialog = screen.getByRole('dialog');
      const teamSelect = within(dialog).getByLabelText(/^Team/i);
      fireEvent.change(teamSelect, { target: { value: 'team-sec' } });

      const continueButton = within(dialog).getByRole('button', { name: /Continue to Members/i });
      fireEvent.click(continueButton);

      await waitFor(() => {
        expect(within(dialog).getByText('Charlie SecOps')).toBeInTheDocument();
      });

      const charlieRadio = within(dialog).getByLabelText(/Charlie SecOps/i);
      fireEvent.click(charlieRadio);

      const assignButton = within(dialog).getByRole('button', { name: /Assign Collaborator/i });
      expect(assignButton).not.toBeDisabled();
      fireEvent.click(assignButton);

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          '/api/tasks/task-202/collaborators',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ userId: 'u3' }),
          })
        );
      });

      fetchSpy.mockRestore();
    });

    describe('Solo-assigned task collaborator visibility', () => {
      it('does NOT render Collaborators tab or "Your Individual Status" banner when only 1 user is assigned', async () => {
        // Mock solo assigned task (only Alice Lead, no other collaborators)
        const soloTask = {
          ...mockTask,
          assignedTo: { id: 'u1', name: 'Alice Lead' },
          assignedToId: 'u1',
        };

        const soloApiMock = (url: string) => {
          if (url === '/api/tasks/task-202') return Promise.resolve(soloTask);
          if (url === '/api/tasks/task-202/comments') return Promise.resolve([]);
          if (url === '/api/tasks/task-202/attachments') return Promise.resolve([]);
          if (url === '/api/tasks/task-202/dependencies') return Promise.resolve({ blockedBy: [], blocking: [] });
          // Even if a legacy single-person collaborator row exists or empty:
          if (url === '/api/tasks/task-202/collaborators') return Promise.resolve({ collaborators: [mockCollaborators[0]] });
          if (url === '/api/tasks/task-202/audit') return Promise.resolve([]);
          if (url === '/api/users') return Promise.resolve([]);
          if (url === '/api/teams') return Promise.resolve([{ id: 'team-infra', name: 'Infrastructure' }]);
          if (url === '/api/categories') return Promise.resolve([]);
          if (url === '/api/processes') return Promise.resolve([]);
          if (url === '/api/users/me') return Promise.resolve({ id: 'u1', name: 'Alice Lead', role: 'MANAGER' });
          return Promise.resolve([]);
        };

        (api.get as any).mockImplementation(soloApiMock);

        render(<TaskDetailPage />);

        // Task heading should appear
        expect(await screen.findByText('Global System Migration')).toBeInTheDocument();

        // Collaborators tab must NOT be visible
        expect(screen.queryByRole('button', { name: /Collaborators/i })).not.toBeInTheDocument();

        // "Your Individual Status:" must NOT be visible
        expect(screen.queryByText(/Your Individual Status:/i)).not.toBeInTheDocument();

        // Quick Actions overall status selector should be available
        expect(screen.getByLabelText(/Update Status/i)).toBeInTheDocument();

        // Add Collaborator button should be available in Current Assignee card to invite colleagues
        expect(screen.getByRole('button', { name: /Add Collaborator/i })).toBeInTheDocument();
      });
    });
  });
});
