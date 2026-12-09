import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import UnifiedTimelineView from '@/components/tasks/UnifiedTimelineView';
import { TodayTask } from '@/components/tasks/TodayTaskCard';

describe('UnifiedTimelineView', () => {
  const baseTime = new Date('2026-10-14T10:00:00Z');

  const mockTeams = [
    {
      id: 'team-ops',
      name: 'Operations Team',
      icon: 'gauge',
      manager: { name: 'Sarah Connor', email: 'sarah@example.com' },
    },
    {
      id: 'team-tech',
      name: 'Tech & Systems',
      icon: 'cpu',
      manager: { name: 'Miles Dyson', email: 'miles@example.com' },
    },
  ];

  it('packs non-overlapping tasks into the same lane and overlapping tasks into separate lanes', () => {
    // Task 1: 08:00 - 09:30 (1.5h duration, due at 09:30)
    // Task 2: 09:30 - 11:00 (1.5h duration, due at 11:00) -> Non-overlapping with Task 1, should share Lane 1
    // Task 3: 09:00 - 10:30 (1.5h duration, due at 10:30) -> Overlaps with Task 1 and Task 2, should go to Lane 2
    const tasks: TodayTask[] = [
      {
        id: 't-1',
        title: 'Morning Checklist',
        status: 'COMPLETE',
        priority: 'MEDIUM',
        estimatedHours: 1.5,
        dueDate: new Date('2026-10-14T09:30:00Z').toISOString(),
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 't-2',
        title: 'Midday Dispatch',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        estimatedHours: 1.5,
        dueDate: new Date('2026-10-14T11:00:00Z').toISOString(),
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 't-3',
        title: 'System Firmware Sync',
        status: 'SUPPORT_REQUIRED',
        priority: 'URGENT',
        estimatedHours: 1.5,
        dueDate: new Date('2026-10-14T10:30:00Z').toISOString(),
        team: { id: 'team-tech', name: 'Tech & Systems' },
      },
    ];

    const { container } = render(
      <UnifiedTimelineView
        tasks={tasks}
        teams={mockTeams}
        currentTime={baseTime}
        mode="unified"
      />
    );

    // Should indicate 3 Milestones and 2 Active Lanes
    expect(screen.getByText(/3 Milestones · 2 Active Lanes/i)).toBeInTheDocument();
    expect(screen.getByText('Morning Checklist')).toBeInTheDocument();
    expect(screen.getByText('Midday Dispatch')).toBeInTheDocument();
    expect(screen.getByText('System Firmware Sync')).toBeInTheDocument();

    // Verify current time marker
    expect(screen.getByText(/NOW/i)).toBeInTheDocument();

    // Verify status legend
    expect(screen.getByText('Status Legend:')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('Complete')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });

  it('renders synchronised swimlanes with team manager and progress in grouped_by_team mode', () => {
    const tasks: TodayTask[] = [
      {
        id: 't-1',
        title: 'Ops Review',
        status: 'COMPLETE',
        priority: 'MEDIUM',
        estimatedHours: 1,
        dueDate: new Date('2026-10-14T09:00:00Z').toISOString(),
        team: { id: 'team-ops', name: 'Operations Team' },
      },
      {
        id: 't-2',
        title: 'Tech Diagnostics',
        status: 'NOT_STARTED',
        priority: 'LOW',
        estimatedHours: 2,
        dueDate: new Date('2026-10-14T14:00:00Z').toISOString(),
        team: { id: 'team-tech', name: 'Tech & Systems' },
      },
    ];

    render(
      <UnifiedTimelineView
        tasks={tasks}
        teams={mockTeams}
        currentTime={baseTime}
        mode="grouped_by_team"
      />
    );

    // Verify team headers and managers
    expect(screen.getByText('Operations Team')).toBeInTheDocument();
    expect(screen.getByText('Tech & Systems')).toBeInTheDocument();
    expect(screen.getByText(/Sarah Connor/i)).toBeInTheDocument();
    expect(screen.getByText(/Miles Dyson/i)).toBeInTheDocument();

    // Both task bubbles should be visible
    expect(screen.getByText('Ops Review')).toBeInTheDocument();
    expect(screen.getByText('Tech Diagnostics')).toBeInTheDocument();
  });

  it('displays overdue styling when task deadline has passed and task is incomplete', () => {
    // Current time is 10:00, task deadline is 09:00 (past) and status is IN_PROGRESS
    const overdueTask: TodayTask = {
      id: 't-overdue',
      title: 'Critical Shipment Clearance',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      estimatedHours: 1,
      dueDate: new Date('2026-10-14T09:00:00Z').toISOString(),
      team: { id: 'team-ops', name: 'Operations Team' },
    };

    render(
      <UnifiedTimelineView
        tasks={[overdueTask]}
        teams={mockTeams}
        currentTime={baseTime}
        mode="unified"
      />
    );

    const taskBtn = screen.getByText('Critical Shipment Clearance').closest('button');
    expect(taskBtn).toHaveClass('bg-red-500');
    expect(screen.getByText(/Overdue by/i)).toBeInTheDocument();
  });
});
