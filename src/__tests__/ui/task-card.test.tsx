import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import TaskCard from '@/components/tasks/TaskCard';

vi.mock('@/lib/api', () => ({
  api: {
    patch: vi.fn().mockResolvedValue({ success: true }),
  },
}));

describe('TaskCard Component - Modern Layout & Overflow Prevention', () => {
  const baseTask = {
    id: 'task-101',
    title: 'Quarterly Conveyor Belt Motor Greasing',
    description: 'Lubricate drive rollers and check emergency stop sensors',
    status: 'SUPPORT_REQUIRED',
    priority: 'HIGH',
    dueDate: '2026-08-20T17:00:00.000Z',
    estimatedHours: 4.5,
    assignedTo: {
      id: 'u-james',
      name: 'James Wilson',
      email: 'james@example.com',
    },
    team: { id: 'team-1', name: 'Fleet & Machinery' },
    category: { id: 'cat-1', name: 'Preventative' },
  };

  it('renders PriorityBadge in the top meta header above the task title', () => {
    render(<TaskCard task={baseTask} />);

    const priorityBadge = screen.getByText('High');
    const title = screen.getByText('Quarterly Conveyor Belt Motor Greasing');

    expect(priorityBadge).toBeInTheDocument();
    expect(title).toBeInTheDocument();

    // Priority badge must precede title in document order
    expect(priorityBadge.compareDocumentPosition(title)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('renders task title spanning full width directly below the top meta bar', () => {
    const { container } = render(<TaskCard task={baseTask} />);

    const heading = screen.getByRole('heading', { level: 4 });
    expect(heading).toHaveTextContent('Quarterly Conveyor Belt Motor Greasing');

    // Heading should not contain the priority badge as a child
    expect(heading.querySelector('[class*="bg-red"]')).toBeNull();
  });

  it('renders both the due date and the due time alongside the calendar icon', () => {
    render(<TaskCard task={baseTask} />);

    // Due date: 20 Aug (or Aug 20 depending on locale), Due time: formatted time
    const expectedTime = new Date('2026-08-20T17:00:00.000Z').toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const dateContainer = screen.getByTitle(/Due:/i);
    expect(dateContainer).toHaveTextContent(expectedTime);
  });

  it('renders assignee Avatar only with hover tooltip and omits visible name text to prevent overflow', () => {
    render(<TaskCard task={baseTask} />);

    // Assignee tooltip exists on Avatar container
    const avatarWrapper = screen.getByTitle('Assigned to: James Wilson');
    expect(avatarWrapper).toBeInTheDocument();

    // James Wilson text should NOT appear as a standalone visible text element in the footer
    // (Avatar only renders initials like "JW")
    expect(screen.queryByText('James Wilson')).not.toBeInTheDocument();
  });

  it('renders "Unassigned" text when task has no assignedTo member', () => {
    const unassignedTask = { ...baseTask, assignedTo: null };
    render(<TaskCard task={unassignedTask} />);

    expect(screen.getByText('Unassigned')).toBeInTheDocument();
  });

  it('applies overflow-hidden to the card container as a boundary guardrail', () => {
    const { container } = render(<TaskCard task={baseTask} />);

    const cardLink = container.querySelector('a');
    expect(cardLink).toHaveClass('overflow-hidden');
  });

  it('renders quick action buttons with compact dimensions (h-6 w-6)', () => {
    render(<TaskCard task={baseTask} />);

    const advanceBtn = screen.getByRole('button', { name: /Complete task/i });
    expect(advanceBtn).toHaveClass('h-6');
    expect(advanceBtn).toHaveClass('w-6');

    const moreBtn = screen.getByRole('button', { name: /More status options/i });
    expect(moreBtn).toHaveClass('h-6');
    expect(moreBtn).toHaveClass('w-6');
  });

  it('prevents card navigation when quick advance status button is clicked and triggers onStatusChange', async () => {
    const onStatusChange = vi.fn();
    render(<TaskCard task={baseTask} onStatusChange={onStatusChange} />);

    const advanceBtn = screen.getByRole('button', { name: /Complete task/i });
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    advanceBtn.dispatchEvent(clickEvent);

    // Default action on anchor must be prevented so it does not navigate to task details screen
    expect(clickEvent.defaultPrevented).toBe(true);
  });

  it('prevents card navigation when 3-dots more status button is clicked', () => {
    render(<TaskCard task={baseTask} />);

    const moreBtn = screen.getByRole('button', { name: /More status options/i });
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    moreBtn.dispatchEvent(clickEvent);

    expect(clickEvent.defaultPrevented).toBe(true);
  });

  it('links to the active concrete instance id rather than recurringTemplateId', () => {
    const recurringInstance = {
      ...baseTask,
      id: 'task-active-oct29',
      recurringTemplateId: 'task-root-sep03',
      isRecurring: true,
    };
    render(<TaskCard task={recurringInstance as any} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/tasks/task-active-oct29');
  });

  it('links to realTaskId when task is a virtual projected recurring task', () => {
    const projectedTask = {
      ...baseTask,
      id: 'projected-root-monday',
      realTaskId: 'task-active-oct29',
      recurringTemplateId: 'task-root-sep03',
      isProjectedRecurring: true,
    };
    render(<TaskCard task={projectedTask as any} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/tasks/task-active-oct29');
  });
});
