import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  computeTaskReportMetrics,
  computePersonSummaries,
  generateProductivityExcelBuffer,
} from '@/lib/reports';
import ReportsPage from '@/app/(dashboard)/reports/page';
import * as XLSX from 'xlsx';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/users/me')) {
        return Promise.resolve({
          id: 'u-mgr-1',
          name: 'Manager Sarah',
          email: 'sarah@example.com',
          role: 'MANAGER',
        });
      }
      if (url.includes('/api/teams')) {
        return Promise.resolve([
          { id: 'team-ops', name: 'Operations Team' },
        ]);
      }
      if (url.includes('/api/reports/productivity')) {
        return Promise.resolve({
          timeframe: { startDate: '2026-08-01', endDate: '2026-08-31' },
          overview: {
            totalTasks: 2,
            completedTasks: 2,
            completedOnTime: 1,
            completedLate: 1,
            onTimeRate: 50,
            totalEstimatedHours: 3.5,
            totalActualHours: 2.8,
          },
          tasks: [
            {
              id: 't-1',
              title: 'Fast Dispatch Task',
              isConfidential: false,
              team: 'Operations Team',
              category: 'Logistics',
              assignedTo: 'John Driver',
              assignedToEmail: 'john@example.com',
              assignedToId: 'u-john',
              assignedBy: 'Manager Sarah',
              assignedById: 'u-mgr-1',
              status: 'COMPLETE',
              priority: 'HIGH',
              createdAt: '2026-08-10T08:00:00.000Z',
              startedAt: '2026-08-10T08:30:00.000Z',
              completedAt: '2026-08-10T09:30:00.000Z',
              dueDate: '2026-08-10T12:00:00.000Z',
              dueTime: '12:00',
              estimatedHours: 2.0,
              actualHours: 1.0,
              durationVarianceMinutes: -150,
              isCompletedLate: false,
              reassignedCount: 0,
            },
            {
              id: 't-2',
              title: 'Late Delivery Task',
              isConfidential: false,
              team: 'Operations Team',
              category: 'Logistics',
              assignedTo: 'John Driver',
              assignedToEmail: 'john@example.com',
              assignedToId: 'u-john',
              assignedBy: 'Manager Sarah',
              assignedById: 'u-mgr-1',
              status: 'COMPLETE',
              priority: 'URGENT',
              createdAt: '2026-08-11T08:00:00.000Z',
              startedAt: '2026-08-11T09:00:00.000Z',
              completedAt: '2026-08-11T13:00:00.000Z',
              dueDate: '2026-08-11T11:00:00.000Z',
              dueTime: '11:00',
              estimatedHours: 1.5,
              actualHours: 4.0,
              durationVarianceMinutes: 120,
              isCompletedLate: true,
              reassignedCount: 1,
            },
          ],
          persons: [
            {
              userId: 'u-john',
              name: 'John Driver',
              email: 'john@example.com',
              role: 'STAFF',
              totalTasks: 2,
              completedOnTime: 1,
              completedLate: 1,
              openTasks: 0,
              reassignedCount: 1,
              totalEstimatedHours: 3.5,
              totalActualHours: 5.0,
              onTimePercentage: 50,
            },
          ],
        });
      }
      return Promise.resolve({});
    }),
  },
}));

describe('Productivity Reporting Suite & Individual Metrics (#46 & #49)', () => {
  describe('Analytics & Metric Computation Engine (src/lib/reports.ts)', () => {
    it('computes task timeline, start/finish duration, and late completion flags accurately', () => {
      const mockRawTasks = [
        {
          id: 'task-on-time',
          title: 'Inventory Audit',
          isConfidential: false,
          team: { name: 'Warehouse' },
          category: { name: 'Stock' },
          assignedTo: { name: 'Alice Staff', email: 'alice@example.com' },
          assignedToId: 'u-alice',
          createdBy: { name: 'Manager Bob' },
          createdById: 'u-bob',
          status: 'COMPLETE',
          priority: 'MEDIUM',
          estimatedHours: 2,
          createdAt: new Date('2026-08-01T08:00:00Z'),
          dueDate: new Date('2026-08-01T15:00:00Z'),
          completedAt: new Date('2026-08-01T14:00:00Z'), // 1 hour ahead
          auditLogs: [
            {
              action: 'STATUS_CHANGED',
              details: 'Status changed to IN_PROGRESS',
              createdAt: new Date('2026-08-01T09:00:00Z'),
            },
          ],
        },
        {
          id: 'task-late',
          title: 'Emergency Repairs',
          isConfidential: false,
          team: { name: 'Maintenance' },
          category: { name: 'Facilities' },
          assignedTo: { name: 'Alice Staff', email: 'alice@example.com' },
          assignedToId: 'u-alice',
          createdBy: { name: 'Manager Bob' },
          createdById: 'u-bob',
          status: 'COMPLETE',
          priority: 'HIGH',
          estimatedHours: 1,
          createdAt: new Date('2026-08-02T08:00:00Z'),
          dueDate: new Date('2026-08-02T10:00:00Z'),
          completedAt: new Date('2026-08-02T11:30:00Z'), // 1.5h late
          auditLogs: [],
        },
      ];

      const metrics = computeTaskReportMetrics(mockRawTasks, 'u-bob');
      expect(metrics.length).toBe(2);

      // On-time task assertions
      expect(metrics[0].isCompletedLate).toBe(false);
      expect(metrics[0].actualHours).toBe(5); // 14:00 - 09:00 = 5h
      expect(metrics[0].durationVarianceMinutes).toBe(-60);

      // Late task assertions
      expect(metrics[1].isCompletedLate).toBe(true);
      expect(metrics[1].durationVarianceMinutes).toBe(90);
    });

    it('aggregates person summaries calculating on-time rates and duration variances', () => {
      const taskReportItems = [
        {
          id: 't1',
          title: 'Task 1',
          isConfidential: false,
          team: 'Ops',
          category: 'Logistics',
          assignedTo: 'Dave Tech',
          assignedToEmail: 'dave@example.com',
          assignedToId: 'u-dave',
          assignedBy: 'Manager',
          assignedById: 'u-mgr',
          status: 'COMPLETE',
          priority: 'MEDIUM',
          createdAt: '2026-08-01T08:00:00Z',
          startedAt: '2026-08-01T08:00:00Z',
          completedAt: '2026-08-01T09:00:00Z',
          dueDate: '2026-08-01T10:00:00Z',
          dueTime: '10:00',
          estimatedHours: 2.0,
          actualHours: 1.0,
          durationVarianceMinutes: -60,
          isCompletedLate: false,
          reassignedCount: 0,
        },
        {
          id: 't2',
          title: 'Task 2',
          isConfidential: false,
          team: 'Ops',
          category: 'Logistics',
          assignedTo: 'Dave Tech',
          assignedToEmail: 'dave@example.com',
          assignedToId: 'u-dave',
          assignedBy: 'Manager',
          assignedById: 'u-mgr',
          status: 'COMPLETE',
          priority: 'URGENT',
          createdAt: '2026-08-02T08:00:00Z',
          startedAt: '2026-08-02T08:00:00Z',
          completedAt: '2026-08-02T12:00:00Z',
          dueDate: '2026-08-02T10:00:00Z',
          dueTime: '10:00',
          estimatedHours: 1.5,
          actualHours: 4.0,
          durationVarianceMinutes: 120,
          isCompletedLate: true,
          reassignedCount: 1,
        },
      ];

      const summaries = computePersonSummaries(taskReportItems);
      expect(summaries.length).toBe(1);
      expect(summaries[0].name).toBe('Dave Tech');
      expect(summaries[0].totalTasks).toBe(2);
      expect(summaries[0].completedOnTime).toBe(1);
      expect(summaries[0].completedLate).toBe(1);
      expect(summaries[0].onTimePercentage).toBe(50);
      expect(summaries[0].totalEstimatedHours).toBe(3.5);
      expect(summaries[0].totalActualHours).toBe(5.0);
    });

    it('generates a valid 2-tab Excel workbook buffer (.xlsx)', () => {
      const taskReportItems = [
        {
          id: 't1',
          title: 'Audit Task',
          isConfidential: false,
          team: 'Finance',
          category: 'Compliance',
          assignedTo: 'Alice',
          assignedToEmail: 'alice@test.com',
          assignedToId: 'u1',
          assignedBy: 'Bob',
          assignedById: 'u2',
          status: 'COMPLETE',
          priority: 'HIGH',
          createdAt: '2026-08-01T08:00:00Z',
          startedAt: '2026-08-01T09:00:00Z',
          completedAt: '2026-08-01T10:00:00Z',
          dueDate: '2026-08-01T12:00:00Z',
          dueTime: '12:00',
          estimatedHours: 2.0,
          actualHours: 1.0,
          durationVarianceMinutes: -120,
          isCompletedLate: false,
          reassignedCount: 0,
        },
      ];

      const personSummaries = computePersonSummaries(taskReportItems);
      const buffer = generateProductivityExcelBuffer(taskReportItems, personSummaries);

      expect(buffer).toBeInstanceOf(Buffer);
      expect(buffer.length).toBeGreaterThan(100);

      // Verify readable workbook structure with 2 sheets
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      expect(workbook.SheetNames).toContain('TASK Led Productivity');
      expect(workbook.SheetNames).toContain('Person Summary');
    });
  });

  describe('Interactive In-App Reports View (src/app/(dashboard)/reports/page.tsx)', () => {
    it('renders overview KPI cards, Tab 1 task table, and switches to Tab 2 person summary', async () => {
      render(<ReportsPage />);

      // Wait for data load
      await waitFor(() => {
        expect(screen.getByText(/Fast Dispatch Task/i)).toBeInTheDocument();
      });

      expect(screen.getByText(/Productivity Reporting Suite/i)).toBeInTheDocument();

      // Verify top KPIs
      expect(screen.getByText('50%')).toBeInTheDocument(); // On-time rate
      expect(screen.getByText(/Late Delivery Task/i)).toBeInTheDocument();

      // Check Late indicator
      expect(screen.getByText(/LATE \(\+120m\)/i)).toBeInTheDocument();

      // Switch to Tab 2
      const tab2Btn = screen.getByRole('button', { name: /Tab 2: Person Summary/i });
      fireEvent.click(tab2Btn);

      // Verify person summary table
      expect(screen.getAllByText('John Driver').length).toBeGreaterThan(0);
      expect(screen.getByText(/john@example.com/i)).toBeInTheDocument();
      expect(screen.getByText('5h actual')).toBeInTheDocument();
    });
  });
});
