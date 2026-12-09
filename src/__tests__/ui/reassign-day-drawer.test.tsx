import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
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
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe('Reassign Day Drawer & /team Member Card Wiring', () => {
  const todayDateKey = new Date().toISOString().split('T')[0];

  const mockLeaderUser = {
    id: 'user-leader',
    name: 'Liam Leader',
    role: 'USER',
    isTeamLeader: true,
    ledTeamIds: ['team-1'],
    skillsEnabled: true,
  };

  const mockRegularUser = {
    id: 'user-regular',
    name: 'Reggie Regular',
    role: 'USER',
    isTeamLeader: false,
    ledTeamIds: [],
    canReallocateTasks: false,
    skillsEnabled: true,
  };

  const mockWorkloadData = {
    team: {
      id: 'team-1',
      name: 'Operations Alpha',
      leaderIds: ['user-leader'],
      managerId: 'user-leader',
      manager: { id: 'user-leader', name: 'Liam Leader' },
    },
    unallocatedCount: 0,
    unallocatedTasks: [],
    rollingDays: [
      {
        index: 0,
        key: todayDateKey,
        dateKey: todayDateKey,
        dayKey: 'thursday',
        dayIndex: 4,
        isToday: true,
        label: 'THU 29 • Today',
        shortLabel: 'Thu',
        fullLabel: 'Thursday, 29 (Today)',
        dayName: 'Thursday',
      },
    ],
    membersWorkload: [
      {
        user: {
          id: 'bob',
          name: 'Bob',
          role: 'USER',
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          hoursPerWeek: 40,
        },
        availableHours: 35,
        allocatedHours: 5.5,
        taskCount: 3,
        dailyCapacity: {
          [todayDateKey]: {
            dateKey: todayDateKey,
            dayKey: 'thursday',
            allocatedHours: 5.5,
            availableHours: 7,
            completedHours: 0,
            projectHours: 5.5,
            recurringHours: 0,
            taskCount: 3,
            completedTaskCount: 0,
          },
        },
      },
      {
        user: {
          id: 'alice',
          name: 'Alice',
          role: 'USER',
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          hoursPerWeek: 40,
        },
        availableHours: 35,
        allocatedHours: 2,
        taskCount: 1,
        dailyCapacity: {
          [todayDateKey]: {
            dateKey: todayDateKey,
            dayKey: 'thursday',
            allocatedHours: 2,
            availableHours: 7,
            completedHours: 0,
            projectHours: 2,
            recurringHours: 0,
            taskCount: 1,
            completedTaskCount: 0,
          },
        },
      },
      {
        user: {
          id: 'charlie',
          name: 'Charlie',
          role: 'USER',
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          hoursPerWeek: 40,
        },
        availableHours: 35,
        allocatedHours: 1,
        taskCount: 1,
        dailyCapacity: {
          [todayDateKey]: {
            dateKey: todayDateKey,
            dayKey: 'thursday',
            allocatedHours: 1,
            availableHours: 7,
            completedHours: 0,
            projectHours: 1,
            recurringHours: 0,
            taskCount: 1,
            completedTaskCount: 0,
          },
        },
      },
    ],
    teamTasks: [],
  };

  const mockPreviewPayload = {
    user: { id: 'bob', name: 'Bob' },
    date: todayDateKey,
    confidentialCount: 2,
    candidates: [
      {
        userId: 'alice',
        userName: 'Alice',
        availableHours: 7,
        allocatedHours: 2,
        isOnLeave: false,
        skillIds: ['sk-1'],
      },
      {
        userId: 'charlie',
        userName: 'Charlie',
        availableHours: 7,
        allocatedHours: 1,
        isOnLeave: false,
        skillIds: [],
      },
    ],
    tasks: [
      {
        id: 't-1',
        title: 'Bay 4 Unload',
        priority: 'URGENT',
        status: 'IN_PROGRESS',
        dueDate: '2026-10-29T11:00:00.000Z',
        estimatedHours: 2,
        role: 'ASSIGNEE',
        isOverdue: false,
        isRecurring: false,
        assignedToId: 'bob',
        assignedToName: 'Bob',
        requiredSkills: [{ id: 'sk-1', name: 'Forklift' }],
        suggestedToUserId: 'alice',
        suggestedToUserName: 'Alice',
        candidateSuggestions: [],
      },
      {
        id: 't-2',
        title: 'Yesterday Rollover Check',
        priority: 'HIGH',
        status: 'NOT_STARTED',
        dueDate: '2026-10-28T15:00:00.000Z',
        estimatedHours: 1.5,
        role: 'ASSIGNEE',
        isOverdue: true,
        isRecurring: true,
        assignedToId: 'bob',
        assignedToName: 'Bob',
        requiredSkills: [],
        suggestedToUserId: 'charlie',
        suggestedToUserName: 'Charlie',
        candidateSuggestions: [],
      },
      {
        id: 't-3',
        title: 'Shared Safety Walk',
        priority: 'MEDIUM',
        status: 'NOT_STARTED',
        dueDate: '2026-10-29T16:00:00.000Z',
        estimatedHours: 1,
        role: 'COLLABORATOR',
        isOverdue: false,
        isRecurring: false,
        assignedToId: 'alice',
        assignedToName: 'Alice',
        requiredSkills: [],
        suggestedToUserId: 'charlie',
        suggestedToUserName: 'Charlie',
        candidateSuggestions: [],
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const setupLeaderMocks = (previewResponse: any = mockPreviewPayload) => {
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/workload/team/')) return Promise.resolve(mockWorkloadData);
      if (url.includes('/api/teams')) {
        return Promise.resolve([
          { id: 'team-1', name: 'Operations Alpha', leaderIds: ['user-leader'], managerId: 'user-leader' },
        ]);
      }
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/users/me')) return Promise.resolve(mockLeaderUser);
      return Promise.resolve([]);
    });

    (api.post as any).mockImplementation((url: string) => {
      if (url.includes('/reassign-day/preview')) return Promise.resolve(previewResponse);
      if (url.includes('/reassign-day/apply')) return Promise.resolve({ success: true, appliedCount: 3 });
      return Promise.resolve({});
    });
  };

  it('shows Reassign Day button on each member card for a leader, disables it when All Dates is selected, and hides it for non-leaders', async () => {
    setupLeaderMocks();
    const { unmount } = render(<TeamPage />);

    const bobBtn = await screen.findByTestId('reassign-day-bob');
    const aliceBtn = screen.getByTestId('reassign-day-alice');
    expect(bobBtn).toBeInTheDocument();
    expect(aliceBtn).toBeInTheDocument();
    expect(bobBtn).not.toBeDisabled();

    // Switch to "All Dates"
    fireEvent.click(screen.getByRole('button', { name: 'All Dates' }));
    expect(screen.getByTestId('reassign-day-bob')).toBeDisabled();

    unmount();

    // Render as non-leader without rebalance rights
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/workload/team/')) {
        return Promise.resolve({
          ...mockWorkloadData,
          team: { ...mockWorkloadData.team, leaderIds: ['other-user'], managerId: 'other-user' },
        });
      }
      if (url.includes('/api/teams')) {
        return Promise.resolve([{ id: 'team-1', name: 'Operations Alpha', leaderIds: ['other-user'] }]);
      }
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/users/me')) return Promise.resolve(mockRegularUser);
      return Promise.resolve([]);
    });

    render(<TeamPage />);
    await screen.findAllByText('Bob');
    expect(screen.queryByTestId('reassign-day-bob')).not.toBeInTheDocument();
  });

  it('opens ReassignDayDrawer on click, displays role/overdue/recurring badges, excludes Bob from recipient options, shows confidential notice, and contains no absence/reason fields', async () => {
    setupLeaderMocks();
    render(<TeamPage />);

    const bobBtn = await screen.findByTestId('reassign-day-bob');
    fireEvent.click(bobBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText(/Reassign Bob's tasks/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/api/workload/team/team-1/reassign-day/preview',
        { userId: 'bob', date: todayDateKey }
      );
    });

    // Tasks and badges
    expect(await within(dialog).findByText('Bay 4 Unload')).toBeInTheDocument();
    expect(within(dialog).getByText('Yesterday Rollover Check')).toBeInTheDocument();
    expect(within(dialog).getByText('Shared Safety Walk')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/Assigned/i).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText(/Collaborator/i).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText(/Overdue/i).length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText(/Recurring/i).length).toBeGreaterThan(0);

    // Confidential notice
    expect(within(dialog).getByText(/2 confidential tasks not included/i)).toBeInTheDocument();

    // Recipient selects pre-filled and exclude Bob
    const selectT1 = within(dialog).getByTestId('recipient-select-t-1') as HTMLSelectElement;
    expect(selectT1.value).toBe('alice');
    const optionValues = Array.from(selectT1.options).map((o) => o.value);
    expect(optionValues).toContain('alice');
    expect(optionValues).toContain('charlie');
    expect(optionValues).toContain(''); // Team Unallocated queue
    expect(optionValues).not.toContain('bob');

    // GDPR check: no words like absent, sick, leave reason, or reason input
    const drawerText = dialog.textContent || '';
    expect(drawerText).not.toMatch(/absent|sick|leave reason/i);
    expect(within(dialog).queryByPlaceholderText(/reason/i)).not.toBeInTheDocument();
  });

  it('supports editing recipients, reviewing summary, going Back without losing edits, and confirming reassignment', async () => {
    setupLeaderMocks();
    render(<TeamPage />);

    fireEvent.click(await screen.findByTestId('reassign-day-bob'));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Bay 4 Unload');

    // Override t-1 recipient to Team Unallocated queue ('')
    const selectT1 = within(dialog).getByTestId('recipient-select-t-1') as HTMLSelectElement;
    fireEvent.change(selectT1, { target: { value: '' } });
    expect(selectT1.value).toBe('');

    // Click Review
    fireEvent.click(within(dialog).getByRole('button', { name: /Review/i }));

    // Confirm step shows summary and button "Confirm reassignment of 3 tasks"
    const confirmBtn = await within(dialog).findByRole('button', {
      name: /Confirm reassignment of 3 tasks/i,
    });
    expect(confirmBtn).toBeInTheDocument();
    expect(within(dialog).getByText(/Team Unallocated queue/i)).toBeInTheDocument();

    // Click Back and verify override is preserved
    fireEvent.click(within(dialog).getByRole('button', { name: /Back/i }));
    const selectT1AfterBack = within(dialog).getByTestId('recipient-select-t-1') as HTMLSelectElement;
    expect(selectT1AfterBack.value).toBe('');

    // Go back to Review and Confirm
    fireEvent.click(within(dialog).getByRole('button', { name: /Review/i }));
    fireEvent.click(
      await within(dialog).findByRole('button', { name: /Confirm reassignment of 3 tasks/i })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/api/workload/team/team-1/reassign-day/apply',
        {
          userId: 'bob',
          date: todayDateKey,
          moves: [
            { taskId: 't-1', role: 'ASSIGNEE', toUserId: null },
            { taskId: 't-2', role: 'ASSIGNEE', toUserId: 'charlie' },
            { taskId: 't-3', role: 'COLLABORATOR', toUserId: 'charlie' },
          ],
        }
      );
    });
  });

  it('renders empty state when member has no reassignable tasks and closes on Escape or Cancel without calling apply', async () => {
    setupLeaderMocks({
      user: { id: 'bob', name: 'Bob' },
      date: todayDateKey,
      confidentialCount: 0,
      candidates: [],
      tasks: [],
    });

    render(<TeamPage />);
    fireEvent.click(await screen.findByTestId('reassign-day-bob'));

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/Bob has no reassignable tasks for this day\./i)
    ).toBeInTheDocument();

    // Press Escape to close
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.post).not.toHaveBeenCalledWith(
      expect.stringContaining('/reassign-day/apply'),
      expect.anything()
    );
  });
});
