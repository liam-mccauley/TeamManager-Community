import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import TaskModal from '@/components/tasks/TaskModal';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Unified TaskModal Component (TDD Tests)', () => {
  const mockTeams = [
    {
      id: 'team-alpha',
      name: 'Alpha Team',
      members: [
        { user: { id: 'u-zoe', name: 'Zoe Zenith', email: 'zoe@alpha.com', role: 'STAFF' } },
        { user: { id: 'u-alice', name: 'Alice Alpha', email: 'alice@alpha.com', role: 'STAFF' } },
        { user: { id: 'u-brian', name: 'Brian Baker', email: 'brian@alpha.com', role: 'STAFF' } },
      ],
      manager: { id: 'u-carol', name: 'Carol Chief', email: 'carol@alpha.com', role: 'MANAGER' },
    },
    {
      id: 'team-beta',
      name: 'Beta Team',
      members: [
        { user: { id: 'u-dave', name: 'Dave Delta', email: 'dave@beta.com', role: 'STAFF' } },
        { user: { id: 'u-charlie', name: 'Charlie Champion', email: 'charlie@beta.com', role: 'STAFF' } },
      ],
      manager: { id: 'u-betty', name: 'Betty Boss', email: 'betty@beta.com', role: 'MANAGER' },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (api.get as any).mockImplementation((url: string) => {
      if (url === '/api/teams') return Promise.resolve(mockTeams);
      if (url === '/api/categories') return Promise.resolve([{ id: 'cat-1', name: 'Logistics' }]);
      if (url === '/api/processes') return Promise.resolve([{ id: 'proc-1', name: 'Inbound Standard' }]);
      return Promise.resolve([]);
    });
    (api.post as any).mockResolvedValue({ id: 'created-task-1' });
    (api.patch as any).mockResolvedValue({ id: 'task-1' });
  });

  describe('Alphabetical Sorting in Member Assignment & Notify Status', () => {
    it('sorts members strictly alphabetically (A-Z) in Step 2: Choose Member', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      // Open member assigner
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));

      const memberSelect = screen.getByLabelText(/Step 2: Choose Member/i);
      expect(memberSelect).toBeInTheDocument();

      // Options should be sorted alphabetically: Alice, Brian, Carol, Zoe
      const optionTexts = Array.from(memberSelect.querySelectorAll('option'))
        .map((opt) => opt.textContent?.trim())
        .filter((txt) => txt && !txt.includes('Select team member') && !txt.includes('Select a team'));

      expect(optionTexts).toEqual([
        'Alice Alpha',
        'Brian Baker',
        'Carol Chief',
        'Zoe Zenith',
      ]);
    });

    it('uses Team/Person hierarchy for Notify Status with alphabetical sorting and team filtering', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      // Enable Track Status & Notify User
      const notifyCheckbox = screen.getByRole('checkbox', { name: /Track Status & Notify User/i });
      fireEvent.click(notifyCheckbox);
      expect(notifyCheckbox).toBeChecked();

      // Should display Notify on Status Change select
      const personSelect = screen.getByLabelText(/Notify on Status Change/i);
      expect(personSelect).toBeInTheDocument();

      // Under Alpha Team (default), members must be sorted A-Z: Alice, Brian, Carol, Zoe
      const alphaPersonOptions = Array.from(personSelect.querySelectorAll('option'))
        .map((opt) => opt.textContent?.trim())
        .filter((txt) => txt && !txt.includes('Select colleague') && !txt.includes('Select person'));

      expect(alphaPersonOptions).toEqual([
        'Alice Alpha',
        'Brian Baker',
        'Carol Chief',
        'Zoe Zenith',
      ]);

      // Switch Notify Team to Beta Team
      const notifyTeamSelect = screen.getByLabelText(/Notify Team/i);
      expect(notifyTeamSelect).toBeInTheDocument();
      fireEvent.change(notifyTeamSelect, { target: { value: 'team-beta' } });

      // Person select should now update to Beta Team members sorted A-Z: Betty, Charlie, Dave
      const betaPersonOptions = Array.from(personSelect.querySelectorAll('option'))
        .map((opt) => opt.textContent?.trim())
        .filter((txt) => txt && !txt.includes('Select colleague') && !txt.includes('Select person'));

      expect(betaPersonOptions).toEqual([
        'Betty Boss',
        'Charlie Champion',
        'Dave Delta',
      ]);
    });
  });

  describe('Edit Mode Support', () => {
    it('populates initial task data and sends PATCH request on save', async () => {
      const initialTask = {
        id: 'task-42',
        title: 'Existing High Priority Delivery',
        description: 'Urgent cargo at Dock 4',
        priority: 'HIGH',
        dueDate: '2026-10-15T14:30:00.000Z',
        estimatedHours: 1.5, // 90 minutes
        teamId: 'team-alpha',
        categoryId: 'cat-1',
        processId: 'proc-1',
        isConfidential: true,
        notifyUserId: 'u-zoe',
        assignedTo: {
          id: 'u-alice',
          name: 'Alice Alpha',
        },
        collaborators: [
          {
            userId: 'u-brian',
            user: { id: 'u-brian', name: 'Brian Baker' },
          },
        ],
      };

      const handleSuccess = vi.fn();
      const handleClose = vi.fn();

      render(
        <TaskModal
          isOpen={true}
          onClose={handleClose}
          onSuccess={handleSuccess}
          mode="edit"
          initialTask={initialTask as any}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Existing High Priority Delivery')).toBeInTheDocument();
      });

      expect(screen.getByDisplayValue('Urgent cargo at Dock 4')).toBeInTheDocument();
      expect(screen.getByDisplayValue('90')).toBeInTheDocument(); // 1.5 hrs = 90 mins
      expect(screen.getByDisplayValue('High')).toBeInTheDocument();

      // Check that Alice and Brian appear as assigned members
      expect(screen.getAllByText('Alice Alpha').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Brian Baker').length).toBeGreaterThan(0);

      // Confidential checkbox should be checked
      const confCheckbox = screen.getByRole('checkbox', { name: /Mark as Confidential/i });
      expect(confCheckbox).toBeChecked();

      // Modify title and submit
      const titleInput = screen.getByLabelText(/^Task Title/i);
      fireEvent.change(titleInput, { target: { value: 'Updated Delivery 42' } });

      const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith(
          '/api/tasks/task-42',
          expect.objectContaining({
            title: 'Updated Delivery 42',
            priority: 'HIGH',
            isConfidential: true,
          })
        );
        expect(handleSuccess).toHaveBeenCalled();
        expect(handleClose).toHaveBeenCalled();
      });
    });
  });

  describe('Unallocated Toggle Behaviour', () => {
    it('hides member assignment when "Submit to Team" is checked', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      const unallocatedCheckbox = screen.getByRole('checkbox', { name: /Submit to Team/i });
      expect(unallocatedCheckbox).not.toBeChecked();
      expect(screen.getByText(/Assigned Member\(s\)/i)).toBeInTheDocument();

      fireEvent.click(unallocatedCheckbox);
      expect(unallocatedCheckbox).toBeChecked();
      expect(screen.queryByText(/Assigned Member\(s\)/i)).not.toBeInTheDocument();
    });
  });

  describe('"Assign to me" shortcut button in TaskModal', () => {
    const mockCurrentUser = {
      id: 'u-alice',
      name: 'Alice Alpha',
      email: 'alice@alpha.com',
      role: 'STAFF',
    };

    it('renders "Assign to me" button when current user is available and unassigned', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
          currentUser={mockCurrentUser}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      const assignToMeBtn = screen.getByRole('button', { name: /Assign to me/i });
      expect(assignToMeBtn).toBeInTheDocument();
    });

    it('assigns current user as lead member and hides "Assign to me" button after click', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
          currentUser={mockCurrentUser}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      const assignToMeBtn = screen.getByRole('button', { name: /Assign to me/i });
      fireEvent.click(assignToMeBtn);

      expect(screen.getByText('Alice Alpha')).toBeInTheDocument();
      expect(screen.getByText(/1 member/i)).toBeInTheDocument();

      expect(screen.queryByRole('button', { name: /Assign to me/i })).not.toBeInTheDocument();
    });

    it('submits task with assignedToId matching current user after clicking "Assign to me"', async () => {
      const handleSuccess = vi.fn();
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={handleSuccess}
          mode="create"
          currentUser={mockCurrentUser}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      const titleInput = screen.getByLabelText(/^Task Title/i);
      fireEvent.change(titleInput, { target: { value: 'My Assigned Task' } });

      const assignToMeBtn = screen.getByRole('button', { name: /Assign to me/i });
      fireEvent.click(assignToMeBtn);

      const submitBtn = screen.getByRole('button', { name: /Create Task/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/api/tasks',
          expect.objectContaining({
            title: 'My Assigned Task',
            assignedToId: 'u-alice',
          })
        );
      });
    });

    it('adds current user as collaborator when a lead member is already assigned', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
          currentUser={mockCurrentUser}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      // Open picker and assign Brian Baker as lead
      fireEvent.click(screen.getByRole('button', { name: /Assign Member/i }));
      const memberSelect = screen.getByLabelText(/Step 2: Choose Member/i);
      fireEvent.change(memberSelect, { target: { value: 'u-brian' } });
      fireEvent.click(screen.getByRole('button', { name: /Confirm Member/i }));

      expect(screen.getByText('Brian Baker')).toBeInTheDocument();

      // "Assign to me" should still be visible because Alice is not yet assigned
      const assignToMeBtn = screen.getByRole('button', { name: /Assign to me/i });
      expect(assignToMeBtn).toBeInTheDocument();

      fireEvent.click(assignToMeBtn);

      // Now both Brian Baker and Alice Alpha should be assigned
      expect(screen.getByText('Brian Baker')).toBeInTheDocument();
      expect(screen.getByText('Alice Alpha')).toBeInTheDocument();
      expect(screen.getByText(/2 collaborators/i)).toBeInTheDocument();

      // "Assign to me" button should disappear
      expect(screen.queryByRole('button', { name: /Assign to me/i })).not.toBeInTheDocument();
    });

    it('loads current user via /api/users/me when currentUser prop is not provided', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve(mockCurrentUser);
        return Promise.resolve([]);
      });

      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
        />
      );

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Assign to me/i })).toBeInTheDocument();
      });
    });
  });

  describe('Auto-committing selected picker members & unallocated sync', () => {
    const mockCurrentUser = {
      id: 'u-alice',
      name: 'Alice Alpha',
      email: 'alice@alpha.com',
      role: 'STAFF',
    };

    it('auto-commits member chosen in Step 2 dropdown when submitting form without clicking "Confirm Member"', async () => {
      const handleSuccess = vi.fn();
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={handleSuccess}
          mode="create"
          currentUser={mockCurrentUser}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      const titleInput = screen.getByLabelText(/^Task Title/i);
      fireEvent.change(titleInput, { target: { value: 'Auto-commit Assigned Task' } });

      // Click "Assign Member"
      const assignMemberBtn = screen.getByRole('button', { name: /Assign Member/i });
      fireEvent.click(assignMemberBtn);

      // Select Brian Baker in Step 2 dropdown
      const step2Select = screen.getByLabelText(/Step 2: Choose Member/i);
      fireEvent.change(step2Select, { target: { value: 'u-brian' } });

      // User does NOT click "Confirm Member" but directly clicks "Create Task"
      const submitBtn = screen.getByRole('button', { name: /Create Task/i });
      expect(submitBtn).toBeEnabled();
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/api/tasks',
          expect.objectContaining({
            title: 'Auto-commit Assigned Task',
            assignedToId: 'u-brian',
          })
        );
      });
    });

    it('clears assigned members and pending picker selection when checking "Submit to Team (Leave unallocated)"', async () => {
      render(
        <TaskModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          mode="create"
          currentUser={mockCurrentUser}
        />
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Alpha Team')).toBeInTheDocument();
      });

      // Assign to me first
      const assignToMeBtn = screen.getByRole('button', { name: /Assign to me/i });
      fireEvent.click(assignToMeBtn);
      expect(screen.getByText('Alice Alpha')).toBeInTheDocument();

      // Check unallocated toggle
      const unallocatedCheckbox = screen.getByRole('checkbox', { name: /Submit to Team/i });
      fireEvent.click(unallocatedCheckbox);
      expect(unallocatedCheckbox).toBeChecked();

      // Uncheck unallocated toggle - assigned members should have been cleared
      fireEvent.click(unallocatedCheckbox);
      expect(unallocatedCheckbox).not.toBeChecked();
      expect(screen.queryByText('Alice Alpha')).not.toBeInTheDocument();
      expect(screen.getByText(/No team members assigned yet/i)).toBeInTheDocument();
    });
  });
});
