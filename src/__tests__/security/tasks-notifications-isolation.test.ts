import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as createTask } from '@/app/api/tasks/route';
import { DELETE as deleteDependency } from '@/app/api/tasks/[id]/dependencies/route';
import { getUserNotifications, getUnreadCount } from '@/lib/notifications';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    company: {
      findUnique: vi.fn(),
    },
    team: {
      findUnique: vi.fn(),
    },
    teamMember: {
      findFirst: vi.fn(),
    },
    category: {
      findUnique: vi.fn(),
    },
    process: {
      findUnique: vi.fn(),
    },
    skill: {
      findMany: vi.fn(),
    },
    task: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    taskDependency: {
      findUnique: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    notification: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    getSessionUser: vi.fn(),
  };
});

describe('Phase 5 Security: Tasks, Dependencies & Notifications Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const actorCompanyB = {
    id: 'user-b-uuid',
    email: 'user@companyb.com',
    role: 'STAFF',
    companyId: 'company-b',
    siteId: 'site-b',
  };

  describe('1. Task Creation Skill Tenant Validation (POST /api/tasks)', () => {
    it('only connects required skills that belong to the active company', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      (db.team.findUnique as any).mockResolvedValueOnce({
        id: 'team-b-uuid',
        companyId: 'company-b',
        siteId: 'site-b',
      });

      // teamMember check
      (db.teamMember.findFirst as any).mockResolvedValueOnce({
        userId: 'user-b-uuid',
        teamId: 'team-b-uuid',
      });

      // Company skills enabled check
      (db.company.findUnique as any).mockResolvedValueOnce({
        id: 'company-b',
        skillsEnabled: true,
      });

      // Only 'skill-b-valid' belongs to company-b; 'skill-a-invalid' belongs to company-a
      (db.skill.findMany as any).mockResolvedValueOnce([
        { id: 'skill-b-valid', companyId: 'company-b' },
      ]);

      (db.task.create as any).mockResolvedValueOnce({
        id: 'task-new-uuid',
        title: 'New Task',
        companyId: 'company-b',
      });

      const request = new Request('http://localhost/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'New Task',
          teamId: 'team-b-uuid',
          dueDate: new Date().toISOString(),
          priority: 'MEDIUM',
          requiredSkillIds: ['skill-b-valid', 'skill-a-invalid'],
        }),
      });

      const response = await createTask(request);
      expect(response.status).toBe(201);

      // Verify db.skill.findMany was called with companyId: 'company-b'
      expect(db.skill.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-b',
          }),
        })
      );

      // Verify task creation only connected the valid skill
      expect(db.task.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            requiredSkills: {
              create: [
                { skill: { connect: { id: 'skill-b-valid' } } },
              ],
            },
          }),
        })
      );
    });
  });

  describe('2. Task Dependency Deletion IDOR Protection', () => {
    it('rejects deleting a dependency if it does not belong to the given task', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      // Task belongs to company-b
      (db.task.findUnique as any).mockResolvedValueOnce({
        id: 'task-100',
        companyId: 'company-b',
      });

      // Dependency belongs to a DIFFERENT task in another company (IDOR attack attempt)
      (db.taskDependency.findUnique as any).mockResolvedValueOnce({
        id: 'dep-foreign-uuid',
        taskId: 'task-999-other-company',
      });

      const request = new Request('http://localhost/api/tasks/task-100/dependencies?dependencyId=dep-foreign-uuid', {
        method: 'DELETE',
      });

      const response = await deleteDependency(request, { params: Promise.resolve({ id: 'task-100' }) });
      expect(response.status).toBe(404);
      expect(db.taskDependency.delete).not.toHaveBeenCalled();
    });
  });

  describe('3. Notifications Scoping to Active Tenant', () => {
    it('scopes getUserNotifications to the active company', async () => {
      (db.notification.findMany as any).mockResolvedValueOnce([]);

      await getUserNotifications('user-b-uuid', 'company-b');

      expect(db.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'user-b-uuid',
            OR: [
              { companyId: 'company-b' },
              { companyId: null },
            ],
          }),
        })
      );
    });

    it('scopes getUnreadCount to the active company', async () => {
      (db.notification.count as any).mockResolvedValueOnce(0);

      await getUnreadCount('user-b-uuid', 'company-b');

      expect(db.notification.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'user-b-uuid',
            isRead: false,
            OR: [
              { companyId: 'company-b' },
              { companyId: null },
            ],
          }),
        })
      );
    });
  });
});
