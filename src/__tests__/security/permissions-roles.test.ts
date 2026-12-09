import { describe, it, expect, vi, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { getSessionUser, canManageUser, isManagerOrAbove, isTeamLeaderOf, SessionUser } from '@/lib/auth-helpers';
import { canViewConfidential, canSetConfidential, canReassignTask } from '@/lib/task-permissions';
import { canUseSmartRebalancer } from '@/lib/rebalancer';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';
import { DELETE as deleteSuperAdmin } from '@/app/api/super-admin/admins/[id]/route';
import { POST as createSuperAdmin, GET as getSuperAdmins } from '@/app/api/super-admin/admins/route';
import { PATCH as updateTeamMember, DELETE as removeTeamMember } from '@/app/api/teams/[id]/members/[userId]/route';
import { GET as getProductivityReport } from '@/app/api/reports/productivity/route';
import { PATCH as updateUser } from '@/app/api/users/[id]/route';

vi.mock('@/lib/db', () => ({
  db: {
    superAdmin: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
      upsert: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    company: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    companyMember: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    team: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    teamMember: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
      upsert: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-helpers')>();
  return {
    ...actual,
    getSessionUser: vi.fn(),
  };
});

vi.mock('next/headers', () => ({
  cookies: vi.fn().mockResolvedValue({
    get: vi.fn().mockReturnValue(undefined),
  }),
}));

describe('Permission & Role Architecture Overhaul', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Five-Role Model & Team Leader Differentiation', () => {
    const regularUser: SessionUser = {
      id: 'usr-1',
      email: 'user@company.com',
      name: 'Regular User',
      role: 'USER',
      companyId: 'comp-1',
      siteId: 'site-1',
      canMarkConfidential: false,
      canReallocateTasks: false,
      ledTeamIds: [],
      isTeamLeader: false,
    };

    const teamLeaderUser: SessionUser = {
      id: 'tl-1',
      email: 'leader@company.com',
      name: 'Team Leader',
      role: 'USER',
      companyId: 'comp-1',
      siteId: 'site-1',
      canMarkConfidential: false,
      canReallocateTasks: false,
      ledTeamIds: ['team-alpha'],
      isTeamLeader: true,
    };

    const managerUser: SessionUser = {
      id: 'mgr-1',
      email: 'manager@company.com',
      name: 'Operations Manager',
      role: 'MANAGER',
      companyId: 'comp-1',
      siteId: 'site-1',
      canMarkConfidential: true,
      canReallocateTasks: true,
      ledTeamIds: [],
      isTeamLeader: false,
    };

    const companyAdminUser: SessionUser = {
      id: 'admin-1',
      email: 'admin@company.com',
      name: 'Company Admin',
      role: 'COMPANY_ADMIN',
      companyId: 'comp-1',
      siteId: 'site-1',
      canMarkConfidential: true,
      canReallocateTasks: true,
      ledTeamIds: [],
      isTeamLeader: false,
    };

    const superAdminUser: SessionUser = {
      id: 'sa-1',
      email: 'superadmin@platform.com',
      name: 'Super Admin',
      role: 'SUPER_ADMIN',
      companyId: 'comp-1',
      siteId: '',
      canMarkConfidential: true,
      canReallocateTasks: true,
      ledTeamIds: [],
      isTeamLeader: false,
    };

    it('identifies managers, company admins, and super admins via isManagerOrAbove', () => {
      expect(isManagerOrAbove(regularUser.role)).toBe(false);
      expect(isManagerOrAbove(teamLeaderUser.role)).toBe(false); // Team Leader has role USER
      expect(isManagerOrAbove(managerUser.role)).toBe(true);
      expect(isManagerOrAbove(companyAdminUser.role)).toBe(true);
      expect(isManagerOrAbove(superAdminUser.role)).toBe(true);
    });

    it('verifies team leadership via isTeamLeaderOf', () => {
      expect(isTeamLeaderOf(teamLeaderUser, 'team-alpha')).toBe(true);
      expect(isTeamLeaderOf(teamLeaderUser, 'team-beta')).toBe(false);
      expect(isTeamLeaderOf(regularUser, 'team-alpha')).toBe(false);
    });

    it('removes hierarchy cascading: Managers and Admins access all teams, USERs access only direct teams', async () => {
      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-alpha', members: [{ userId: 'tl-1', isLeader: true }] },
        { id: 'team-beta', members: [{ userId: 'usr-99', isLeader: false }] },
        { id: 'team-gamma', members: [{ userId: 'usr-88', isLeader: false }] },
      ]);

      // Managers and Admins receive all company teams directly
      const managerTeams = await getHierarchicalTeamIds(managerUser);
      expect(managerTeams).toEqual(['team-alpha', 'team-beta', 'team-gamma']);

      const adminTeams = await getHierarchicalTeamIds(companyAdminUser);
      expect(adminTeams).toEqual(['team-alpha', 'team-beta', 'team-gamma']);

      // Team Leader (role USER) receives only teams they belong to
      const leaderTeams = await getHierarchicalTeamIds(teamLeaderUser);
      expect(leaderTeams).toEqual(['team-alpha']);

      // Regular User receives only teams they belong to
      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-alpha', members: [{ userId: 'tl-1', isLeader: true }, { userId: 'usr-1', isLeader: false }] },
        { id: 'team-beta', members: [{ userId: 'usr-99', isLeader: false }] },
      ]);
      const userTeams = await getHierarchicalTeamIds(regularUser);
      expect(userTeams).toEqual(['team-alpha']);
    });

    it('verifies task confidentiality rules: Manager views all, Team Leader views led team, USER views only assigned/collaborated', () => {
      const alphaConfidentialTask = {
        id: 't-1',
        isConfidential: true,
        teamId: 'team-alpha',
        assignedToId: 'usr-99',
      };
      const betaConfidentialTask = {
        id: 't-2',
        isConfidential: true,
        teamId: 'team-beta',
        assignedToId: 'usr-99',
      };

      // Manager views all confidential tasks across company
      expect(canViewConfidential(managerUser, alphaConfidentialTask)).toBe(true);
      expect(canViewConfidential(managerUser, betaConfidentialTask)).toBe(true);

      // Team Leader views confidential tasks in their led team, but NOT in other teams
      expect(canViewConfidential(teamLeaderUser, alphaConfidentialTask)).toBe(true);
      expect(canViewConfidential(teamLeaderUser, betaConfidentialTask)).toBe(false);

      // Regular user cannot view confidential tasks they are not assigned to
      expect(canViewConfidential(regularUser, alphaConfidentialTask)).toBe(false);
      expect(canViewConfidential(regularUser, { ...alphaConfidentialTask, assignedToId: 'usr-1' })).toBe(true);
    });

    it('verifies Smart Rebalancer access: Manager and Company Admin across company, Team Leader in led team', () => {
      const teamAlpha = { id: 'team-alpha' };
      const teamBeta = { id: 'team-beta' };

      expect(canUseSmartRebalancer(managerUser, teamAlpha)).toBe(true);
      expect(canUseSmartRebalancer(managerUser, teamBeta)).toBe(true);

      expect(canUseSmartRebalancer(teamLeaderUser, teamAlpha)).toBe(true);
      expect(canUseSmartRebalancer(teamLeaderUser, teamBeta)).toBe(false);

      expect(canUseSmartRebalancer(regularUser, teamAlpha)).toBe(false);
    });

    it('verifies task reallocation: Team Leader can reallocate tasks in led team', () => {
      const alphaTask = { id: 't-1', teamId: 'team-alpha', assignedToId: 'usr-2' };
      const betaTask = { id: 't-2', teamId: 'team-beta', assignedToId: 'usr-3' };

      expect(canReassignTask(managerUser, alphaTask, 'usr-4')).toBe(true);
      expect(canReassignTask(teamLeaderUser, alphaTask, 'usr-4')).toBe(true);
      expect(canReassignTask(teamLeaderUser, betaTask, 'usr-4')).toBe(false);
      expect(canReassignTask(regularUser, alphaTask, 'usr-4')).toBe(false);
    });
  });

  describe('2. Team Leader Promotion & Scope Enforcement', () => {
    it('restricts promoting or demoting Team Leaders to SUPER_ADMIN, COMPANY_ADMIN, or MANAGER', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      
      // Attempt by a regular USER (or Team Leader) to promote someone to Team Leader
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'tl-1',
        email: 'leader@company.com',
        name: 'Team Leader',
        role: 'USER',
        companyId: 'comp-1',
        siteId: 'site-1',
        ledTeamIds: ['team-alpha'],
        isTeamLeader: true,
      });

      const patchReq = new Request('http://localhost/api/teams/team-alpha/members/usr-2', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isLeader: true }),
      });

      const patchRes = await updateTeamMember(patchReq, {
        params: Promise.resolve({ id: 'team-alpha', userId: 'usr-2' }),
      });

      expect(patchRes.status).toBe(403);
      expect(await patchRes.text()).toContain('Only managers and administrators can assign team leaders');
    });

    it('allows Manager to promote a team member to Team Leader', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'mgr-1',
        email: 'manager@company.com',
        name: 'Manager',
        role: 'MANAGER',
        companyId: 'comp-1',
        siteId: 'site-1',
      });

      (db.team.findUnique as any).mockResolvedValueOnce({
        id: 'team-alpha',
        companyId: 'comp-1',
      });

      (db.teamMember.findUnique as any).mockResolvedValueOnce({
        userId: 'usr-2',
        teamId: 'team-alpha',
        isLeader: false,
      });

      (db.teamMember.update as any).mockResolvedValueOnce({
        userId: 'usr-2',
        teamId: 'team-alpha',
        isLeader: true,
        user: { id: 'usr-2', name: 'User 2', email: 'u2@comp.com', role: 'USER' },
      });

      const patchReq = new Request('http://localhost/api/teams/team-alpha/members/usr-2', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isLeader: true }),
      });

      const patchRes = await updateTeamMember(patchReq, {
        params: Promise.resolve({ id: 'team-alpha', userId: 'usr-2' }),
      });

      expect(patchRes.status).toBe(200);
      const data = await patchRes.json();
      expect(data.isLeader).toBe(true);
    });

    it('prevents a Team Leader (role USER) from removing another Team Leader or a Manager', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'tl-1',
        email: 'leader@company.com',
        name: 'Team Leader',
        role: 'USER',
        companyId: 'comp-1',
        siteId: 'site-1',
        ledTeamIds: ['team-alpha'],
        isTeamLeader: true,
      });

      (db.team.findUnique as any).mockResolvedValueOnce({
        id: 'team-alpha',
        companyId: 'comp-1',
        members: [{ userId: 'tl-1', isLeader: true }, { userId: 'tl-2', isLeader: true }],
      });

      (db.teamMember.findUnique as any).mockResolvedValueOnce({
        userId: 'tl-2',
        teamId: 'team-alpha',
        isLeader: true,
        user: { id: 'tl-2', role: 'USER' },
      });

      const delReq = new Request('http://localhost/api/teams/team-alpha/members/tl-2', { method: 'DELETE' });
      const delRes = await removeTeamMember(delReq, {
        params: Promise.resolve({ id: 'team-alpha', userId: 'tl-2' }),
      });

      expect(delRes.status).toBe(403);
      expect(await delRes.text()).toContain('Team leaders cannot remove other team leaders');
    });
  });

  describe('3. Dedicated SuperAdmin Table & Complete Domain Separation', () => {
    it('creates a Super Admin in dedicated db.superAdmin table without requiring company or site', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'root@platform.com',
        name: 'Root Admin',
        role: 'SUPER_ADMIN',
        companyId: '',
        siteId: '',
      });

      (db.superAdmin.findUnique as any).mockResolvedValueOnce(null);
      (db.superAdmin.create as any).mockResolvedValueOnce({
        id: 'sa-2',
        email: 'newadmin@platform.com',
        name: 'New Super Admin',
      });

      const postReq = new Request('http://localhost/api/super-admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'newadmin@platform.com', name: 'New Super Admin' }),
      });

      const postRes = await createSuperAdmin(postReq);
      expect(postRes.status).toBe(201);
      const data = await postRes.json();
      expect(data.email).toBe('newadmin@platform.com');
      expect(data.role).toBe('SUPER_ADMIN');
      expect(db.superAdmin.create).toHaveBeenCalledWith({
        data: {
          email: 'newadmin@platform.com',
          name: 'New Super Admin',
        },
      });
      // db.user was NOT called
      expect(db.user.create).not.toHaveBeenCalled();
    });

    it('allows a Super Admin to delete another Super Admin completely from db.superAdmin', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'root@platform.com',
        name: 'Root Admin',
        role: 'SUPER_ADMIN',
        companyId: '',
        siteId: '',
      });

      (db.superAdmin.findUnique as any).mockResolvedValueOnce({
        id: 'sa-2',
        email: 'other@platform.com',
        name: 'Other Admin',
      });
      (db.superAdmin.count as any).mockResolvedValueOnce(2);
      (db.superAdmin.delete as any).mockResolvedValueOnce({ id: 'sa-2' });

      const delReq = new Request('http://localhost/api/super-admin/admins/sa-2', { method: 'DELETE' });
      const delRes = await deleteSuperAdmin(delReq, { params: Promise.resolve({ id: 'sa-2' }) });

      expect(delRes.status).toBe(200);
      expect(db.superAdmin.delete).toHaveBeenCalledWith({ where: { id: 'sa-2' } });
    });

    it('blocks a Super Admin from removing themselves', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'root@platform.com',
        name: 'Root Admin',
        role: 'SUPER_ADMIN',
        companyId: '',
        siteId: '',
      });

      (db.superAdmin.findUnique as any).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'root@platform.com',
      });

      const delReq = new Request('http://localhost/api/super-admin/admins/sa-1', { method: 'DELETE' });
      const delRes = await deleteSuperAdmin(delReq, { params: Promise.resolve({ id: 'sa-1' }) });

      expect(delRes.status).toBe(400);
      const data = await delRes.json();
      expect(data.error).toContain('You cannot remove your own Super Admin access');
    });

    it('blocks removing the only remaining Super Admin in the system', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'sa-1',
        email: 'root@platform.com',
        name: 'Root Admin',
        role: 'SUPER_ADMIN',
        companyId: '',
        siteId: '',
      });

      (db.superAdmin.findUnique as any).mockResolvedValueOnce({
        id: 'sa-2',
        email: 'second@platform.com',
      });
      (db.superAdmin.count as any).mockResolvedValueOnce(1); // Only 1 remaining

      const delReq = new Request('http://localhost/api/super-admin/admins/sa-2', { method: 'DELETE' });
      const delRes = await deleteSuperAdmin(delReq, { params: Promise.resolve({ id: 'sa-2' }) });

      expect(delRes.status).toBe(400);
      const data = await delRes.json();
      expect(data.error).toContain('Cannot remove the only remaining Super Admin');
    });
  });

  describe('4. Company Admin Self-Removal Protection & User Management', () => {
    it('allows Company Admin to manage and remove other Company Admins, but prevents managing themselves', async () => {
      const adminActor: SessionUser = {
        id: 'ca-1',
        email: 'admin1@comp.com',
        name: 'Admin 1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
        siteId: 'site-1',
      };

      (db.user.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'ca-2') {
          return Promise.resolve({
            id: 'ca-2',
            companyId: 'comp-1',
            role: 'COMPANY_ADMIN',
            memberships: [{ companyId: 'comp-1', role: 'COMPANY_ADMIN' }],
          });
        }
        if (where.id === 'ca-1') {
          return Promise.resolve({
            id: 'ca-1',
            companyId: 'comp-1',
            role: 'COMPANY_ADMIN',
            memberships: [{ companyId: 'comp-1', role: 'COMPANY_ADMIN' }],
          });
        }
        return Promise.resolve(null);
      });

      // Admin 1 managing Admin 2 -> Allowed
      expect(await canManageUser(adminActor, 'ca-2')).toBe(true);

      // Admin 1 managing Admin 1 (themselves) -> Blocked
      expect(await canManageUser(adminActor, 'ca-1')).toBe(false);
    });

    it('allows Company Admin to update their own shift via PATCH /api/users/[id], while blocking self role/permission changes', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      const adminActor: SessionUser = {
        id: 'ca-1',
        email: 'admin1@comp.com',
        name: 'Admin 1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
        siteId: 'site-1',
      };

      vi.mocked(getSessionUser).mockResolvedValue(adminActor);
      (db.user.update as any).mockResolvedValue({
        id: 'ca-1',
        name: 'Admin 1',
        role: 'COMPANY_ADMIN',
        shiftStart: '08:00',
        shiftEnd: '16:00',
        hoursPerWeek: 37.5,
        lunchMinutes: 30,
        isAuthorised: true,
      });
      (db.companyMember.upsert as any).mockResolvedValue({});
      (db.companyMember.findUnique as any).mockResolvedValue({
        userId: 'ca-1',
        companyId: 'comp-1',
        role: 'COMPANY_ADMIN',
        isAuthorised: true,
      });

      // 1. Self shift update -> Allowed (200)
      const shiftReq = new Request('http://localhost/api/users/ca-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shiftStart: '08:00',
          shiftEnd: '16:00',
          hoursPerWeek: 37.5,
          lunchMinutes: 30,
        }),
      });
      const shiftRes = await updateUser(shiftReq, { params: Promise.resolve({ id: 'ca-1' }) });
      expect(shiftRes.status).toBe(200);
      expect(db.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ca-1' },
          data: expect.objectContaining({
            shiftStart: '08:00',
            shiftEnd: '16:00',
            hoursPerWeek: 37.5,
            lunchMinutes: 30,
          }),
        })
      );

      // 2. Self role/permission modification -> Blocked (403)
      const roleReq = new Request('http://localhost/api/users/ca-1', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'USER' }),
      });
      const roleRes = await updateUser(roleReq, { params: Promise.resolve({ id: 'ca-1' }) });
      expect(roleRes.status).toBe(403);
    });

    it('allows Team Leader to manage shifts/skills for USER members in their led teams', async () => {
      const teamLeaderActor: SessionUser = {
        id: 'tl-1',
        email: 'leader@comp.com',
        name: 'Team Leader',
        role: 'USER',
        companyId: 'comp-1',
        siteId: 'site-1',
        ledTeamIds: ['team-alpha'],
        isTeamLeader: true,
      };

      (db.user.findUnique as any).mockImplementation(({ where }: any) => {
        if (where.id === 'usr-team-alpha') {
          return Promise.resolve({
            id: 'usr-team-alpha',
            companyId: 'comp-1',
            role: 'USER',
            teams: [{ teamId: 'team-alpha' }],
            memberships: [{ companyId: 'comp-1', role: 'USER' }],
          });
        }
        if (where.id === 'usr-team-beta') {
          return Promise.resolve({
            id: 'usr-team-beta',
            companyId: 'comp-1',
            role: 'USER',
            teams: [{ teamId: 'team-beta' }],
            memberships: [{ companyId: 'comp-1', role: 'USER' }],
          });
        }
        if (where.id === 'mgr-team-alpha') {
          return Promise.resolve({
            id: 'mgr-team-alpha',
            companyId: 'comp-1',
            role: 'MANAGER',
            teams: [{ teamId: 'team-alpha' }],
            memberships: [{ companyId: 'comp-1', role: 'MANAGER' }],
          });
        }
        return Promise.resolve(null);
      });

      // User in led team -> Allowed
      expect(await canManageUser(teamLeaderActor, 'usr-team-alpha')).toBe(true);

      // User in another team -> Blocked
      expect(await canManageUser(teamLeaderActor, 'usr-team-beta')).toBe(false);

      // Manager even in same team -> Blocked
      expect(await canManageUser(teamLeaderActor, 'mgr-team-alpha')).toBe(false);
    });
  });

  describe('5. Productivity Reports Scoping', () => {
    it('scopes productivity reports strictly to actor.id for standard USER', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'usr-1',
        email: 'user@comp.com',
        name: 'User 1',
        role: 'USER',
        companyId: 'comp-1',
        siteId: 'site-1',
        ledTeamIds: [],
        isTeamLeader: false,
      });

      (db.task.findMany as any).mockResolvedValueOnce([]);

      const req = new Request('http://localhost/api/reports/productivity');
      await getProductivityReport(req);

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            assignedToId: 'usr-1',
            companyId: 'comp-1',
          }),
        })
      );
    });

    it('scopes productivity reports to ledTeamIds for TEAM LEADER', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'tl-1',
        email: 'leader@comp.com',
        name: 'Team Leader',
        role: 'USER',
        companyId: 'comp-1',
        siteId: 'site-1',
        ledTeamIds: ['team-alpha', 'team-beta'],
        isTeamLeader: true,
      });

      (db.task.findMany as any).mockResolvedValueOnce([]);

      const req = new Request('http://localhost/api/reports/productivity');
      await getProductivityReport(req);

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            teamId: { in: ['team-alpha', 'team-beta'] },
            companyId: 'comp-1',
          }),
        })
      );
    });

    it('allows MANAGER to query across entire company', async () => {
      const { getSessionUser } = await import('@/lib/auth-helpers');
      vi.mocked(getSessionUser).mockResolvedValueOnce({
        id: 'mgr-1',
        email: 'manager@comp.com',
        name: 'Manager',
        role: 'MANAGER',
        companyId: 'comp-1',
        siteId: 'site-1',
        ledTeamIds: [],
        isTeamLeader: false,
      });

      (db.task.findMany as any).mockResolvedValueOnce([]);

      const req = new Request('http://localhost/api/reports/productivity');
      await getProductivityReport(req);

      // Manager query does not restrict assignedToId or teamId by default
      const lastCall = (db.task.findMany as any).mock.calls[0][0];
      expect(lastCall.where.assignedToId).toBeUndefined();
      expect(lastCall.where.teamId).toBeUndefined();
      expect(lastCall.where.companyId).toBe('comp-1');
    });
  });
});
