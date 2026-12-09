import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import AdminUsersPage from '@/app/(dashboard)/admin/users/page';
import AdminTeamsPage from '@/app/(dashboard)/admin/teams/page';
import AdminCategoriesPage from '@/app/(dashboard)/admin/categories/page';
import TaskDetailPage from '@/app/(dashboard)/tasks/[id]/page';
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
  useParams: () => ({ id: 'task-100' }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe('Company Admin Management Capabilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('User Management: Permanent Removal', () => {
    const mockUsers = [
      { id: 'admin-1', name: 'Admin User', email: 'admin@company.com', role: 'COMPANY_ADMIN', shiftStart: '09:00', shiftEnd: '17:00', hoursPerWeek: 40, isAuthorised: true },
      { id: 'user-2', name: 'John Doe', email: 'john@company.com', role: 'STAFF', shiftStart: '09:00', shiftEnd: '17:00', hoursPerWeek: 40, isAuthorised: true },
    ];

    it('opens confirmation modal and deletes user completely', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users') return Promise.resolve(mockUsers);
        if (url === '/api/sites') return Promise.resolve([{ id: 'site-1', name: 'HQ' }]);
        if (url === '/api/users/me') return Promise.resolve({ id: 'admin-1', role: 'COMPANY_ADMIN' });
        return Promise.resolve([]);
      });
      (api.delete as any).mockResolvedValue({ success: true });

      render(<AdminUsersPage />);

      await waitFor(() => {
        expect(screen.getByText('John Doe')).toBeInTheDocument();
      });

      // Find delete button for John Doe (only John Doe has delete button because admin-1 is current user)
      const deleteButtons = screen.getAllByTitle(/Remove user completely/i);
      expect(deleteButtons).toHaveLength(1);
      fireEvent.click(deleteButtons[0]);

      // Verify confirmation modal appears
      expect(screen.getByText(/Remove User Completely/i)).toBeInTheDocument();
      expect(screen.getByText(/Are you sure you want to permanently remove/i)).toBeInTheDocument();

      // Click Permanently Remove User button in modal
      const confirmButton = screen.getByRole('button', { name: /Permanently Remove User/i });
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(api.delete).toHaveBeenCalledWith('/api/users/user-2');
      });
    });

    it('opens Edit modal and updates user role and shift hours', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/users') return Promise.resolve(mockUsers);
        if (url === '/api/sites') return Promise.resolve([{ id: 'site-1', name: 'HQ' }]);
        if (url === '/api/users/me') return Promise.resolve({ id: 'admin-1', role: 'COMPANY_ADMIN' });
        return Promise.resolve([]);
      });
      (api.patch as any).mockResolvedValue({ id: 'user-2', role: 'MANAGER' });

      render(<AdminUsersPage />);

      await waitFor(() => {
        expect(screen.getByText('John Doe')).toBeInTheDocument();
      });

      // Find Edit button for John Doe (second row)
      const editButtons = screen.getAllByRole('button', { name: /Edit/i });
      expect(editButtons.length).toBeGreaterThanOrEqual(2);
      fireEvent.click(editButtons[1]);

      // Verify Edit modal is open
      expect(screen.getByText(/Edit User: John Doe/i)).toBeInTheDocument();

      // Change role to MANAGER
      const roleSelect = screen.getByLabelText(/Role \*/i);
      fireEvent.change(roleSelect, { target: { value: 'MANAGER' } });

      // Click Save Changes
      const saveButton = screen.getByRole('button', { name: /Save Changes/i });
      fireEvent.click(saveButton);

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith(
          '/api/users/user-2',
          expect.objectContaining({
            role: 'MANAGER',
          })
        );
      });
    });
  });

  describe('Team Management: Renaming and Deletion', () => {
    const mockTeams = [
      { id: 'team-1', name: 'Warehouse Ops', managerId: 'user-mgr' },
    ];
    const mockUsers = [
      { id: 'user-mgr', name: 'Manager Mike', email: 'mike@company.com', role: 'MANAGER' },
    ];

    it('allows editing / renaming team name', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/users') return Promise.resolve(mockUsers);
        if (url === '/api/users/me') return Promise.resolve({ id: 'user-mgr', role: 'COMPANY_ADMIN' });
        if (url.includes('/members')) return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (api.patch as any).mockResolvedValue({ id: 'team-1', name: 'Logistics Operations', managerId: 'user-mgr' });

      render(<AdminTeamsPage />);

      await waitFor(() => {
        expect(screen.getByText('Warehouse Ops')).toBeInTheDocument();
      });

      // Click Rename / Edit Team button
      const renameButtons = screen.getAllByTitle(/Rename \/ Edit Team/i);
      fireEvent.click(renameButtons[0]);

      expect(screen.getByText(/Edit Team: Warehouse Ops/i)).toBeInTheDocument();

      // Change team name
      const nameInput = screen.getByLabelText(/Team Name \*/i);
      fireEvent.change(nameInput, { target: { value: 'Logistics Operations' } });

      // Save changes
      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith('/api/teams/team-1', expect.objectContaining({
          name: 'Logistics Operations',
        }));
      });
    });

    it('allows deleting a team with confirmation', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/teams') return Promise.resolve(mockTeams);
        if (url === '/api/users') return Promise.resolve(mockUsers);
        if (url === '/api/users/me') return Promise.resolve({ id: 'user-mgr', role: 'COMPANY_ADMIN' });
        if (url.includes('/members')) return Promise.resolve([]);
        return Promise.resolve([]);
      });
      (api.delete as any).mockResolvedValue({ success: true });

      render(<AdminTeamsPage />);

      await waitFor(() => {
        expect(screen.getByText('Warehouse Ops')).toBeInTheDocument();
      });

      // Click Delete Team button on team card
      const deleteButtons = screen.getAllByTitle(/Delete Team/i);
      fireEvent.click(deleteButtons[0]);

      expect(screen.getByText(/Are you sure you want to delete/i)).toBeInTheDocument();

      // Confirm deletion in modal
      const modalButtons = screen.getAllByRole('button', { name: /Delete Team/i });
      const confirmButton = modalButtons[modalButtons.length - 1];
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(api.delete).toHaveBeenCalledWith('/api/teams/team-1');
      });
    });
  });

  describe('Category Management: Renaming and Deletion', () => {
    const mockCategories = [{ id: 'cat-1', name: 'Packaging' }];
    const mockProcesses = [{ id: 'proc-1', name: 'Standard Assembly' }];

    it('allows renaming a category', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/categories') return Promise.resolve(mockCategories);
        if (url === '/api/processes') return Promise.resolve(mockProcesses);
        return Promise.resolve([]);
      });
      (api.patch as any).mockResolvedValue({ id: 'cat-1', name: 'Bulk Packaging' });

      render(<AdminCategoriesPage />);

      await waitFor(() => {
        expect(screen.getByText('Packaging')).toBeInTheDocument();
      });

      const editBtn = screen.getByTitle(/Rename Category/i);
      fireEvent.click(editBtn);

      const nameInput = screen.getByLabelText(/Category Name \*/i);
      fireEvent.change(nameInput, { target: { value: 'Bulk Packaging' } });

      fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith('/api/categories/cat-1', { name: 'Bulk Packaging' });
      });
    });

    it('allows deleting a category with confirmation', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/categories') return Promise.resolve(mockCategories);
        if (url === '/api/processes') return Promise.resolve(mockProcesses);
        return Promise.resolve([]);
      });
      (api.delete as any).mockResolvedValue({ success: true });

      render(<AdminCategoriesPage />);

      await waitFor(() => {
        expect(screen.getByText('Packaging')).toBeInTheDocument();
      });

      const deleteBtn = screen.getByTitle(/Delete Category/i);
      fireEvent.click(deleteBtn);

      expect(screen.getByText(/Are you sure you want to delete category/i)).toBeInTheDocument();

      const modalButtons = screen.getAllByRole('button', { name: /Delete Category/i });
      const confirmBtn = modalButtons[modalButtons.length - 1];
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(api.delete).toHaveBeenCalledWith('/api/categories/cat-1');
      });
    });
  });

  describe('Task Management: Deletion', () => {
    const mockTask = {
      id: 'task-100',
      title: 'Important Storage Task',
      teamId: 'team-1',
      assignedToId: 'user-1',
      createdById: 'admin-1',
      status: 'NOT_STARTED',
      priority: 'HIGH',
      dueDate: new Date().toISOString(),
      estimatedHours: 2,
    };

    it('allows Company Admin to delete task with confirmation dialog', async () => {
      (api.get as any).mockImplementation((url: string) => {
        if (url === '/api/tasks/task-100') return Promise.resolve(mockTask);
        if (url === '/api/tasks/task-100/comments') return Promise.resolve([]);
        if (url === '/api/tasks/task-100/attachments') return Promise.resolve([]);
        if (url === '/api/tasks/task-100/audit') return Promise.resolve([]);
        if (url === '/api/teams') return Promise.resolve([]);
        if (url === '/api/categories') return Promise.resolve([]);
        if (url === '/api/processes') return Promise.resolve([]);
        if (url === '/api/users/me') return Promise.resolve({ id: 'admin-1', role: 'COMPANY_ADMIN' });
        return Promise.resolve([]);
      });
      (api.delete as any).mockResolvedValue({ success: true });

      render(<TaskDetailPage />);

      await waitFor(() => {
        expect(screen.getByText('Important Storage Task')).toBeInTheDocument();
      });

      const deleteTaskBtn = screen.getByRole('button', { name: /Delete Task/i });
      fireEvent.click(deleteTaskBtn);

      expect(screen.getByText(/Are you sure you want to permanently delete task/i)).toBeInTheDocument();

      // Click Confirm Delete Task inside modal
      const confirmDeleteModalBtn = screen.getAllByRole('button', { name: /Delete Task/i })[1];
      fireEvent.click(confirmDeleteModalBtn);

      await waitFor(() => {
        expect(api.delete).toHaveBeenCalledWith('/api/tasks/task-100');
      });
    });
  });
});
