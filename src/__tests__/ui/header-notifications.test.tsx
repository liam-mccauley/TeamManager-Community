import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockResolvedValue({
      unreadCount: 2,
      notifications: [
        { id: 'n1', message: 'Task #102 is OVERDUE', isRead: false, createdAt: new Date().toISOString() },
        { id: 'n2', message: 'You have been assigned to Container Load', isRead: false, createdAt: new Date().toISOString() },
      ],
    }),
    patch: vi.fn().mockResolvedValue({ success: true }),
    post: vi.fn().mockResolvedValue({ success: true }),
  },
}));

vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
}));

import Header from '@/components/layout/Header';

describe('Header Notifications', () => {
  it('renders bell icon with unread count badge and opens dropdown on click', async () => {
    render(<Header userName="John Logistics" userEmail="john@logistics.com" />);
    const bellBtn = screen.getByTestId('notification-bell');
    expect(bellBtn).toBeInTheDocument();

    expect(await screen.findByText('2')).toBeInTheDocument();

    fireEvent.click(bellBtn);
    expect(await screen.findByText('Task #102 is OVERDUE')).toBeInTheDocument();
    expect(screen.getByText('You have been assigned to Container Load')).toBeInTheDocument();
  });
});
