import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import AdminOperationsPage from '@/app/(dashboard)/admin/operations/page';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
  },
}));

describe('AdminOperationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders operations overview with team KPI cards and member workloads for COMPANY_ADMIN', async () => {
    const mockData = {
      summary: {
        totalTeams: 2,
        totalMembers: 4,
        totalTasks: 10,
        activeTasks: 7,
        overdueTasks: 2,
        supportRequiredTasks: 1,
        completedTasks: 3,
        totalAllocatedHours: 28.5,
        totalAvailableHours: 160,
      },
      teams: [
        {
          id: 'team-1',
          name: 'Logistics Alpha',
          managerId: 'mgr-1',
          manager: { id: 'mgr-1', name: 'Manager Mike' },
          memberCount: 2,
          stats: {
            totalTasks: 5,
            notStarted: 1,
            inProgress: 2,
            supportRequired: 1,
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
              id: 'user-1',
              name: 'Alice Dispatch',
              email: 'alice@company.com',
              role: 'STAFF',
              isManager: false,
              activeTaskCount: 2,
              allocatedHours: 6.0,
              hoursPerWeek: 40,
              utilisationPercent: 15,
              overdueCount: 1,
            },
          ],
          activeTasks: [
            {
              id: 'task-1',
              title: 'Freight Loading Bay 2',
              status: 'IN_PROGRESS',
              priority: 'HIGH',
              dueDate: new Date(Date.now() + 86400000).toISOString(),
              assignedTo: { name: 'Alice Dispatch' },
            },
          ],
          recentTasks: [],
        },
      ],
    };

    (api.get as any).mockResolvedValue(mockData);

    render(<AdminOperationsPage />);

    await waitFor(() => {
      expect(screen.getByText('Operations Overview')).toBeInTheDocument();
      expect(screen.getByText('Logistics Alpha')).toBeInTheDocument();
      expect(screen.getByText('Manager: Manager Mike')).toBeInTheDocument();
      expect(screen.getByText('Alice Dispatch')).toBeInTheDocument();
      expect(screen.getByText('Freight Loading Bay 2')).toBeInTheDocument();
    });
  });

  it('handles empty state gracefully when no teams exist', async () => {
    (api.get as any).mockResolvedValue({
      summary: {
        totalTeams: 0,
        totalMembers: 0,
        totalTasks: 0,
        activeTasks: 0,
        overdueTasks: 0,
        supportRequiredTasks: 0,
        completedTasks: 0,
        totalAllocatedHours: 0,
        totalAvailableHours: 0,
      },
      teams: [],
    });

    render(<AdminOperationsPage />);

    await waitFor(() => {
      expect(screen.getByText('No teams matching the filter')).toBeInTheDocument();
    });
  });
});
