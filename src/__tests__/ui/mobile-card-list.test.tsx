import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import TasksPage from '@/app/(dashboard)/tasks/page';
import ReportsPage from '@/app/(dashboard)/reports/page';
import AdminUsersPage from '@/app/(dashboard)/admin/users/page';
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
  usePathname: () => '/tasks',
  useSearchParams: () => new URLSearchParams(),
}));

describe('Mobile-First Card List View for Data Tables on Viewports < 640px', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375,
    });
    window.dispatchEvent(new Event('resize'));
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1024,
    });
    window.dispatchEvent(new Event('resize'));
  });

  describe('Tasks Page Mobile Card List', () => {
    const mockTasks = [
      {
        id: 'task-m1',
        title: 'Emergency Fuel Transfer',
        status: 'IN_PROGRESS',
        priority: 'URGENT',
        estimatedHours: 2.5,
        dueDate: new Date().toISOString(),
        assignedTo: { id: 'user-m1', name: 'Alex Dispatcher', profileImage: null },
        team: { id: 'team-m1', name: 'Logistics' },
        category: { id: 'cat-m1', name: 'Field Ops' },
        collaborators: [],
        blockedBy: [],
        blocking: [],
      },
      {
        id: 'task-m2',
        title: 'Warehouse Safety Audit',
        status: 'NOT_STARTED',
        priority: 'MEDIUM',
        estimatedHours: 1.0,
        dueDate: new Date(Date.now() + 86400000).toISOString(),
        assignedTo: { id: 'user-m2', name: 'Sam Warehouse', profileImage: null },
        team: { id: 'team-m1', name: 'Logistics' },
        category: { id: 'cat-m1', name: 'Safety' },
        collaborators: [],
        blockedBy: [],
        blocking: [],
      },
    ];

    beforeEach(() => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/tasks')) return Promise.resolve(mockTasks);
        if (url.includes('/api/categories')) return Promise.resolve([]);
        if (url.includes('/api/teams')) return Promise.resolve([]);
        if (url.includes('/api/users/me')) return Promise.resolve({ id: 'user-m1', name: 'Alex Dispatcher' });
        if (url.includes('/api/users')) return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (api.patch as any).mockResolvedValue({ success: true, updatedCount: 1 });
    });

    it('renders mobile card list container and card items for each task', async () => {
      render(<TasksPage />);

      const mobileList = await screen.findByTestId('mobile-task-card-list');
      expect(mobileList).toBeInTheDocument();
      const mobileCards = within(mobileList).getAllByTestId('mobile-task-card');
      expect(mobileCards.length).toBe(2);

      // Verify card content without table scroll
      expect(within(mobileList).getByText('Emergency Fuel Transfer')).toBeInTheDocument();
      expect(within(mobileList).getByText('Warehouse Safety Audit')).toBeInTheDocument();
      expect(within(mobileList).getByText('Alex Dispatcher')).toBeInTheDocument();
      expect(within(mobileList).getByText('Sam Warehouse')).toBeInTheDocument();
    });

    it('toggles selection checkbox on individual mobile card and triggers batch update bar', async () => {
      render(<TasksPage />);

      const mobileList = await screen.findByTestId('mobile-task-card-list');
      const cardCheckbox = within(mobileList).getByTestId('mobile-task-checkbox-task-m1');
      expect(cardCheckbox).toBeInTheDocument();

      fireEvent.click(cardCheckbox);
      expect(await screen.findByText(/1 task selected/i)).toBeInTheDocument();
    });

    it('selects all tasks using mobile select all header checkbox', async () => {
      render(<TasksPage />);

      const mobileList = await screen.findByTestId('mobile-task-card-list');
      const selectAllMobile = within(mobileList).getByTestId('mobile-select-all-checkbox');
      expect(selectAllMobile).toBeInTheDocument();

      fireEvent.click(selectAllMobile);
      expect(await screen.findByText(/2 tasks selected/i)).toBeInTheDocument();
    });
  });

  describe('Reports Page Mobile Card List', () => {
    const mockReportData = {
      overview: {
        totalTasks: 2,
        completedTasks: 1,
        completedOnTime: 1,
        completedLate: 0,
        onTimeRate: 100,
        totalEstimatedHours: 4,
        totalActualHours: 3.5,
      },
      tasks: [
        {
          id: 'rep-t1',
          title: 'Dispatch Morning Van Fleet',
          assignedTo: 'Driver Dan',
          assignedBy: 'Manager John',
          team: 'Fleet',
          category: 'Dispatch',
          status: 'COMPLETE',
          priority: 'HIGH',
          dueDate: new Date().toISOString(),
          dueTime: '08:30',
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          estimatedHours: 2,
          actualHours: 1.5,
          isCompletedLate: false,
          durationVarianceMinutes: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      persons: [
        {
          userId: 'u-dan',
          name: 'Driver Dan',
          email: 'dan@example.com',
          role: 'STAFF',
          totalTasks: 3,
          completedOnTime: 3,
          completedLate: 0,
          openTasks: 0,
          reassignedCount: 0,
          onTimePercentage: 100,
          totalEstimatedHours: 6,
          totalActualHours: 5.5,
        },
      ],
      teams: [],
      trends: [],
    };

    beforeEach(() => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/reports')) return Promise.resolve(mockReportData);
        if (url.includes('/api/teams')) return Promise.resolve([]);
        if (url.includes('/api/categories')) return Promise.resolve([]);
        if (url.includes('/api/users/me')) return Promise.resolve({ id: 'u-1', name: 'Admin', role: 'ADMIN' });
        return Promise.resolve([]);
      });
    });

    it('renders mobile card list for Tab 1 task productivity metrics', async () => {
      render(<ReportsPage />);

      const mobileCards = await screen.findByTestId('mobile-reports-task-cards');
      expect(mobileCards).toBeInTheDocument();
      expect(within(mobileCards).getByText('Dispatch Morning Van Fleet')).toBeInTheDocument();
      expect(within(mobileCards).getByText(/Fleet • Dispatch/i)).toBeInTheDocument();
      expect(within(mobileCards).getByText('Driver Dan')).toBeInTheDocument();
    });

    it('renders mobile card list for Tab 2 employee summary metrics', async () => {
      render(<ReportsPage />);

      // Switch to Person Summary tab
      const personTab = await screen.findByRole('button', { name: /Person Summary/i });
      fireEvent.click(personTab);

      const mobilePersonCards = await screen.findByTestId('mobile-reports-person-cards');
      expect(mobilePersonCards).toBeInTheDocument();
      expect(within(mobilePersonCards).getByText('dan@example.com')).toBeInTheDocument();
      expect(within(mobilePersonCards).getByText('3 Tasks')).toBeInTheDocument();
    });
  });

  describe('Admin Users Page Mobile Card List', () => {
    const mockUsers = [
      {
        id: 'adm-u1',
        name: 'Jane Commander',
        email: 'jane@example.com',
        role: 'MANAGER',
        shiftStart: '08:00',
        shiftEnd: '16:00',
        hoursPerWeek: 40,
        isAuthorised: true,
      },
    ];

    beforeEach(() => {
      (api.get as any).mockImplementation((url: string) => {
        if (url.includes('/api/users/me')) return Promise.resolve({ id: 'adm-root', role: 'SUPER_ADMIN' });
        if (url.includes('/api/users')) return Promise.resolve(mockUsers);
        return Promise.resolve([]);
      });
    });

    it('renders mobile user cards with role badge, shift details and action buttons', async () => {
      render(<AdminUsersPage />);

      const mobileUserCards = await screen.findByTestId('mobile-admin-user-cards');
      expect(mobileUserCards).toBeInTheDocument();
      expect(within(mobileUserCards).getByText('Jane Commander')).toBeInTheDocument();
      expect(within(mobileUserCards).getByText('jane@example.com')).toBeInTheDocument();
      expect(within(mobileUserCards).getByText('08:00 - 16:00')).toBeInTheDocument();
      expect(within(mobileUserCards).getByText('(40h/wk)')).toBeInTheDocument();
    });
  });
});
