import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import MemberDrillDownView from '@/components/dashboard/MemberDrillDownView';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
    post: vi.fn(),
  },
}));

describe('Manager Member Drill-Down & Task Reallocation UI', () => {
  const mockMember = {
    id: 'user-alice',
    name: 'Alice Johnson',
    email: 'alice@example.com',
    role: 'STAFF',
    shiftStart: '08:00',
    shiftEnd: '16:00',
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    hoursPerWeek: 40,
    company: { name: 'Acme Logistics' },
    teams: [{ team: { id: 'team-ops', name: 'Operations' } }],
  };

  const mockTasks = [
    {
      id: 'task-101',
      title: 'Inspect Inventory Bay A',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      dueDate: new Date(Date.now() + 86400000).toISOString(),
      estimatedHours: 4,
      team: { name: 'Operations' },
    },
    {
      id: 'task-102',
      title: 'Dispatch Order #9021',
      status: 'NOT_STARTED',
      priority: 'MEDIUM',
      dueDate: new Date(Date.now() + 172800000).toISOString(),
      estimatedHours: 2,
      team: { name: 'Operations' },
    },
  ];

  const mockEligibleAssignees = [
    {
      id: 'user-alice',
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'STAFF',
    },
    {
      id: 'user-bob',
      name: 'Bob Smith',
      email: 'bob@example.com',
      role: 'STAFF',
    },
    {
      id: 'user-carol',
      name: 'Carol Danvers',
      email: 'carol@example.com',
      role: 'STAFF',
    },
  ];

  const mockSchedule = {
    date: '2026-08-15',
    shiftStart: '08:00',
    shiftEnd: '16:00',
    tasks: [
      {
        start: '08:00',
        end: '12:00',
        task: { title: 'Inspect Inventory Bay A', estimatedHours: 4 },
      },
    ],
    freeSlots: [
      {
        start: '12:00',
        end: '16:00',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders member profile, capacity stats, and assigned tasks', () => {
    render(
      <MemberDrillDownView
        member={mockMember}
        initialTasks={mockTasks}
        eligibleAssignees={mockEligibleAssignees}
        initialSchedule={mockSchedule}
      />
    );

    expect(screen.getByText('Alice Johnson')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText(/shift: 08:00 - 16:00/i)).toBeInTheDocument();
    expect(screen.getAllByText('Inspect Inventory Bay A').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Dispatch Order #9021')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /reassign/i })).toHaveLength(2);
  });

  it('renders daily shift timeline with task blocks and free time slots', () => {
    render(
      <MemberDrillDownView
        member={mockMember}
        initialTasks={mockTasks}
        eligibleAssignees={mockEligibleAssignees}
        initialSchedule={mockSchedule}
      />
    );

    expect(screen.getByText(/daily shift timeline/i)).toBeInTheDocument();
    expect(screen.getByText('08:00 - 12:00')).toBeInTheDocument();
    expect(screen.getByText('12:00 - 16:00')).toBeInTheDocument();
    expect(screen.getByText(/available free time/i)).toBeInTheDocument();
  });

  it('opens reassignment modal and reallocates task to selected team member', async () => {
    vi.mocked(api.patch).mockResolvedValueOnce({ success: true } as any);
    vi.mocked(api.get).mockResolvedValueOnce({
      ...mockSchedule,
      tasks: [],
      freeSlots: [{ start: '08:00', end: '16:00' }],
    } as any);

    render(
      <MemberDrillDownView
        member={mockMember}
        initialTasks={mockTasks}
        eligibleAssignees={mockEligibleAssignees}
        initialSchedule={mockSchedule}
      />
    );

    // Click Reassign on task-101
    const reassignButtons = screen.getAllByRole('button', { name: /reassign/i });
    fireEvent.click(reassignButtons[0]);

    // Modal opens with Target Task details
    expect(screen.getByText('Reallocate Task')).toBeInTheDocument();
    expect(screen.getByText(/currently assigned to: alice johnson/i)).toBeInTheDocument();

    // Select Bob Smith
    const selectEl = screen.getByRole('combobox');
    fireEvent.change(selectEl, { target: { value: 'user-bob' } });

    // Submit reassignment
    const submitBtn = screen.getByRole('button', { name: /confirm reassignment/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/task-101/reassign', {
        newAssigneeId: 'user-bob',
      });
    });

    // Check success message appears
    await waitFor(() => {
      expect(screen.getByText(/task successfully reassigned to bob smith/i)).toBeInTheDocument();
    });
  });
});
