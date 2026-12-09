import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaskQuickStatusMenu from '@/components/tasks/TaskQuickStatusMenu';
import { api } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  api: {
    patch: vi.fn(),
  },
}));

describe('TaskQuickStatusMenu component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders quick advance button for NOT_STARTED task advancing to IN_PROGRESS', async () => {
    (api.patch as any).mockResolvedValue({ id: 'task-1', status: 'IN_PROGRESS' });
    const onStatusChange = vi.fn();

    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'NOT_STARTED' }}
        onStatusChange={onStatusChange}
      />
    );

    // Should render a quick action button to start the task
    const cycleBtn = screen.getByRole('button', { name: /Start task|Mark In Progress/i });
    expect(cycleBtn).toBeInTheDocument();

    fireEvent.click(cycleBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/task-1', { status: 'IN_PROGRESS' });
      expect(onStatusChange).toHaveBeenCalledWith('IN_PROGRESS');
    });
  });

  it('renders quick advance button for IN_PROGRESS task advancing to COMPLETE', async () => {
    (api.patch as any).mockResolvedValue({ id: 'task-1', status: 'COMPLETE' });
    const onStatusChange = vi.fn();

    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'IN_PROGRESS' }}
        onStatusChange={onStatusChange}
      />
    );

    const cycleBtn = screen.getByRole('button', { name: /Complete task|Mark Complete/i });
    expect(cycleBtn).toBeInTheDocument();

    fireEvent.click(cycleBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/task-1', { status: 'COMPLETE' });
      expect(onStatusChange).toHaveBeenCalledWith('COMPLETE');
    });
  });

  it('opens 3-dots dropdown menu to allow selecting any status', async () => {
    (api.patch as any).mockResolvedValue({ id: 'task-1', status: 'SUPPORT_REQUIRED' });
    const onStatusChange = vi.fn();

    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'NOT_STARTED' }}
        onStatusChange={onStatusChange}
      />
    );

    // Click 3-dots menu button
    const moreBtn = screen.getByRole('button', { name: /More status options|Change status/i });
    fireEvent.click(moreBtn);

    // Menu options should appear
    expect(screen.getByRole('menuitem', { name: /Support Required/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Complete/i })).toBeInTheDocument();

    // Click Support Required
    fireEvent.click(screen.getByRole('menuitem', { name: /Support Required/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/api/tasks/task-1', { status: 'SUPPORT_REQUIRED' });
      expect(onStatusChange).toHaveBeenCalledWith('SUPPORT_REQUIRED');
    });
  });

  it('flips menu upward when trigger is near the bottom of the viewport', () => {
    // Mock window innerHeight
    window.innerHeight = 800;

    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'NOT_STARTED' }}
      />
    );

    const moreBtn = screen.getByRole('button', { name: /More status options|Change status/i });
    // Mock getBoundingClientRect so button is near the bottom (space below = 800 - 750 = 50px < 200px)
    vi.spyOn(moreBtn, 'getBoundingClientRect').mockReturnValue({
      top: 720,
      bottom: 750,
      left: 600,
      right: 640,
      width: 40,
      height: 30,
      x: 600,
      y: 720,
      toJSON: () => {},
    });

    fireEvent.click(moreBtn);

    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    // It should have bottom position specified (opening upwards)
    expect(menu.style.bottom).toBeTruthy();
    expect(menu.style.top).toBeFalsy();
  });

  it('closes dropdown when Escape key is pressed', () => {
    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'NOT_STARTED' }}
      />
    );

    const moreBtn = screen.getByRole('button', { name: /More status options|Change status/i });
    fireEvent.click(moreBtn);

    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('renders dropdown bounded by the right side of the browser window with left: auto', () => {
    window.innerWidth = 1000;
    window.innerHeight = 800;

    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'NOT_STARTED' }}
      />
    );

    const moreBtn = screen.getByRole('button', { name: /More status options|Change status/i });
    vi.spyOn(moreBtn, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 130,
      left: 800,
      right: 840,
      width: 40,
      height: 30,
      x: 800,
      y: 100,
      toJSON: () => {},
    });

    fireEvent.click(moreBtn);

    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    // Verify right alignment and inset: auto to prevent native popover left:0 override
    expect(menu.getAttribute('style')).toContain('inset: auto');
    // window.innerWidth (1000) - rect.right (840) = 160px
    expect(menu.style.right).toBe('160px');
  });

  it('clamps right offset to minimum 8px margin when trigger is at window edge', () => {
    window.innerWidth = 1000;
    window.innerHeight = 800;

    render(
      <TaskQuickStatusMenu
        task={{ id: 'task-1', status: 'NOT_STARTED' }}
      />
    );

    const moreBtn = screen.getByRole('button', { name: /More status options|Change status/i });
    vi.spyOn(moreBtn, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 130,
      left: 980,
      right: 998,
      width: 18,
      height: 30,
      x: 980,
      y: 100,
      toJSON: () => {},
    });

    fireEvent.click(moreBtn);

    const menu = screen.getByRole('menu');
    expect(menu).toBeInTheDocument();
    // window.innerWidth (1000) - rect.right (998) = 2px, clamped to at least 8px
    expect(menu.style.right).toBe('8px');
    expect(menu.getAttribute('style')).toContain('inset: auto');
  });
});

