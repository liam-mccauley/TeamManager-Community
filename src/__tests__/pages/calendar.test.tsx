import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/tasks')) {
        return Promise.resolve([
          {
            id: 'task-c1',
            title: 'Schedule Cargo Plane B',
            status: 'IN_PROGRESS',
            priority: 'HIGH',
            estimatedHours: 2,
            dueDate: new Date().toISOString(),
            assignedTo: { name: 'Alex Flight' },
          },
        ]);
      }
      if (url.includes('/api/teams')) return Promise.resolve([
        { id: 't1', name: 'Air Freight' },
        { id: 't2', name: 'Ocean Shipping' },
      ]);
      return Promise.resolve([]);
    }),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@fullcalendar/react', () => ({
  default: function MockFullCalendar(props: any) {
    return (
      <div data-testid="fullcalendar-mock">
        {props.events?.map((e: any) => (
          <div key={e.id} data-testid={`event-${e.id}`} data-start={e.start} data-end={e.end}>
            {e.title}
          </div>
        ))}
      </div>
    );
  },
}));
vi.mock('@fullcalendar/daygrid', () => ({ default: {} }));
vi.mock('@fullcalendar/timegrid', () => ({ default: {} }));
vi.mock('@fullcalendar/interaction', () => ({ default: {} }));

import { api } from '@/lib/api';
import CalendarPage from '@/app/(dashboard)/calendar/page';

describe('CalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders heading and fullcalendar with events calculated backwards from dueDate and defaults to My Tasks', async () => {
    render(<CalendarPage />);
    expect(await screen.findByText('Operations Calendar')).toBeInTheDocument();
    expect(await screen.findByTestId('fullcalendar-mock')).toBeInTheDocument();
    const eventEl = screen.getByTestId('event-task-c1');
    expect(eventEl).toBeInTheDocument();
    expect(eventEl).toHaveTextContent('Schedule Cargo Plane B');

    const start = new Date(eventEl.getAttribute('data-start')!).getTime();
    const end = new Date(eventEl.getAttribute('data-end')!).getTime();
    // 2 hours = 7200000 ms
    expect(end - start).toBe(2 * 3600000);

    // Initial fetch should query assignedTo=me and default first team (t1)
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('assignedTo=me'));
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('teamId=t1'));
    });
  });

  it('allows toggling between My Tasks and Entire Team', async () => {
    render(<CalendarPage />);
    expect(await screen.findByText('Operations Calendar')).toBeInTheDocument();

    const entireTeamBtn = screen.getByRole('button', { name: /Entire Team/i });
    fireEvent.click(entireTeamBtn);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('teamId=t1'));
    });
  });

  it('persists selected team to localStorage and loads saved team', async () => {
    localStorage.setItem('team_manager_default_team_id', 't2');
    render(<CalendarPage />);
    expect(await screen.findByText('Operations Calendar')).toBeInTheDocument();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('teamId=t2'));
    });

    const selectEl = screen.getByRole('combobox');
    fireEvent.change(selectEl, { target: { value: 't1' } });

    expect(localStorage.getItem('team_manager_default_team_id')).toBe('t1');
  });

  it('provides a Sync Now button that triggers immediate calendar re-fetch', async () => {
    render(<CalendarPage />);
    expect(await screen.findByText('Operations Calendar')).toBeInTheDocument();

    const syncBtn = screen.getByRole('button', { name: /Sync Now|Refresh Calendar/i });
    expect(syncBtn).toBeInTheDocument();
    await waitFor(() => expect(syncBtn).not.toBeDisabled());

    // Clear calls count
    (api.get as any).mockClear();

    fireEvent.click(syncBtn);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/tasks'));
    });
  });

  it('automatically refreshes calendar tasks when window regains focus', async () => {
    render(<CalendarPage />);
    expect(await screen.findByText('Operations Calendar')).toBeInTheDocument();

    (api.get as any).mockClear();

    // Simulate returning to tab
    fireEvent(window, new Event('focus'));

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/tasks'));
    });
  });
});

