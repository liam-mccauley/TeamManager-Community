import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { pickFilterOption } from '../lib/filter-pill-helpers';
import { api } from '@/lib/api';

const defaultGet = (url: string) => {
  if (url.includes('/api/tasks')) {
    const now = new Date();
    const overdueDate = new Date(now.getTime() - 2 * 3600000); // 2 hours ago
    const upcomingDate = new Date(now.getTime() + 3 * 3600000); // in 3 hours

    return Promise.resolve([
      {
        id: 'task-air-1',
        title: 'LHR Flight AWB Manifest',
        description: 'Verify Airway Bill manifest for Flight BA178',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        estimatedHours: 1.5,
        dueDate: overdueDate.toISOString(),
        assignedTo: { id: 'user-1', name: 'Air Freight Lead' },
        team: { id: 'team-air', name: 'Air Operations Desk' },
        category: { id: 'cat-air', name: 'Air Documentation' },
      },
      {
        id: 'task-ocean-1',
        title: 'Felixstowe Vessel VGM Filing',
        description: 'Submit Verified Gross Mass for 40ft container MSCU123456',
        status: 'COMPLETE',
        priority: 'HIGH',
        estimatedHours: 0.5,
        dueDate: upcomingDate.toISOString(),
        completedAt: new Date().toISOString(),
        assignedTo: { id: 'user-2', name: 'Ocean Coordinator' },
        team: { id: 'team-ocean', name: 'Ocean Freight Desk' },
        category: { id: 'cat-ocean', name: 'Customs & Gate-In' },
      },
    ]);
  }
  if (url.includes('/api/teams')) {
    return Promise.resolve([
      { id: 'team-air', name: 'Air Operations Desk' },
      { id: 'team-ocean', name: 'Ocean Freight Desk' },
    ]);
  }
  if (url.includes('/api/categories')) return Promise.resolve([]);
  return Promise.resolve([]);
};

// Mock api helper
vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn().mockResolvedValue({ success: true }),
    post: vi.fn().mockResolvedValue({ id: 'task-new' }),
  },
}));

import TodayPlanVsActualPage from '@/app/(dashboard)/tasks/today/page';

describe('TodayPlanVsActualPage', () => {
  beforeEach(() => {
    (api.get as any).mockImplementation(defaultGet);
  });
  it('renders heading, live operational clock, metrics HUD, and team grouped tasks', async () => {
    render(<TodayPlanVsActualPage />);

    expect(await screen.findByText(/Today's Plan vs. Actual Execution/i)).toBeInTheDocument();
    expect((await screen.findAllByText('Air Operations Desk')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ocean Freight Desk').length).toBeGreaterThan(0);
    expect(screen.getByText('LHR Flight AWB Manifest')).toBeInTheDocument();
    expect(screen.getByText('Felixstowe Vessel VGM Filing')).toBeInTheDocument();

    // Check Plan vs Actual Badges
    expect(screen.getByText(/Overdue by/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Done/i).length).toBeGreaterThan(0);
  });

  it('switches between Group by Team and Unified Chronological Timeline view', async () => {
    render(<TodayPlanVsActualPage />);

    const timelineBtn = await screen.findByRole('button', { name: /Unified Timeline/i });
    fireEvent.click(timelineBtn);

    expect(screen.getByText(/Unified Chronological Target Timeline/i)).toBeInTheDocument();
    expect(screen.getByText('LHR Flight AWB Manifest')).toBeInTheDocument();
  });

  it('opens task details modal on clicking a task bubble and shows manager and assignment', async () => {
    render(<TodayPlanVsActualPage />);

    // Click task bubble
    const taskBubble = await screen.findByText('LHR Flight AWB Manifest');
    fireEvent.click(taskBubble);

    // Modal should now be open
    expect(screen.getByText('Task Details')).toBeInTheDocument();
    expect(screen.getByText('Scheduled Working Window')).toBeInTheDocument();
    expect(screen.getAllByText('Air Operations Desk').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Air Freight Lead')).toBeInTheDocument();
    expect(screen.getByText(/View Full Task Workspace/i)).toBeInTheDocument();

    // Close modal
    const closeBtns = screen.getAllByRole('button', { name: /Close/i });
    fireEvent.click(closeBtns[0]);
    expect(screen.queryByText('Scheduled Working Window')).not.toBeInTheDocument();
  });

  it('preserves original time of day (hours and minutes) when moving rollover task to Today', async () => {
    const origDueDate = new Date('2026-10-12T15:45:00.000Z');
    const rolloverTask = {
      id: 'task-rollover-due-time',
      title: 'Overdue Cargo Release',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      estimatedHours: 2.0,
      dueDate: origDueDate.toISOString(),
      assignedTo: { id: 'user-1', name: 'Air Freight Lead' },
      team: { id: 'team-air', name: 'Air Operations Desk' },
    };

    const { api } = await import('@/lib/api');
    (api.patch as any).mockClear();

    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/api/tasks')) {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const parsed = new URL(url, 'http://localhost');
        const dueDateTo = parsed.searchParams.get('dueDateTo');
        // Rollover query has dueDateTo <= startOfDay
        if (dueDateTo && new Date(dueDateTo).getTime() <= startOfDay.getTime() + 1000) {
          return Promise.resolve([rolloverTask]);
        }
        return Promise.resolve([]);
      }
      if (url.includes('/api/teams')) return Promise.resolve([{ id: 'team-air', name: 'Air Operations Desk' }]);
      if (url.includes('/api/categories')) return Promise.resolve([]);
      return Promise.resolve([]);
    });

    render(<TodayPlanVsActualPage />);

    expect(await screen.findByText('Overdue Cargo Release')).toBeInTheDocument();
    const moveBtn = screen.getByRole('button', { name: /Move to Today/i });
    fireEvent.click(moveBtn);

    expect(api.patch).toHaveBeenCalledWith(
      '/api/tasks/task-rollover-due-time',
      expect.objectContaining({
        dueDate: expect.any(String),
      })
    );

    const patchedCall = (api.patch as any).mock.calls.find(
      (call: any[]) => call[0] === '/api/tasks/task-rollover-due-time'
    );
    const patchedDueDate = new Date(patchedCall[1].dueDate);

    expect(patchedDueDate.getHours()).toBe(origDueDate.getHours());
    expect(patchedDueDate.getMinutes()).toBe(origDueDate.getMinutes());
    const today = new Date();
    expect(patchedDueDate.getDate()).toBe(today.getDate());
    expect(patchedDueDate.getMonth()).toBe(today.getMonth());
  });

  it('updates scorecards when a user selects a team filter', async () => {
    render(<TodayPlanVsActualPage />);

    // Wait for tasks to load
    expect(await screen.findByText('LHR Flight AWB Manifest')).toBeInTheDocument();

    const getScheduledCard = () => screen.getByText("Total day's volume").closest('div');
    const getOnTimeCard = () => screen.getByText('Met target window').closest('div');
    const getOverdueCard = () => screen.getByText('Missed target cut-off').closest('div');

    // Verify company-wide initial scorecards (total 2 tasks: 1 overdue Air task, 1 completed on-time Ocean task)
    expect(within(getScheduledCard()!).getByText('2')).toBeInTheDocument();
    expect(within(getOnTimeCard()!).getByText('1')).toBeInTheDocument();
    expect(within(getOverdueCard()!).getByText('1')).toBeInTheDocument();

    // Select Air Operations Desk
    pickFilterOption('Team', 'Air Operations Desk');

    // Scorecards should update for Air Operations Desk (1 task: 1 overdue, 0 done on time)
    expect(within(getScheduledCard()!).getByText('1')).toBeInTheDocument();
    expect(within(getOverdueCard()!).getByText('1')).toBeInTheDocument();
    expect(within(getOnTimeCard()!).getByText('0')).toBeInTheDocument();

    // Select Ocean Freight Desk
    pickFilterOption('Team', 'Ocean Freight Desk');

    // Scorecards should update for Ocean Freight Desk (1 task: 0 overdue, 1 done on time)
    expect(within(getScheduledCard()!).getByText('1')).toBeInTheDocument();
    expect(within(getOverdueCard()!).getByText('0')).toBeInTheDocument();
    expect(within(getOnTimeCard()!).getByText('1')).toBeInTheDocument();

    // Reset back to All Teams
    pickFilterOption('Team', 'All Teams');
    expect(within(getScheduledCard()!).getByText('2')).toBeInTheDocument();
    expect(within(getOverdueCard()!).getByText('1')).toBeInTheDocument();
    expect(within(getOnTimeCard()!).getByText('1')).toBeInTheDocument();
  });
});

