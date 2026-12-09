import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskCreateModal from '@/components/tasks/TaskCreateModal';
import TeamPage from '@/app/(dashboard)/team/page';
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
  useRouter: () => ({ push: vi.fn() }),
}));

describe('Team Operations UI: Unallocated Tasks & Multi-Team Workload', () => {
  const mockTeams = [
    {
      id: 'team-ops',
      name: 'Operations Hub',
      manager: { id: 'mgr-1', name: 'Manager Mary', email: 'mary@example.com' },
      members: [
        { user: { id: 'u1', name: 'John CrossTeam', email: 'john@example.com', role: 'STAFF' } },
        { user: { id: 'u2', name: 'Alice Member', email: 'alice@example.com', role: 'STAFF' } },
      ],
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('TaskCreateModal - Unallocated Task Submission', () => {
    it('allows submitting a task to the team without assigning, disabling assignee selection', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (api.post as any).mockResolvedValue({ id: 'task-created-1' });

      const onClose = vi.fn();
      const onSuccess = vi.fn();

      render(<TaskCreateModal isOpen={true} onClose={onClose} onSuccess={onSuccess} />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('Operations Hub')).toBeInTheDocument();
      });

      // Find the unallocated checkbox
      const unallocatedCheckbox = screen.getByLabelText(/Submit to Team/i);
      expect(unallocatedCheckbox).toBeInTheDocument();
      expect(unallocatedCheckbox).not.toBeChecked();

      // Check it
      fireEvent.click(unallocatedCheckbox);
      expect(unallocatedCheckbox).toBeChecked();

      // Member allocation section is hidden when unallocated is selected
      expect(screen.queryByText(/Assigned Member\(s\)/i)).not.toBeInTheDocument();

      // Fill in title and submit
      fireEvent.change(screen.getByLabelText(/Task Title/i), {
        target: { value: 'Urgent Unallocated Cargo' },
      });

      fireEvent.click(screen.getByRole('button', { name: /Create Task/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/api/tasks',
          expect.objectContaining({
            title: 'Urgent Unallocated Cargo',
            teamId: 'team-ops',
            assignedToId: null,
          })
        );
        expect(onSuccess).toHaveBeenCalled();
      });
    });
  });

  describe('TeamPage - Unallocated Queue & Cross-Team Display', () => {
    const mockWorkloadData = {
      team: {
        id: 'team-ops',
        name: 'Operations Hub',
        manager: { id: 'mgr-1', name: 'Manager Mary' },
      },
      unallocatedCount: 1,
      unallocatedTasks: [
        {
          id: 'task-unalloc-1',
          title: 'Unassigned Customs Check',
          status: 'NOT_STARTED',
          priority: 'URGENT',
          estimatedHours: 3,
          dueDate: new Date().toISOString(),
          assignedToId: null,
          assignedTo: null,
          teamId: 'team-ops',
        },
      ],
      membersWorkload: [
        {
          user: { id: 'u1', name: 'John CrossTeam', role: 'STAFF' },
          availableHours: 40,
          allocatedHours: 35,
          thisTeamHours: 15,
          otherTeamHours: 20,
          remainingHours: 5,
          taskCount: 3,
        },
      ],
      teamTasks: [
        {
          id: 'task-external-1',
          title: 'External Logistics Dispatch',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          estimatedHours: 4,
          dueDate: new Date().toISOString(),
          assignedToId: 'u1',
          assignedTo: { id: 'u1', name: 'John CrossTeam' },
          teamId: 'team-other',
          team: { id: 'team-other', name: 'Fleet Maintenance' },
        },
        {
          id: 'task-native-1',
          title: 'Local Hub Sorting',
          status: 'IN_PROGRESS',
          priority: 'MEDIUM',
          estimatedHours: 2,
          dueDate: new Date().toISOString(),
          assignedToId: 'u1',
          assignedTo: { id: 'u1', name: 'John CrossTeam' },
          teamId: 'team-ops',
          team: { id: 'team-ops', name: 'Operations Hub' },
        },
      ],
    };

    it('renders the unallocated queue banner and allows 1-click allocation to a member', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/workload/team/')) return Promise.resolve(mockWorkloadData);
        if (url.includes('/api/teams')) return Promise.resolve([{ id: 'team-ops', name: 'Operations Hub' }]);
        if (url.includes('/api/categories')) return Promise.resolve([]);
        if (url.includes('/api/users/me')) return Promise.resolve({ id: 'mgr-1', name: 'Manager Mary', role: 'MANAGER' });
        return Promise.resolve([]);
      });
      (api.patch as any).mockResolvedValue({ success: true });

      render(<TeamPage />);

      // Verify unallocated alert banner
      expect(await screen.findByText(/1 unallocated task/i)).toBeInTheDocument();
      expect(screen.getByText('Unassigned Customs Check')).toBeInTheDocument();

      // Click "Allocate" button on unallocated task
      const allocateBtn = screen.getByRole('button', { name: /Allocate/i });
      fireEvent.click(allocateBtn);

      // Select member to allocate
      const memberSelect = screen.getByLabelText(/Assign To Member/i);
      expect(memberSelect).toBeInTheDocument();
      fireEvent.change(memberSelect, { target: { value: 'u1' } });

      const confirmBtn = screen.getByRole('button', { name: /Confirm/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith(
          '/api/tasks/task-unalloc-1',
          expect.objectContaining({
            assignedToId: 'u1',
          })
        );
      });
    });

    it('displays cross-team task badges and multi-team capacity breakdown', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/workload/team/')) return Promise.resolve(mockWorkloadData);
        if (url.includes('/api/teams')) return Promise.resolve([{ id: 'team-ops', name: 'Operations Hub' }]);
        if (url.includes('/api/categories')) return Promise.resolve([]);
        if (url.includes('/api/users/me')) return Promise.resolve({ id: 'mgr-1', name: 'Manager Mary', role: 'MANAGER' });
        return Promise.resolve([]);
      });

      render(<TeamPage />);

      // Verify cross-team origin badge rendered on external task
      expect(await screen.findByText('External Logistics Dispatch')).toBeInTheDocument();
      expect(screen.getByText('Fleet Maintenance')).toBeInTheDocument();

      // Verify multi-team capacity breakdown for John
      expect(screen.getByText(/35h Total/i)).toBeInTheDocument();
      expect(screen.getByText(/15h this team/i)).toBeInTheDocument();
      expect(screen.getByText(/20h other teams/i)).toBeInTheDocument();
    });
  });
});
