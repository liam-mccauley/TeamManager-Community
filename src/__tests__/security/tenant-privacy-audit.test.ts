import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hasAccessToTenant, canManageUser, applyTenantFilter } from '@/lib/auth-helpers';
import { maskConfidentialTask, maskConfidentialTasks } from '@/lib/task-privacy';
import { computeTaskReportMetrics } from '@/lib/reports';
import { spawnNextRecurringInstance } from '@/lib/recurrence';

import { db } from '@/lib/db';
import { createNotification } from '@/lib/notifications';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      count: vi.fn(),
    },
    teamMember: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    task: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    notification: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/notifications', () => ({
  createNotification: vi.fn(),
}));

describe('Security Audit: Multi-Tenant Isolation & Privacy Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Multi-Tenant Authorization (hasAccessToTenant)', () => {
    const actorCompA = {
      id: 'actor-1',
      email: 'user@compa.com',
      name: 'User Comp A',
      role: 'STAFF',
      companyId: 'company-a',
      siteId: 'site-a1',
    };

    it('denies access to resources in a different company', () => {
      const resourceCompB = { companyId: 'company-b', siteId: 'site-b1' };
      expect(hasAccessToTenant(actorCompA, resourceCompB)).toBe(false);
    });

    it('denies access to resources in a different site when actor has a siteId', () => {
      const resourceCompADifferentSite = { companyId: 'company-a', siteId: 'site-a2' };
      expect(hasAccessToTenant(actorCompA, resourceCompADifferentSite)).toBe(false);
    });

    it('allows access to resources in the same company and site', () => {
      const resourceCompASameSite = { companyId: 'company-a', siteId: 'site-a1' };
      expect(hasAccessToTenant(actorCompA, resourceCompASameSite)).toBe(true);
    });

    it('prevents cross-tenant access to tasks without a team by checking task.companyId', () => {
      const taskWithoutTeamCompB = { companyId: 'company-b', siteId: undefined };
      expect(hasAccessToTenant(actorCompA, taskWithoutTeamCompB)).toBe(false);
    });

    it('allows access if actor has a membership matching target company', () => {
      const resourceWithMemberships = {
        companyId: 'company-b',
        memberships: [{ companyId: 'company-a' }],
      };
      expect(hasAccessToTenant(actorCompA, resourceWithMemberships)).toBe(true);
    });

    it('allows SUPER_ADMIN cross-tenant access', () => {
      const superAdminActor = {
        id: 'super-admin',
        email: 'admin@platform.com',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        companyId: '',
      };
      const resourceCompB = { companyId: 'company-b', siteId: 'site-b1' };
      expect(hasAccessToTenant(superAdminActor, resourceCompB)).toBe(true);
    });
  });

  describe('2. Management Hierarchy & Access Control (canManageUser)', () => {

    it('prevents regular STAFF from managing another employee', async () => {
      const staffActor = {
        id: 'staff-1',
        email: 'staff@co.com',
        name: 'Staff Member',
        role: 'STAFF',
        companyId: 'comp-1',
      };

      db.user.findUnique.mockResolvedValueOnce({
        id: 'staff-2',
        companyId: 'comp-1',
        role: 'STAFF',
        reportsToId: null,
        memberships: [{ role: 'STAFF', companyId: 'comp-1' }],
      } as any);

      const canManage = await canManageUser(staffActor, 'staff-2');
      expect(canManage).toBe(false);
    });

    it('allows MANAGER to manage STAFF in the same company', async () => {
      const managerActor = {
        id: 'mgr-1',
        email: 'mgr@co.com',
        name: 'Manager User',
        role: 'MANAGER',
        companyId: 'comp-1',
      };

      db.user.findUnique.mockResolvedValueOnce({
        id: 'staff-4',
        companyId: 'comp-1',
        role: 'STAFF',
        reportsToId: null,
        memberships: [{ role: 'STAFF', companyId: 'comp-1' }],
      } as any);

      const canManage = await canManageUser(managerActor, 'staff-4');
      expect(canManage).toBe(true);
    });

    it('prevents MANAGER from managing users in a different company', async () => {
      const managerActor = {
        id: 'mgr-1',
        email: 'mgr@co.com',
        name: 'Manager User',
        role: 'MANAGER',
        companyId: 'comp-1',
      };

      db.user.findUnique.mockResolvedValueOnce({
        id: 'staff-5',
        companyId: 'comp-2',
        role: 'STAFF',
        reportsToId: null,
        memberships: [{ role: 'STAFF', companyId: 'comp-2' }],
      } as any);

      const canManage = await canManageUser(managerActor, 'staff-5');
      expect(canManage).toBe(false);
    });
  });

  describe('3. Confidential Task Privacy & Report Masking', () => {
    const rawConfidentialTask = {
      id: 'task-secret-99',
      title: 'Confidential Disciplinary Investigation',
      description: 'Private HR details regarding employee performance',
      isConfidential: true,
      assignedToId: 'emp-assigned',
      companyId: 'comp-1',
      dueDate: new Date('2026-10-15T12:00:00Z'),
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      estimatedHours: 4,
      comments: [{ id: 'comm-1', content: 'Sensitive internal note' }],
      attachments: [{ id: 'att-1', fileName: 'investigation_evidence.docx' }],
    };

    it('masks title and empties description, comments, and attachments for peers', () => {
      const peerId = 'emp-peer-123';
      const masked = maskConfidentialTask(rawConfidentialTask, peerId);

      expect(masked?.title).toBe('Confidential Task');
      expect(masked?.description).toBeNull();
      expect(masked?.comments).toEqual([]);
      expect(masked?.attachments).toEqual([]);
      // Duration and dates remain visible for resource scheduling
      expect(masked?.estimatedHours).toBe(4);
      expect(masked?.dueDate).toEqual(rawConfidentialTask.dueDate);
    });

    it('reveals full details to the assigned task owner', () => {
      const unmasked = maskConfidentialTask(rawConfidentialTask, 'emp-assigned');

      expect(unmasked?.title).toBe('Confidential Disciplinary Investigation');
      expect(unmasked?.description).toBe('Private HR details regarding employee performance');
      expect(unmasked?.comments).toHaveLength(1);
      expect(unmasked?.attachments).toHaveLength(1);
    });

    it('masks confidential titles in productivity report metrics for non-owners', () => {
      const metrics = computeTaskReportMetrics([rawConfidentialTask], 'emp-peer-123');
      expect(metrics[0].title).toBe('Confidential Task');
      expect(metrics[0].isConfidential).toBe(true);
    });

    it('preserves confidential titles in productivity report metrics for owner', () => {
      const metrics = computeTaskReportMetrics([rawConfidentialTask], 'emp-assigned');
      expect(metrics[0].title).toBe('Confidential Disciplinary Investigation');
      expect(metrics[0].isConfidential).toBe(true);
    });
  });

  describe('4. Recurring Task Confidentiality Inheritance', () => {

    it('carries over isConfidential and notifyUserId to next spawned recurring instance', async () => {
      const templateTask = {
        id: 'template-rec-1',
        title: 'Weekly 1-on-1 Confidential Sync',
        description: 'Private career discussion',
        isConfidential: true,
        notifyUserId: 'manager-10',
        companyId: 'comp-1',
        assignedToId: 'emp-1',
        teamId: 'team-1',
        categoryId: 'cat-1',
        processId: null,
        status: 'COMPLETE',
        priority: 'MEDIUM',
        estimatedHours: 1,
        dueDate: new Date('2026-10-01T10:00:00Z'),
        isRecurring: true,
        recurrencePattern: 'WEEKLY',
      };

      (db.task.findUnique as any).mockResolvedValueOnce(templateTask as any);
      (db.task.findFirst as any).mockResolvedValueOnce(null); // No existing active instance
      (db.task.create as any).mockImplementationOnce(async ({ data }: any) => ({
        id: 'new-spawned-instance',
        ...data,
      }));

      const spawned = await spawnNextRecurringInstance(templateTask);

      expect(spawned).toBeDefined();
      expect(db.task.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            isConfidential: true,
            notifyUserId: 'manager-10',
            title: 'Weekly 1-on-1 Confidential Sync',
          }),
        })
      );
    });
  });
});
