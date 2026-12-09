import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import TasksPage from '@/app/(dashboard)/tasks/page';
import TeamPage from '@/app/(dashboard)/team/page';
import CalendarPage from '@/app/(dashboard)/calendar/page';
import ChannelsPage from '@/app/(dashboard)/channels/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

let requestedTeamUrls: string[] = [];

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/teams')) {
        requestedTeamUrls.push(url);
        return Promise.resolve([
          { id: 'team-direct', name: 'Alpha Direct', members: [], manager: null },
          { id: 'team-sub', name: 'Beta Subordinate', members: [], manager: null },
        ]);
      }
      if (url.includes('/api/users/me')) {
        return Promise.resolve({ id: 'u-me', name: 'Top Manager', role: 'MANAGER' });
      }
      if (url.includes('/api/tasks')) return Promise.resolve([]);
      if (url.includes('/api/categories')) return Promise.resolve([]);
      if (url.includes('/api/users')) return Promise.resolve([]);
      if (url.includes('/api/processes')) return Promise.resolve([]);
      return Promise.resolve([]);
    }),
    post: vi.fn().mockResolvedValue({}),
    patch: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue({}),
  },
}));

describe('Hierarchical vs Direct Scoping Across Pages', () => {
  beforeEach(() => {
    requestedTeamUrls = [];
    vi.clearAllMocks();
  });

  it('TasksPage requests /api/teams?hierarchical=true', async () => {
    render(<TasksPage />);
    await waitFor(() => {
      expect(requestedTeamUrls.some((u) => u.includes('/api/teams?hierarchical=true'))).toBe(true);
    });
  });

  it('TeamPage requests /api/teams?hierarchical=true', async () => {
    render(<TeamPage />);
    await waitFor(() => {
      expect(requestedTeamUrls.some((u) => u.includes('/api/teams?hierarchical=true'))).toBe(true);
    });
  });

  it('CalendarPage requests /api/teams?hierarchical=true', async () => {
    render(<CalendarPage />);
    await waitFor(() => {
      expect(requestedTeamUrls.some((u) => u.includes('/api/teams?hierarchical=true'))).toBe(true);
    });
  });

  it('ChannelsPage preserves direct membership by requesting /api/teams?memberOnly=true', async () => {
    render(<ChannelsPage />);
    await waitFor(() => {
      expect(requestedTeamUrls.some((u) => u.includes('/api/teams?memberOnly=true'))).toBe(true);
    });
  });
});
