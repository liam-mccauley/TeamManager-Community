import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Mock NextAuth
vi.mock('@/lib/auth', () => ({
  auth: vi.fn().mockResolvedValue({
    user: {
      id: 'user-1',
      name: 'John Logistics',
      email: 'john@logistics.com',
      role: 'MANAGER',
      siteId: 'site-1',
    },
  }),
}));

// Mock db
vi.mock('@/lib/db', () => ({
  db: {
    task: {
      count: vi.fn().mockResolvedValue(5),
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'task-1',
          title: 'Dispatch Order #1042',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          dueDate: new Date(Date.now() + 86400000),
          estimatedHours: 2.5,
          assignedTo: { name: 'John Logistics' },
        },
        {
          id: 'task-2',
          title: 'Inspect Warehouse Bay 3',
          status: 'NOT_STARTED',
          priority: 'URGENT',
          dueDate: new Date(Date.now() - 3600000), // Overdue
          estimatedHours: 1.0,
          assignedTo: { name: 'John Logistics' },
        },
      ]),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'user-1',
        name: 'John Logistics',
        email: 'john@logistics.com',
        role: 'MANAGER',
        hoursPerWeek: 40,
        memberships: [],
      }),
    },
    platformSetting: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
  },
}));

import DashboardPage from '@/app/(dashboard)/dashboard/page';

describe('DashboardPage', () => {
  it('renders welcome back message with user name', async () => {
    const Component = await DashboardPage();
    render(Component);
    expect(screen.getByText(/Welcome back, John Logistics/i)).toBeInTheDocument();
  });

  it('renders active task count and stats', async () => {
    const Component = await DashboardPage();
    render(Component);
    expect(screen.getByText('Active Tasks')).toBeInTheDocument();
    expect(screen.getByText('Dispatch Order #1042')).toBeInTheDocument();
    expect(screen.getByText('Inspect Warehouse Bay 3')).toBeInTheDocument();
  });
});
