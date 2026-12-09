import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
let currentPathname = '/dashboard';
vi.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

import AppShell, { isOperationalPath } from '../../components/layout/AppShell';

describe('AppShell Layout', () => {
  const staffUser = {
    id: '1',
    name: 'Staff Member',
    email: 'staff@example.com',
    role: 'STAFF',
  };

  const adminUser = {
    id: '2',
    name: 'Admin User',
    email: 'admin@example.com',
    role: 'ADMIN',
  };

  it('renders sidebar with navigation links', () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Tasks')).toBeInTheDocument();
    expect(screen.getByText('Calendar')).toBeInTheDocument();
    expect(screen.getByText('Team')).toBeInTheDocument();
    expect(screen.queryByText('Operations Overview')).not.toBeInTheDocument();
  });

  it('renders header with user name and notification bell', () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    
    expect(screen.getByText('Staff Member')).toBeInTheDocument();
    expect(screen.getByTestId('notification-bell')).toBeInTheDocument();
  });

  it('does NOT render Admin navigation link for STAFF role', () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    
    expect(screen.queryByText('Admin')).not.toBeInTheDocument();
  });

  it('renders Admin navigation link for ADMIN role and does not duplicate Operations Overview in sidebar', () => {
    render(<AppShell user={adminUser}>Content</AppShell>);
    
    expect(screen.getByText('Admin Tools')).toBeInTheDocument();
    expect(screen.queryByText('Operations Overview')).not.toBeInTheDocument();
  });

  it('renders mobile menu toggle button and toggles sidebar on mobile', async () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    
    const menuToggle = screen.getByTestId('mobile-menu-toggle');
    expect(menuToggle).toBeInTheDocument();

    const sidebar = screen.getByTestId('sidebar');
    expect(sidebar).toHaveClass('-translate-x-full');

    // Click hamburger button to open mobile menu
    fireEvent.click(menuToggle);
    expect(sidebar).toHaveClass('translate-x-0');
    expect(screen.getByTestId('sidebar-backdrop')).toBeInTheDocument();

    // Click backdrop to close
    fireEvent.click(screen.getByTestId('sidebar-backdrop'));
    expect(sidebar).toHaveClass('-translate-x-full');
  });

  it('toggles sidebar between expanded (w-64) and rail (w-16) on toggle button click', () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    const sidebar = screen.getByTestId('sidebar');
    expect(sidebar).toHaveClass('w-64');

    const collapseToggle = screen.getByTestId('sidebar-collapse-toggle');
    fireEvent.click(collapseToggle);
    expect(sidebar).toHaveClass('w-16');

    fireEvent.click(collapseToggle);
    expect(sidebar).toHaveClass('w-64');
  });

  it('toggles sidebar collapsed state on Cmd+B or Ctrl+B shortcut', () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    const sidebar = screen.getByTestId('sidebar');
    expect(sidebar).toHaveClass('w-64');

    fireEvent.keyDown(window, { key: 'b', metaKey: true });
    expect(sidebar).toHaveClass('w-16');

    fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
    expect(sidebar).toHaveClass('w-64');
  });

  it('opens command palette on Cmd+K or Ctrl+K shortcut and via header trigger button', () => {
    render(<AppShell user={staffUser}>Content</AppShell>);
    expect(screen.queryByRole('dialog', { name: /command palette/i })).not.toBeInTheDocument();

    // Trigger via Cmd+K
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(screen.getByRole('dialog', { name: /command palette/i })).toBeInTheDocument();

    // Close palette
    fireEvent.keyDown(screen.getByPlaceholderText(/type a command or search/i), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /command palette/i })).not.toBeInTheDocument();

    // Trigger via Header search button
    const trigger = screen.getByTestId('command-palette-trigger');
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: /command palette/i })).toBeInTheDocument();
  });

  describe('Widescreen & Ultrawide Operational Views', () => {
    beforeEach(() => {
      localStorage.clear();
      currentPathname = '/dashboard';
    });

    it('identifies operational dashboard routes for full-width canvas', () => {
      expect(isOperationalPath('/calendar')).toBe(true);
      expect(isOperationalPath('/tasks/today')).toBe(true);
      expect(isOperationalPath('/team')).toBe(true);
      expect(isOperationalPath('/tasks')).toBe(true);
      expect(isOperationalPath('/operations')).toBe(true);
      expect(isOperationalPath('/admin/operations')).toBe(true);

      // Informational and detail views should not be auto-widescreen
      expect(isOperationalPath('/profile')).toBe(false);
      expect(isOperationalPath('/help')).toBe(false);
      expect(isOperationalPath('/dashboard')).toBe(false);
      expect(isOperationalPath('/tasks/cm123456')).toBe(false);
      expect(isOperationalPath(null)).toBe(false);
    });

    it('uses standard boxed width (max-w-7xl) on informational routes by default', () => {
      currentPathname = '/dashboard';
      render(<AppShell user={staffUser}>Content</AppShell>);
      const main = screen.getByRole('main');
      expect(main).toHaveClass('max-w-7xl');
      expect(main).not.toHaveClass('max-w-none');
    });

    it('automatically utilizes full-width canvas (max-w-none) on operational routes', () => {
      currentPathname = '/calendar';
      render(<AppShell user={staffUser}>Content</AppShell>);
      const main = screen.getByRole('main');
      expect(main).toHaveClass('max-w-none');
      expect(main).not.toHaveClass('max-w-7xl');
    });

    it('toggles between standard and full-width canvas via widescreen toggle button', () => {
      currentPathname = '/dashboard';
      render(<AppShell user={staffUser}>Content</AppShell>);
      const main = screen.getByRole('main');
      expect(main).toHaveClass('max-w-7xl');

      const toggleBtn = screen.getByTestId('widescreen-toggle-btn');
      expect(toggleBtn).toBeInTheDocument();

      // Click to toggle to full-width
      fireEvent.click(toggleBtn);
      expect(main).toHaveClass('max-w-none');
      expect(localStorage.getItem('team_manager_widescreen_mode')).toBe('full');

      // Click to toggle back to standard width
      fireEvent.click(toggleBtn);
      expect(main).toHaveClass('max-w-7xl');
      expect(localStorage.getItem('team_manager_widescreen_mode')).toBe('standard');
    });
  });
});

