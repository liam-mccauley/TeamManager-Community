import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { getFilterPill, pickFilterOption, getFilterOptionLabels, UNSET_PILL_TEXT } from '../lib/filter-pill-helpers';

const mockTeams = [
  {
    id: 'team-1',
    name: 'Alpha Logistics',
    members: [
      { user: { id: 'u-me', name: 'Zack Current' } },
      { user: { id: 'u-charlie', name: 'Charlie Bravo' } },
      { user: { id: 'u-alice', name: 'Alice Adams' } },
    ],
    manager: null,
  },
  {
    id: 'team-2',
    name: 'Beta Warehouse',
    members: [
      { user: { id: 'u-me', name: 'Zack Current' } },
      { user: { id: 'u-bob', name: 'Bob Baker' } },
    ],
    manager: null,
  },
];

const mockTasks = [
  {
    id: 'task-1',
    title: 'Very Long Task Title For Container Unloading Inspection That Needs To Wrap Naturally Across Lines',
    description: 'Detailed description',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    estimatedHours: 3,
    dueDate: new Date().toISOString(),
    assignedTo: { id: 'u-alice', name: 'Alice Adams' },
    team: { id: 'team-1', name: 'Alpha Logistics' },
  },
  {
    id: 'task-2',
    title: 'Short Task Title',
    description: 'Description',
    status: 'NOT_STARTED',
    priority: 'LOW',
    estimatedHours: 1,
    dueDate: new Date().toISOString(),
    assignedTo: { id: 'u-bob', name: 'Bob Baker' },
    team: { id: 'team-2', name: 'Beta Warehouse' },
  },
];

let capturedTeamUrl = '';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/users/me')) {
        return Promise.resolve({ id: 'u-me', name: 'Zack Current', role: 'STAFF' });
      }
      if (url.includes('/api/teams')) {
        capturedTeamUrl = url;
        return Promise.resolve(mockTeams);
      }
      if (url.includes('/api/tasks')) {
        return Promise.resolve(mockTasks);
      }
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/users')) {
        // Returns all company users including one from an inaccessible team
        return Promise.resolve([
          { id: 'u-me', name: 'Zack Current' },
          { id: 'u-charlie', name: 'Charlie Bravo' },
          { id: 'u-alice', name: 'Alice Adams' },
          { id: 'u-bob', name: 'Bob Baker' },
          { id: 'u-dave', name: 'Dave Driver' }, // Inaccessible team only
        ]);
      }
      return Promise.resolve([]);
    }),
    patch: vi.fn().mockResolvedValue({ success: true }),
  },
}));

import TasksPage from '@/app/(dashboard)/tasks/page';

describe('Employee Tasks Screen Scoping, Alphabetical Sorting & Layout', () => {
  beforeEach(() => {
    capturedTeamUrl = '';
  });

  it('requests hierarchical teams using /api/teams?hierarchical=true', async () => {
    render(<TasksPage />);
    await waitFor(() => {
      expect(capturedTeamUrl).toContain('/api/teams?hierarchical=true');
    });
  });

  it('displays employee options in alphabetical order (A-Z) and excludes colleagues from inaccessible teams', async () => {
    render(<TasksPage />);
    expect(await screen.findByText(/Very Long Task Title/i)).toBeInTheDocument();

    const assigneePill = getFilterPill('Assignee');
    expect(assigneePill).toHaveTextContent('Assignee: ★ Assigned to Me');
    const options = getFilterOptionLabels('Assignee');

    // Should include special options first
    expect(options[0]).toBe('All Assignees');
    expect(options[1]).toBe('★ Assigned to Me');

    // Remaining options must be alphabetical A-Z from accessible teams:
    // Alice Adams, Bob Baker, Charlie Bravo
    const memberOptions = options.slice(2);
    expect(memberOptions).toEqual(['Alice Adams', 'Bob Baker', 'Charlie Bravo']);

    // Dave Driver from an inaccessible team must NOT be in the options
    expect(options).not.toContain('Dave Driver');
  });

  it('scopes employee options to only members of the selected team when a team is selected', async () => {
    render(<TasksPage />);
    expect(await screen.findByText(/Very Long Task Title/i)).toBeInTheDocument();

    // Select Beta Warehouse (team-2)
    pickFilterOption('Team', 'Beta Warehouse');

    expect(getFilterPill('Assignee')).toHaveTextContent('Assignee: ★ Assigned to Me');
    const options = getFilterOptionLabels('Assignee');

    // team-2 only has Zack Current (me) and Bob Baker
    const memberOptions = options.slice(2);
    expect(memberOptions).toEqual(['Bob Baker']);
    expect(options).not.toContain('Alice Adams');
    expect(options).not.toContain('Charlie Bravo');
  });

  it('automatically resets the assignee filter when switching to a team that does not contain the selected employee', async () => {
    render(<TasksPage />);
    expect(await screen.findByText(/Very Long Task Title/i)).toBeInTheDocument();

    // 1. Select Alpha Logistics (team-1)
    pickFilterOption('Team', 'Alpha Logistics');

    // 2. Select Alice Adams (u-alice) who is only in team-1
    pickFilterOption('Assignee', 'Alice Adams');
    expect(getFilterPill('Assignee')).toHaveTextContent('Assignee: Alice Adams');

    // 3. Switch to Beta Warehouse (team-2) where Alice Adams is NOT a member
    pickFilterOption('Team', 'Beta Warehouse');

    // 4. Assignee filter should automatically reset to All Assignees (pill shows bare facet name)
    expect(getFilterPill('Assignee')).toHaveTextContent(UNSET_PILL_TEXT('Assignee'));
  });

  it('renders task title in the table without truncate and with text-wrapping classes', async () => {
    render(<TasksPage />);
    const taskLink = await screen.findByRole('link', { name: /Very Long Task Title/i });

    // Should NOT have truncate class
    expect(taskLink).not.toHaveClass('truncate');
    // Should have text-wrapping classes
    expect(taskLink.className).toMatch(/break-words|whitespace-normal/);
  });
});
