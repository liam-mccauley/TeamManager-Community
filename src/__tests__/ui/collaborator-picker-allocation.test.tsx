import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskModal from '@/components/tasks/TaskModal';
import TeamMemberPicker from '@/components/tasks/TeamMemberPicker';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Collaborator Selection & Picker', () => {
  const mockTeams = [
    {
      id: 'team-empty',
      name: 'Empty Team (No TeamMembers)',
      members: [],
      manager: null,
    },
    {
      id: 'team-ops',
      name: 'Operations Team',
      members: [
        { user: { id: 'u-alice', name: 'Alice Alpha', email: 'alice@company.com', role: 'STAFF' } },
      ],
      manager: { id: 'u-carol', name: 'Carol Chief', email: 'carol@company.com', role: 'MANAGER' },
    },
  ];

  const mockCompanyUsers = [
    { id: 'u-alice', name: 'Alice Alpha', email: 'alice@company.com', role: 'STAFF' },
    { id: 'u-bob', name: 'Bob Baker', email: 'bob@company.com', role: 'STAFF' },
    { id: 'u-carol', name: 'Carol Chief', email: 'carol@company.com', role: 'MANAGER' },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/teams') return Promise.resolve(mockTeams);
      if (url === '/api/users') return Promise.resolve(mockCompanyUsers);
      if (url === '/api/categories') return Promise.resolve([{ id: 'cat-1', name: 'General' }]);
      if (url === '/api/processes') return Promise.resolve([]);
      if (url === '/api/users/me') return Promise.resolve(mockCompanyUsers[0]);
      return Promise.resolve([]);
    });
    (api.post as any).mockResolvedValue({ id: 'task-new-1', collaborators: [{ userId: 'u-alice' }] });
    (api.patch as any).mockResolvedValue({ id: 'task-updated-1' });
  });

  describe('TeamMemberPicker Component', () => {
    it('does not disable member selection when team has no explicit members if company fallback or candidateMembers are provided', () => {
      render(
        <TeamMemberPicker
          teams={mockTeams}
          defaultTeamId="team-empty"
          candidateMembers={mockCompanyUsers}
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
          variant="inline"
        />
      );

      // Step 2 select should NOT say "No eligible members in this team" or be disabled
      const memberSelect = screen.getByLabelText(/Step 2: Choose Member/i) as HTMLSelectElement;
      expect(memberSelect).not.toBeDisabled();
      expect(screen.getByText('Alice Alpha')).toBeInTheDocument();
      expect(screen.getByText('Bob Baker')).toBeInTheDocument();
    });

    it('synchronises selectedTeamId when defaultTeamId prop updates', async () => {
      const { rerender } = render(
        <TeamMemberPicker
          teams={mockTeams}
          defaultTeamId="team-empty"
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
          variant="inline"
        />
      );

      // Initially on empty team
      const memberSelect = screen.getByLabelText(/Step 2: Choose Member/i) as HTMLSelectElement;
      expect(memberSelect).toBeDisabled();

      // Rerender with defaultTeamId = team-ops
      rerender(
        <TeamMemberPicker
          teams={mockTeams}
          defaultTeamId="team-ops"
          onConfirm={vi.fn()}
          onCancel={vi.fn()}
          variant="inline"
        />
      );

      // Should now show Alice Alpha and Carol Chief from team-ops
      await waitFor(() => {
        expect(screen.getByText('Alice Alpha')).toBeInTheDocument();
      });
    });
  });

  describe('TaskModal Unallocated State and Collaborator Persistence', () => {
    it('does not set isUnallocated to true in edit mode if initialTask has collaborators', async () => {
      const initialTaskWithCollabs = {
        id: 'task-100',
        title: 'Collaborative Group Project',
        assignedToId: null, // previously unallocated lead
        teamId: 'team-ops',
        dueDate: '2026-10-15T12:00:00.000Z',
        collaborators: [
          { id: 'c-1', user: { id: 'u-alice', name: 'Alice Alpha' } },
          { id: 'c-2', user: { id: 'u-bob', name: 'Bob Baker' } },
        ],
      };

      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="edit"
          initialTask={initialTaskWithCollabs}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Collaborative Group Project')).toBeInTheDocument();
      });

      // Unallocated toggle should NOT be checked because collaborators are attached
      const unallocatedToggle = screen.getByRole('checkbox', {
        name: /Submit to Team \(Leave unallocated for Team Manager to assign\)/i,
      });
      expect(unallocatedToggle).not.toBeChecked();

      // The assigned collaborators should be visible as chips
      expect(screen.getByText('Alice Alpha')).toBeInTheDocument();
      expect(screen.getByText('Bob Baker')).toBeInTheDocument();
    });

    it('submits collaboratorIds to PATCH /api/tasks/[id] in edit mode', async () => {
      const initialTask = {
        id: 'task-101',
        title: 'Project Audit',
        assignedTo: { id: 'u-alice', name: 'Alice Alpha' },
        assignedToId: 'u-alice',
        teamId: 'team-ops',
        dueDate: '2026-10-15T12:00:00.000Z',
        collaborators: [
          { id: 'c-1', user: { id: 'u-alice', name: 'Alice Alpha' } },
          { id: 'c-2', user: { id: 'u-bob', name: 'Bob Baker' } },
        ],
      };

      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="edit"
          initialTask={initialTask}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Project Audit')).toBeInTheDocument();
      });

      const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith(
          '/api/tasks/task-101',
          expect.objectContaining({
            collaboratorIds: expect.arrayContaining(['u-alice', 'u-bob']),
          })
        );
      });
    });
  });
});
