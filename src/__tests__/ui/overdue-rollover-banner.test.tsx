import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import OverdueRolloverBanner from '@/components/tasks/OverdueRolloverBanner';
import TimelineTaskModal from '@/components/tasks/TimelineTaskModal';
import { TodayTask } from '@/components/tasks/TodayTaskCard';

describe('OverdueRolloverBanner', () => {
  const mockTasks: TodayTask[] = [
    {
      id: 'rollover-1',
      title: 'Customs AWB Backlog',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      estimatedHours: 1.5,
      dueDate: '2026-10-13T16:00:00Z', // Yesterday
      assignedTo: { id: 'u1', name: 'John Doe' },
      team: { id: 't1', name: 'Air Freight' },
    },
    {
      id: 'rollover-2',
      title: 'Dangerous Goods Declaration',
      status: 'SUPPORT_REQUIRED',
      priority: 'HIGH',
      estimatedHours: 2,
      dueDate: '2026-10-12T14:00:00Z', // 2 days ago
      assignedTo: { id: 'u2', name: 'Jane Smith' },
      team: { id: 't1', name: 'Air Freight' },
    },
  ];

  it('renders nothing when rolloverTasks is empty', () => {
    const { container } = render(
      <OverdueRolloverBanner
        rolloverTasks={[]}
        onRescheduleToToday={vi.fn()}
        onCompleteTask={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders rollover task list with Action Required badge', () => {
    render(
      <OverdueRolloverBanner
        rolloverTasks={mockTasks}
        onRescheduleToToday={vi.fn()}
        onCompleteTask={vi.fn()}
      />
    );

    expect(screen.getByText(/2 Overdue Rollover Tasks from Previous Days/i)).toBeInTheDocument();
    expect(screen.getByText('Action Required')).toBeInTheDocument();
    expect(screen.getByText('Customs AWB Backlog')).toBeInTheDocument();
    expect(screen.getByText('Dangerous Goods Declaration')).toBeInTheDocument();
  });

  it('toggles collapse and expand', () => {
    render(
      <OverdueRolloverBanner
        rolloverTasks={mockTasks}
        onRescheduleToToday={vi.fn()}
        onCompleteTask={vi.fn()}
      />
    );

    expect(screen.getByText('Customs AWB Backlog')).toBeInTheDocument();

    // Click Hide Tasks
    const toggleBtn = screen.getByRole('button', { name: /Hide Tasks/i });
    fireEvent.click(toggleBtn);

    expect(screen.queryByText('Customs AWB Backlog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View 2 Tasks/i })).toBeInTheDocument();

    // Click View Tasks to expand again
    fireEvent.click(screen.getByRole('button', { name: /View 2 Tasks/i }));
    expect(screen.getByText('Customs AWB Backlog')).toBeInTheDocument();
  });

  it('triggers onRescheduleToToday and onCompleteTask callbacks', () => {
    const onReschedule = vi.fn();
    const onComplete = vi.fn();

    render(
      <OverdueRolloverBanner
        rolloverTasks={mockTasks}
        onRescheduleToToday={onReschedule}
        onCompleteTask={onComplete}
      />
    );

    const moveBtns = screen.getAllByRole('button', { name: /Move to Today/i });
    fireEvent.click(moveBtns[0]);
    expect(onReschedule).toHaveBeenCalledWith('rollover-1');

    const doneBtns = screen.getAllByRole('button', { name: /Done/i });
    fireEvent.click(doneBtns[1]);
    expect(onComplete).toHaveBeenCalledWith('rollover-2');
  });

  it('renders duration badges (Est: X) on each rollover task card', () => {
    render(
      <OverdueRolloverBanner
        rolloverTasks={mockTasks}
        onRescheduleToToday={vi.fn()}
        onCompleteTask={vi.fn()}
      />
    );

    // mockTasks[0] is 1.5h -> Est: 1h 30m, mockTasks[1] is 2h -> Est: 2h
    expect(screen.getByText('Est: 1h 30m')).toBeInTheDocument();
    expect(screen.getByText('Est: 2h')).toBeInTheDocument();
  });

  it('renders rollover provenance badge in TimelineTaskModal when rolledOverFrom is provided', () => {
    const rolledOverTask: TodayTask = {
      ...mockTasks[0],
      rolledOverFrom: '2026-10-13T16:00:00Z',
    };

    render(
      <TimelineTaskModal
        task={rolledOverTask}
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/Rolled over from/i)).toBeInTheDocument();
  });
});
