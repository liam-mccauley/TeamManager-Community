import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/comments')) {
        return Promise.resolve([
          { id: 'c1', content: 'Container load delayed by 15 mins', user: { name: 'John Logistics' }, createdAt: new Date().toISOString() },
        ]);
      }
      if (url.includes('/attachments')) {
        return Promise.resolve([
          { id: 'a1', fileName: 'manifest.pdf', fileUrl: '/uploads/manifest.pdf', fileType: 'pdf' },
        ]);
      }
      if (url.includes('/audit')) {
        return Promise.resolve([
          { id: 'au1', action: 'STATUS_CHANGED', details: 'Status set to IN_PROGRESS', user: { name: 'John Logistics' }, createdAt: new Date().toISOString() },
          { id: 'au2', action: 'TASK_CREATED', details: '{"title":"Unload Shipment #88"}', user: { name: 'Liam McCauley' }, createdAt: new Date().toISOString() },
        ]);
      }
      if (url.includes('/api/users')) return Promise.resolve([{ id: 'u1', name: 'John Logistics' }]);
      if (url.includes('/api/tasks/')) {
        return Promise.resolve({
          id: 'task-100',
          title: 'Unload Shipment #88',
          description: 'Dock 4 unloading',
          status: 'IN_PROGRESS',
          priority: 'URGENT',
          dueDate: new Date().toISOString(),
          estimatedHours: 4,
          assignedTo: { id: 'u1', name: 'John Logistics' },
          team: { id: 't1', name: 'Dock Crew' },
          category: { name: 'Inbound' },
          process: { name: 'Unloading' },
        });
      }
      return Promise.resolve({});
    }),
    patch: vi.fn().mockResolvedValue({ success: true }),
    post: vi.fn().mockResolvedValue({ success: true }),
  },
}));

const mockBack = vi.fn();
const mockPush = vi.fn();

// Mock params hook
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'task-100' }),
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useSearchParams: () => new URLSearchParams(),
}));

import TaskDetailPage from '@/app/(dashboard)/tasks/[id]/page';
import { api } from '@/lib/api';

describe('TaskDetailPage', () => {
  it('renders task title, status, priority, duration, and overview content', async () => {
    render(<TaskDetailPage />);
    expect(await screen.findByText('Unload Shipment #88')).toBeInTheDocument();
    expect(screen.getByText('Dock 4 unloading')).toBeInTheDocument();
    expect(screen.getByText('Est: 4h')).toBeInTheDocument();
  });

  it('navigates back when clicking back button', async () => {
    render(<TaskDetailPage />);
    const backBtn = await screen.findByText('Back to Previous Screen');
    fireEvent.click(backBtn);
    expect(mockBack).toHaveBeenCalled();
  });

  it('renders audit trail tab and formats TASK_CREATED json details into human readable text', async () => {
    render(<TaskDetailPage />);
    const auditTabBtn = await screen.findByRole('button', { name: /Audit Trail/i });
    expect(auditTabBtn).toBeInTheDocument();
    fireEvent.click(auditTabBtn);

    expect(await screen.findByText('TASK CREATED')).toBeInTheDocument();
    expect(screen.getByText('Task created: "Unload Shipment #88"')).toBeInTheDocument();
    expect(screen.getByText('By Liam McCauley')).toBeInTheDocument();
  });

  it('renders the active recurring instance banner with link when viewing a completed recurring template', async () => {
    (api.get as any).mockImplementationOnce((url: string) => {
      if (url.includes('/api/tasks/')) {
        return Promise.resolve({
          id: 'task-100',
          title: 'Weekly Sync',
          description: 'Recurring meeting',
          status: 'COMPLETE',
          priority: 'MEDIUM',
          isRecurring: true,
          recurrencePattern: 'WEEKLY',
          dueDate: '2026-09-03T08:00:00.000Z',
          estimatedHours: 1,
          assignedTo: { id: 'u1', name: 'John Logistics' },
          team: { id: 't1', name: 'Dock Crew' },
          activeRecurringInstance: {
            id: 'task-oct-29',
            title: 'Weekly Sync',
            dueDate: '2026-10-29T07:00:00.000Z',
            status: 'IN_PROGRESS',
          },
        });
      }
      return Promise.resolve([]);
    });

    render(<TaskDetailPage />);
    const banner = await screen.findByTestId('active-recurring-instance-banner');
    expect(banner).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /View Current Active Instance/i });
    expect(link).toHaveAttribute('href', '/tasks/task-oct-29');
  });
});
