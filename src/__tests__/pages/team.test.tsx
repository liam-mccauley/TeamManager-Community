import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { getFilterPill, pickFilterOption, UNSET_PILL_TEXT } from '../lib/filter-pill-helpers';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    patch: vi.fn().mockResolvedValue({}),
    post: vi.fn().mockResolvedValue({}),
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/workload/team/')) {
        return Promise.resolve({
          teamId: 'team-1',
          membersWorkload: [
            {
              user: { id: 'u1', name: 'John Dispatcher', role: 'STAFF' },
              availableHours: 40,
              allocatedHours: 32,
              remainingHours: 8,
              taskCount: 5,
            },
            {
              user: { id: 'u2', name: 'Sarah Supervisor', role: 'STAFF' },
              availableHours: 40,
              allocatedHours: 45,
              remainingHours: -5,
              taskCount: 8,
            },
          ],
          teamTasks: [
            {
              id: 'task-t1',
              title: 'Dispatch Fleet A',
              status: 'IN_PROGRESS',
              priority: 'HIGH',
              estimatedHours: 2,
              dueDate: new Date().toISOString(),
              assignedTo: { id: 'u1', name: 'John Dispatcher' },
            },
            {
              id: 'task-t2',
              title: 'Finished Fleet Delivery',
              status: 'COMPLETE',
              priority: 'LOW',
              estimatedHours: 1,
              dueDate: new Date().toISOString(),
              assignedTo: { id: 'u2', name: 'Sarah Supervisor' },
            },
            {
              id: 'task-t3',
              title: 'Quarterly Maintenance Future',
              status: 'IN_PROGRESS',
              priority: 'MEDIUM',
              estimatedHours: 4,
              dueDate: '2029-11-20T10:00:00.000Z',
              assignedTo: { id: 'u1', name: 'John Dispatcher' },
            },
            {
              id: 'task-t4',
              title: 'Overdue Team Assignment',
              status: 'IN_PROGRESS',
              priority: 'HIGH',
              estimatedHours: 3,
              dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000 * 3).toISOString(),
              assignedTo: { id: 'u1', name: 'John Dispatcher' },
            },
            {
              id: 'task-t5',
              title: 'Old Completed Team Delivery',
              status: 'COMPLETE',
              priority: 'LOW',
              estimatedHours: 1,
              dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000 * 5).toISOString(),
              assignedTo: { id: 'u2', name: 'Sarah Supervisor' },
            },
            {
              id: 'task-other-tracked',
              title: 'Supervise Heavy Machinery Repair',
              status: 'IN_PROGRESS',
              priority: 'HIGH',
              estimatedHours: 2,
              dueDate: new Date().toISOString(),
              assignedToId: 'u3',
              assignedTo: { id: 'u3', name: 'Other User' },
              notifyUserId: 'u1',
              collaborators: [{ userId: 'u1', user: { id: 'u1', name: 'John Dispatcher' } }],
            },
          ],
        });
      }
      if (url.includes('/api/users/me')) {
        return Promise.resolve({ id: 'u1', name: 'John Dispatcher', role: 'MANAGER' });
      }
      if (url.includes('/api/teams')) {
        return Promise.resolve([{ id: 'team-1', name: 'Logistics Alpha' }]);
      }
      if (url.includes('/api/categories')) {
        return Promise.resolve([{ id: 'c1', name: 'Operations' }]);
      }
      if (url.includes('/api/operations/teams')) {
        return Promise.resolve({
          summary: {
            totalTeams: 1,
            totalMembers: 2,
            totalTasks: 5,
            activeTasks: 4,
            overdueTasks: 1,
            supportRequiredTasks: 0,
            completedTasks: 1,
            totalAllocatedHours: 12.0,
            totalAvailableHours: 80,
          },
          teams: [
            {
              id: 'team-1',
              name: 'Logistics Alpha',
              manager: { id: 'mgr-1', name: 'Manager Mike' },
              memberCount: 2,
              stats: {
                totalTasks: 5,
                notStarted: 1,
                inProgress: 2,
                supportRequired: 0,
                complete: 1,
                overdueCount: 1,
                totalEstimatedHours: 15.0,
                activeEstimatedHours: 12.0,
                completionRate: 20,
                teamUtilisation: 15,
                totalAvailableHours: 80,
              },
              members: [
                {
                  id: 'u1',
                  name: 'John Dispatcher',
                  role: 'STAFF',
                  activeTaskCount: 2,
                  allocatedHours: 6.0,
                  hoursPerWeek: 40,
                },
              ],
            },
            {
              id: 'team-restricted',
              name: 'Warehouse Beta',
              canViewBoard: false,
              manager: { id: 'mgr-2', name: 'Other Manager' },
              memberCount: 3,
              stats: {
                totalTasks: 3,
                notStarted: 1,
                inProgress: 2,
                supportRequired: 0,
                complete: 0,
                overdueCount: 0,
                totalEstimatedHours: 10.0,
                activeEstimatedHours: 10.0,
                completionRate: 0,
                teamUtilisation: 25,
                totalAvailableHours: 40,
              },
              members: [],
            },
          ],
        });
      }
      return Promise.resolve([]);
    }),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import TeamPage from '@/app/(dashboard)/team/page';

describe('TeamPage', () => {
  it('renders heading, team selector, and member workload cards', async () => {
    render(<TeamPage />);
    expect(await screen.findByText('Team Overview')).toBeInTheDocument();
    expect((await screen.findAllByText('John Dispatcher')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sarah Supervisor').length).toBeGreaterThan(0);
  });

  it('includes overdue incomplete tasks in default Due Today view', async () => {
    render(<TeamPage />);
    expect(await screen.findByText('Overdue Team Assignment')).toBeInTheDocument();
    expect(screen.queryByText('Old Completed Team Delivery')).not.toBeInTheDocument();
  });

  it('filters team tasks hiding completed tasks by default and shows them when Complete is checked', async () => {
    render(<TeamPage />);
    expect(await screen.findByText('Dispatch Fleet A')).toBeInTheDocument();
    expect(screen.queryByText('Finished Fleet Delivery')).not.toBeInTheDocument();

    const completeCheckbox = screen.getByRole('checkbox', { name: /Complete/i });
    fireEvent.click(completeCheckbox);

    expect(await screen.findByText('Finished Fleet Delivery')).toBeInTheDocument();
  });

  it('filters team tasks by unified date selector driving daily and all dates view', async () => {
    render(<TeamPage />);
    expect(await screen.findByText('Dispatch Fleet A')).toBeInTheDocument();
    expect(screen.queryByText('Quarterly Maintenance Future')).not.toBeInTheDocument();

    // Click All Dates in the unified date selector
    const allDatesBtn = screen.getByRole('button', { name: /All Dates/i });
    fireEvent.click(allDatesBtn);
    expect(await screen.findByText('Quarterly Maintenance Future')).toBeInTheDocument();
  });

  it('persists selected team in localStorage', async () => {
    localStorage.setItem('team_manager_default_team_id', 'team-1');
    render(<TeamPage />);
    expect(await screen.findByText('Team Overview')).toBeInTheDocument();
    expect(localStorage.getItem('team_manager_default_team_id')).toBe('team-1');
  });

  it('persists selected viewMode (board vs list) in localStorage and loads saved viewMode', async () => {
    localStorage.setItem('team_manager_default_team_id', 'team-1');
    localStorage.setItem('team_manager_team_view_mode', 'list');
    render(<TeamPage />);
    expect(await screen.findByText('Team Overview')).toBeInTheDocument();

    const boardBtn = await screen.findByRole('button', { name: /Board/i });
    fireEvent.click(boardBtn);
    expect(localStorage.getItem('team_manager_team_view_mode')).toBe('board');
  });

  it('switches to Board view and responsively renders only columns checked in the checklist', async () => {
    render(<TeamPage />);
    const boardBtn = await screen.findByRole('button', { name: /Board/i });
    fireEvent.click(boardBtn);

    // By default, Not Started, In Progress, Support Required are active
    expect(screen.getByRole('heading', { name: 'Not Started' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'In Progress' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Support Required' })).toBeInTheDocument();
    // Complete is unchecked by default
    expect(screen.queryByRole('heading', { name: 'Complete' })).not.toBeInTheDocument();

    // Check Complete checkbox
    const completeCheckbox = screen.getByRole('checkbox', { name: /Complete/i });
    fireEvent.click(completeCheckbox);

    // Complete column now appears
    expect(screen.getByRole('heading', { name: 'Complete' })).toBeInTheDocument();
  });

  it('allows clicking day of week tabs to inspect daily capacity per member', async () => {
    render(<TeamPage />);
    const members = await screen.findAllByText('John Dispatcher');
    expect(members.length).toBeGreaterThan(0);

    // Check Day tabs exist
    const monBtn = screen.getByRole('button', { name: 'Mon' });
    expect(monBtn).toBeInTheDocument();
    fireEvent.click(monBtn);

    expect(screen.getByText(/Showing Monday capacity/i)).toBeInTheDocument();

    const wedBtn = screen.getByRole('button', { name: 'Wed' });
    fireEvent.click(wedBtn);
    expect(screen.getByText(/Showing Wednesday capacity/i)).toBeInTheDocument();
  });

  it('opens Edit Shift modal and submits shift schedule updates', async () => {
    render(<TeamPage />);
    const members = await screen.findAllByText('John Dispatcher');
    expect(members.length).toBeGreaterThan(0);

    const editShiftBtns = await screen.findAllByRole('button', { name: /Edit Shift/i });
    expect(editShiftBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(editShiftBtns[0]);

    // Modal should be open
    expect(screen.getByText(/Edit Shift: John Dispatcher/i)).toBeInTheDocument();

    const startInput = screen.getByLabelText(/Shift Start/i);
    fireEvent.change(startInput, { target: { value: '08:00' } });

    const saveBtn = screen.getByRole('button', { name: /Save Shift/i });
    fireEvent.click(saveBtn);
  });

  it('filters tasks by Assigned to Me showing only current user tasks', async () => {
    render(<TeamPage />);
    expect(await screen.findByText('Dispatch Fleet A')).toBeInTheDocument();

    // Switch to All Dates so tasks with various dates are shown
    const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
    fireEvent.click(allDatesBtn);

    expect(screen.getByText('Dispatch Fleet A')).toBeInTheDocument();

    // Filter by assignee via the Assignee filter pill
    expect(getFilterPill('Assignee')).toHaveTextContent(UNSET_PILL_TEXT('Assignee'));
    pickFilterOption('Assignee', '★ Assigned to Me');

    // u1's tasks should remain visible
    expect(screen.getByText('Dispatch Fleet A')).toBeInTheDocument();
    expect(screen.getByText('Overdue Team Assignment')).toBeInTheDocument();

    // u2's task should not be displayed
    expect(screen.queryByText('Finished Fleet Delivery')).not.toBeInTheDocument();
  });

  it('does not display tasks assigned to others where member is only a notifier or collaborator', async () => {
    render(<TeamPage />);
    expect(await screen.findByText('Team Overview')).toBeInTheDocument();

    // Switch to All Dates so tasks with various dates are shown
    const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
    fireEvent.click(allDatesBtn);

    // Filter by assignee to u1 ("★ Assigned to Me")
    pickFilterOption('Assignee', '★ Assigned to Me');

    // u1's directly assigned tasks remain visible
    expect(screen.getByText('Dispatch Fleet A')).toBeInTheDocument();

    // The task assigned to u2 (where u1 is only notifier/collaborator) must NOT be displayed
    expect(screen.queryByText('Supervise Heavy Machinery Repair')).not.toBeInTheDocument();
  });

  describe('Team View Layout & Member Task Filtering', () => {
    it('places "Member Workload & Daily Capacity" above "Team Tasks" in the DOM', async () => {
      render(<TeamPage />);
      expect(await screen.findByText('Team Overview')).toBeInTheDocument();

      const workloadHeading = await screen.findByRole('heading', { name: /Member Workload & Daily Capacity/i });
      const tasksHeading = screen.getByRole('heading', { name: /Team Tasks/i });

      // In the DOM hierarchy, workload heading should appear before tasks heading
      expect(workloadHeading.compareDocumentPosition(tasksHeading)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
    });

    it('filters team tasks to show only member tasks when clicking their workload card or name', async () => {
      render(<TeamPage />);
      expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

      // Switch to All Dates so all mock tasks appear
      const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
      fireEvent.click(allDatesBtn);

      // Verify tasks from John Dispatcher (u1) are visible
      expect(screen.getByText('Dispatch Fleet A')).toBeInTheDocument();

      // Find John Dispatcher's clickable name/button in the workload section
      const johnMemberBtns = screen.getAllByRole('button', { name: /John Dispatcher/i });
      expect(johnMemberBtns.length).toBeGreaterThan(0);
      fireEvent.click(johnMemberBtns[0]);

      // Only John's tasks should be shown
      expect(screen.getByText('Dispatch Fleet A')).toBeInTheDocument();
      expect(screen.getByText('Overdue Team Assignment')).toBeInTheDocument();
      // Sarah's task should not be visible
      expect(screen.queryByText('Finished Fleet Delivery')).not.toBeInTheDocument();
    });

    it('toggles member filter off when clicking the active member a second time', async () => {
      render(<TeamPage />);
      expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

      // Switch to All Dates
      const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
      fireEvent.click(allDatesBtn);

      const johnMemberBtns = screen.getAllByRole('button', { name: /John Dispatcher/i });
      fireEvent.click(johnMemberBtns[0]);

      // John's filter is active
      expect(screen.queryByText('Finished Fleet Delivery')).not.toBeInTheDocument();

      // Click John again to toggle off
      fireEvent.click(johnMemberBtns[0]);

      // Filter is cleared: the Assignee pill should show only its facet name (All Assignees)
      expect(getFilterPill('Assignee')).toHaveTextContent(UNSET_PILL_TEXT('Assignee'));
    });

    it('displays active filter indicator and allows clearing via "Clear filter" button', async () => {
      render(<TeamPage />);
      expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

      const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
      fireEvent.click(allDatesBtn);

      const johnMemberBtns = screen.getAllByRole('button', { name: /John Dispatcher/i });
      fireEvent.click(johnMemberBtns[0]);

      // Look for Clear member filter button
      const clearBtn = screen.getByRole('button', { name: /Clear member filter/i });
      expect(clearBtn).toBeInTheDocument();

      fireEvent.click(clearBtn);

      // Filter cleared
      expect(getFilterPill('Assignee')).toHaveTextContent(UNSET_PILL_TEXT('Assignee'));
    });

    it('invokes scrollIntoView on #team-tasks-section when a member is clicked', async () => {
      const scrollIntoViewMock = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoViewMock;

      render(<TeamPage />);
      expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

      const johnMemberBtns = screen.getAllByRole('button', { name: /John Dispatcher/i });
      fireEvent.click(johnMemberBtns[0]);

      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth' });
    });

    it('allows starting or finishing a task directly from the team task board without opening modal or navigating', async () => {
      (api.patch as any).mockResolvedValue({ id: 'task-t1', status: 'COMPLETE' });
      render(<TeamPage />);
      expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

      // Switch to All Dates to view task-t1 (Dispatch Fleet A)
      const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
      fireEvent.click(allDatesBtn);

      expect(screen.getByText('Dispatch Fleet A')).toBeInTheDocument();

      // Find the quick action button to complete task-t1 (currently IN_PROGRESS, so action is Complete task)
      const completeButtons = screen.getAllByRole('button', { name: /Complete task/i });
      expect(completeButtons.length).toBeGreaterThan(0);

      fireEvent.click(completeButtons[0]);

      expect(api.patch).toHaveBeenCalledWith('/api/tasks/task-t1', { status: 'COMPLETE' });
    });

    describe('Member Schedule Drill-Down Link', () => {
      it('renders a View Schedule link on each member card pointing to /dashboard/member/[id]', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        // Check for John Dispatcher schedule link
        const johnScheduleLink = screen.getByRole('link', { name: /View schedule for John Dispatcher/i });
        expect(johnScheduleLink).toBeInTheDocument();
        expect(johnScheduleLink).toHaveAttribute('href', '/dashboard/member/u1');

        // Check for Sarah Supervisor schedule link
        const sarahScheduleLink = screen.getByRole('link', { name: /View schedule for Sarah Supervisor/i });
        expect(sarahScheduleLink).toBeInTheDocument();
        expect(sarahScheduleLink).toHaveAttribute('href', '/dashboard/member/u2');
      });

      it('clicking the View Schedule link does not trigger the task filter toggle', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        const johnScheduleLink = screen.getByRole('link', { name: /View schedule for John Dispatcher/i });
        fireEvent.click(johnScheduleLink);

        // Filter should NOT have been activated for John Dispatcher
        expect(screen.queryByRole('button', { name: /Clear member filter/i })).not.toBeInTheDocument();
        expect(screen.queryByText('Viewing Tasks')).not.toBeInTheDocument();
      });

      it('renders structured workload breakdown pills and full-width dedicated action row', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        // Check member name heading and shift
        expect(screen.getByRole('heading', { name: 'John Dispatcher' })).toBeInTheDocument();
        expect(screen.getAllByText(/09:00 - 17:00/i).length).toBeGreaterThan(0);

        // Check total hours pill
        expect(screen.getByText(/32h Total/i)).toBeInTheDocument();

        // Check View Schedule and Edit Shift action buttons
        const scheduleLink = screen.getByRole('link', { name: /View schedule for John Dispatcher/i });
        const editShiftBtn = screen.getAllByRole('button', { name: /Edit Shift/i })[0];
        expect(scheduleLink).toBeInTheDocument();
        expect(editShiftBtn).toBeInTheDocument();
      });
    });

    describe('All Teams (Company Rollup) in TeamPage', () => {
      it('allows selecting All Teams (Company Rollup) and renders company rollup overview', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        // Find team selector and choose ALL
        const teamSelect = screen.getByLabelText(/select team/i);
        fireEvent.change(teamSelect, { target: { value: 'ALL' } });

        await waitFor(() => {
          expect(screen.getByText('Company Operations Rollup')).toBeInTheDocument();
          expect(screen.getByRole('heading', { name: /Logistics Alpha/i })).toBeInTheDocument();
        });
      });

      it('clicking View Team Board from rollup card switches to that individual team', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        // Switch to ALL
        const teamSelect = screen.getByLabelText(/select team/i);
        fireEvent.change(teamSelect, { target: { value: 'ALL' } });

        await waitFor(() => {
          expect(screen.getByText('Company Operations Rollup')).toBeInTheDocument();
        });

        // Click View Team Board button
        const viewTeamBoardBtn = screen.getByRole('button', { name: /View Team Board/i });
        expect(viewTeamBoardBtn).not.toBeDisabled();
        fireEvent.click(viewTeamBoardBtn);

        await waitFor(() => {
          expect(screen.getByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();
          expect(screen.queryByText('Company Operations Rollup')).not.toBeInTheDocument();
        });
      });

      it('disables View Team Board and shows Rollup Only badge for unauthorised teams in rollup', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        // Switch to ALL
        const teamSelect = screen.getByLabelText(/select team/i);
        fireEvent.change(teamSelect, { target: { value: 'ALL' } });

        await waitFor(() => {
          expect(screen.getByText('Company Operations Rollup')).toBeInTheDocument();
          expect(screen.getByRole('heading', { name: /Warehouse Beta/i })).toBeInTheDocument();
        });

        // Warehouse Beta card has "Rollup Only" badge
        expect(screen.getByText('Rollup Only')).toBeInTheDocument();

        // Warehouse Beta View Team Board button is disabled with restricted title
        const restrictedBtn = screen.getByRole('button', { name: /Restricted: You do not have access to view Warehouse Beta board/i });
        expect(restrictedBtn).toBeDisabled();
        expect(restrictedBtn).toHaveAttribute('title', "Restricted: You do not have access to view this team's board");
      });

      it('displays permission alert and remains on Company Rollup if unauthorised team selection occurs', async () => {
        render(<TeamPage />);
        expect(await screen.findByRole('heading', { name: 'Member Workload & Daily Capacity' })).toBeInTheDocument();

        // Switch to ALL
        const teamSelect = screen.getByLabelText(/select team/i);
        fireEvent.change(teamSelect, { target: { value: 'ALL' } });

        await waitFor(() => {
          expect(screen.getByText('Company Operations Rollup')).toBeInTheDocument();
        });

        // Trigger change to unauthorised team ID
        fireEvent.change(teamSelect, { target: { value: 'team-restricted' } });

        await waitFor(() => {
          expect(screen.getByRole('alert')).toBeInTheDocument();
          expect(screen.getByText("You do not have permission to view that team's board.")).toBeInTheDocument();
          expect(screen.getByText('Company Operations Rollup')).toBeInTheDocument();
        });
      });
    });
  });

  describe('Show members with no active in-progress task', () => {
    it('displays "No Active Task" marker on member card when member has no IN_PROGRESS tasks', async () => {
      localStorage.clear();
      render(<TeamPage />);

      expect(await screen.findByText('Team Overview')).toBeInTheDocument();
      expect((await screen.findAllByText('Sarah Supervisor')).length).toBeGreaterThan(0);
      expect((await screen.findAllByText('John Dispatcher')).length).toBeGreaterThan(0);

      // Sarah Supervisor (u2) has only COMPLETE tasks in mock, so she has no active in-progress task
      expect(screen.getByTestId('no-active-task-u2')).toBeInTheDocument();
      expect(screen.getByText('No Active Task')).toBeInTheDocument();

      // John Dispatcher (u1) has IN_PROGRESS tasks, so marker is not displayed
      expect(screen.queryByTestId('no-active-task-u1')).not.toBeInTheDocument();
    });

    it('suppresses "No Active Task" marker and displays "On Leave" badge when member is on annual leave', async () => {
      localStorage.clear();
      const today = new Date();
      const leaveStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).toISOString();
      const leaveEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2).toISOString();

      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/workload/team/')) {
          return Promise.resolve({
            teamId: 'team-1',
            membersWorkload: [
              {
                user: {
                  id: 'u-leave',
                  name: 'Emma Vacationer',
                  role: 'STAFF',
                  leaveStart,
                  leaveEnd,
                },
                availableHours: 40,
                allocatedHours: 0,
                remainingHours: 40,
                taskCount: 0,
                tasks: [],
              },
            ],
            teamTasks: [],
          });
        }
        if (url.includes('/api/teams')) {
          return Promise.resolve([{ id: 'team-1', name: 'Logistics Alpha' }]);
        }
        if (url.includes('/api/categories')) {
          return Promise.resolve([{ id: 'c1', name: 'Operations' }]);
        }
        return Promise.resolve({});
      });

      render(<TeamPage />);

      expect(await screen.findByText('Team Overview')).toBeInTheDocument();
      expect((await screen.findAllByText('Emma Vacationer')).length).toBeGreaterThan(0);

      // Emma is on leave: shows On Leave badge and suppresses No Active Task marker
      expect(screen.getByText(/On Leave/i)).toBeInTheDocument();
      expect(screen.queryByTestId('no-active-task-u-leave')).not.toBeInTheDocument();
      expect(screen.queryByText('No Active Task')).not.toBeInTheDocument();
    });
  });

  describe('Display due time and duration in team tasks list view', () => {
    it('renders Due Date & Time and Duration column headers and formats task time and duration', async () => {
      localStorage.clear();
      localStorage.setItem('team_manager_default_team_id', 'team-1');
      localStorage.setItem('team_manager_team_view_mode', 'list');

      const mockDueDate = new Date('2026-10-15T14:30:00.000Z');

      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/workload/team/')) {
          return Promise.resolve({
            teamId: 'team-1',
            membersWorkload: [
              {
                user: { id: 'u1', name: 'John Dispatcher', role: 'STAFF' },
                availableHours: 40,
                allocatedHours: 2.5,
                remainingHours: 37.5,
                taskCount: 1,
              },
            ],
            teamTasks: [
              {
                id: 'task-135',
                title: 'Team Inventory Audit',
                status: 'IN_PROGRESS',
                priority: 'HIGH',
                estimatedHours: 2.5,
                dueDate: mockDueDate.toISOString(),
                assignedTo: { id: 'u1', name: 'John Dispatcher' },
              },
            ],
          });
        }
        if (url.includes('/api/teams')) {
          return Promise.resolve([{ id: 'team-1', name: 'Logistics Alpha' }]);
        }
        if (url.includes('/api/categories')) {
          return Promise.resolve([{ id: 'c1', name: 'Operations' }]);
        }
        return Promise.resolve({});
      });

      render(<TeamPage />);
      expect(await screen.findByText('Team Overview')).toBeInTheDocument();

      // Switch to All Dates so task is visible regardless of test runner timezone
      const allDatesBtn = await screen.findByRole('button', { name: /All Dates/i });
      fireEvent.click(allDatesBtn);

      // Verify task title is rendered in table
      expect(await screen.findByText('Team Inventory Audit')).toBeInTheDocument();

      // Check column headers exist once data loads
      expect(screen.getByRole('columnheader', { name: /Due Date & Time/i })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: /Duration/i })).toBeInTheDocument();

      // Ensure task duration formatted (2.5h -> 2h 30m)
      expect(screen.getAllByText('2h 30m').length).toBeGreaterThanOrEqual(1);

      // Verify total duration sum is displayed
      expect(screen.getAllByText(/Total Duration/i).length).toBeGreaterThanOrEqual(1);

      // Ensure due date and due time are rendered
      const dateStr = mockDueDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      const timeStr = mockDueDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      expect(screen.getByText(dateStr)).toBeInTheDocument();
      expect(screen.getByText(timeStr)).toBeInTheDocument();
    });
  });

  describe('Synchronised Day-of-Week Task Filtering & Projected Recurring Badge', () => {
    it('filters team tasks to Monday and displays projected recurring tasks with badge when Mon tab is clicked', async () => {
      // Calculate Monday and Wednesday of current week
      const now = new Date();
      const day = now.getDay();
      const diffToMon = now.getDate() - day + (day === 0 ? -6 : 1);
      const monDate = new Date(now);
      monDate.setDate(diffToMon);
      monDate.setHours(9, 0, 0, 0);

      const wedDate = new Date(now);
      wedDate.setDate(diffToMon + 2);
      wedDate.setHours(14, 0, 0, 0);

      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/workload/team/')) {
          return Promise.resolve({
            teamId: 'team-1',
            membersWorkload: [
              {
                user: { id: 'u1', name: 'John Dispatcher', role: 'STAFF' },
                availableHours: 40,
                allocatedHours: 20,
                remainingHours: 20,
                taskCount: 2,
                dailyCapacity: {
                  monday: {
                    dayKey: 'monday',
                    dayLabel: 'Monday',
                    dayIndex: 1,
                    allocatedHours: 3.5,
                    projectHours: 2.0,
                    recurringHours: 1.5,
                    taskCount: 2,
                    tasks: [
                      {
                        id: 'task-mon-concrete',
                        title: 'Monday Fleet Dispatch',
                        status: 'IN_PROGRESS',
                        priority: 'HIGH',
                        estimatedHours: 2.0,
                        dueDate: monDate.toISOString(),
                        assignedTo: { id: 'u1', name: 'John Dispatcher' },
                      },
                      {
                        id: 'projected-rec-mon',
                        title: 'Daily Safety Inspection',
                        status: 'NOT_STARTED',
                        priority: 'MEDIUM',
                        estimatedHours: 1.5,
                        dueDate: monDate.toISOString(),
                        isRecurring: true,
                        isProjectedRecurring: true,
                        assignedTo: { id: 'u1', name: 'John Dispatcher' },
                      },
                    ],
                  },
                },
              },
            ],
            teamTasks: [
              {
                id: 'task-mon-concrete',
                title: 'Monday Fleet Dispatch',
                status: 'IN_PROGRESS',
                priority: 'HIGH',
                estimatedHours: 2.0,
                dueDate: monDate.toISOString(),
                assignedTo: { id: 'u1', name: 'John Dispatcher' },
              },
              {
                id: 'task-wed-concrete',
                title: 'Wednesday Depot Audit',
                status: 'IN_PROGRESS',
                priority: 'LOW',
                estimatedHours: 4.0,
                dueDate: wedDate.toISOString(),
                assignedTo: { id: 'u1', name: 'John Dispatcher' },
              },
            ],
          });
        }
        if (url.includes('/api/teams')) {
          return Promise.resolve([{ id: 'team-1', name: 'Logistics Alpha' }]);
        }
        if (url.includes('/api/categories')) {
          return Promise.resolve([{ id: 'c1', name: 'Operations' }]);
        }
        return Promise.resolve({});
      });

      render(<TeamPage />);
      expect(await screen.findByText('Team Overview')).toBeInTheDocument();

      // Click Mon tab
      const monTabBtn = await screen.findByRole('button', { name: 'Mon' });
      fireEvent.click(monTabBtn);

      // Verify header indicates Monday task filtering
      expect(await screen.findByText(/Showing tasks for Monday/i)).toBeInTheDocument();

      // Monday concrete task should be rendered
      expect(await screen.findByText('Monday Fleet Dispatch')).toBeInTheDocument();

      // Projected recurring task should be rendered WITH the badge
      expect(await screen.findByText('Daily Safety Inspection')).toBeInTheDocument();
      expect(await screen.findByText(/Projected Recurring/i)).toBeInTheDocument();

      // Wednesday task must NOT be shown when filtered to Monday
      expect(screen.queryByText('Wednesday Depot Audit')).not.toBeInTheDocument();
    });
  });

  describe('Team Tasks Duration Sum', () => {
    it('displays the sum of duration at the bottom of team tasks in list view and board view', async () => {
      localStorage.clear();
      localStorage.setItem('team_manager_default_team_id', 'team-1');
      localStorage.setItem('team_manager_team_view_mode', 'board');

      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/workload/team/')) {
          return Promise.resolve({
            teamId: 'team-1',
            membersWorkload: [
              {
                user: { id: 'u1', name: 'John Dispatcher', role: 'STAFF' },
                availableHours: 40,
                allocatedHours: 6.0,
                remainingHours: 34.0,
                taskCount: 2,
              },
            ],
            teamTasks: [
              {
                id: 'task-1',
                title: 'Morning Shift Task',
                status: 'NOT_STARTED',
                priority: 'MEDIUM',
                estimatedHours: 2.5,
                dueDate: new Date().toISOString(),
                assignedTo: { id: 'u1', name: 'John Dispatcher' },
              },
              {
                id: 'task-2',
                title: 'Afternoon Shift Task',
                status: 'IN_PROGRESS',
                priority: 'HIGH',
                estimatedHours: 3.5,
                dueDate: new Date().toISOString(),
                assignedTo: { id: 'u1', name: 'John Dispatcher' },
              },
            ],
          });
        }
        if (url.includes('/api/teams')) {
          return Promise.resolve([{ id: 'team-1', name: 'Logistics Alpha' }]);
        }
        if (url.includes('/api/categories')) {
          return Promise.resolve([{ id: 'c1', name: 'Operations' }]);
        }
        return Promise.resolve({});
      });

      render(<TeamPage />);
      expect(await screen.findByText('Team Overview')).toBeInTheDocument();
      expect(await screen.findByText('Morning Shift Task')).toBeInTheDocument();

      // 2.5h + 3.5h = 6h
      expect(screen.getByText('Total Duration:')).toBeInTheDocument();
      expect(screen.getByTestId('team-tasks-total-duration')).toHaveTextContent('6h');
    });
  });
});

