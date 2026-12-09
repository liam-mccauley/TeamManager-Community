import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';
import { GET as getTeamsGET } from '@/app/api/teams/route';
import { GET as getTasksGET } from '@/app/api/tasks/route';
import { GET as getTeamWorkloadGET } from '@/app/api/workload/team/[id]/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual: any = await importOriginal();
  return {
    ...actual,
    getSessionUser: vi.fn(),
  };
});

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

describe('Virtual Super Admin Universal Team & Task Access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. getHierarchicalTeamIds for Super Admin', () => {
    it('returns all company team IDs for SUPER_ADMIN even if not manager or member', async () => {
      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-1', managerId: 'mgr-1', members: [{ userId: 'user-1' }] },
        { id: 'team-2', managerId: 'mgr-2', members: [{ userId: 'user-2' }] },
        { id: 'team-3', managerId: 'mgr-3', members: [] },
      ]);

      const superAdminActor = {
        id: 'sa-virtual-id',
        email: 'super@company.com',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
        siteId: '',
        isEnteredCompany: true,
      };

      const teamIds = await getHierarchicalTeamIds(superAdminActor);
      expect(teamIds).toEqual(['team-1', 'team-2', 'team-3']);
    });
  });

  describe('2. GET /api/teams Scoping for Super Admin', () => {
    it('returns all company teams when hierarchical=true or memberOnly=true for SUPER_ADMIN', async () => {
      const superAdminActor = {
        id: 'sa-virtual-id',
        email: 'super@company.com',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
        siteId: '',
        isEnteredCompany: true,
      };
      (getSessionUser as any).mockResolvedValue(superAdminActor);

      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-1', name: 'Alpha', members: [], manager: null },
        { id: 'team-2', name: 'Beta', members: [], manager: null },
      ]);

      // Hierarchical query
      const reqHierarchical = new Request('http://localhost:3000/api/teams?hierarchical=true');
      const res1 = await getTeamsGET(reqHierarchical);
      expect(res1.status).toBe(200);
      const teams1 = await res1.json();
      expect(teams1.length).toBe(2);

      // MemberOnly query (e.g. Channels page)
      const reqMemberOnly = new Request('http://localhost:3000/api/teams?memberOnly=true');
      const res2 = await getTeamsGET(reqMemberOnly);
      expect(res2.status).toBe(200);
      const teams2 = await res2.json();
      expect(teams2.length).toBe(2);
    });
  });

  describe('3. GET /api/tasks Scoping for Super Admin', () => {
    it('returns all company tasks without restricting to personal assigned/collaborator/team IDs', async () => {
      const superAdminActor = {
        id: 'sa-virtual-id',
        email: 'super@company.com',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
        siteId: '',
        isEnteredCompany: true,
      };
      (getSessionUser as any).mockResolvedValue(superAdminActor);

      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-1', managerId: 'mgr-1', members: [] },
      ]);

      (db.task.findMany as any).mockImplementation((args: any) => {
        // Assert that where clause does NOT restrict with OR: [ { teamId: in [] }, { assignedToId: 'sa-virtual-id' } ]
        expect(args.where.OR).toBeUndefined();
        expect(args.where.companyId).toBe('comp-1');
        return Promise.resolve([
          { id: 'task-1', title: 'Company Task 1', companyId: 'comp-1' },
          { id: 'task-2', title: 'Company Task 2', companyId: 'comp-1' },
        ]);
      });

      const req = new Request('http://localhost:3000/api/tasks');
      const res = await getTasksGET(req);
      expect(res.status).toBe(200);
      const tasks = await res.json();
      expect(tasks.length).toBe(2);
    });
  });

  describe('4. GET /api/workload/team/[id] for Super Admin', () => {
    it('allows SUPER_ADMIN to inspect any team workload board in company', async () => {
      const superAdminActor = {
        id: 'sa-virtual-id',
        email: 'super@company.com',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
        companyId: 'comp-1',
        siteId: '',
        isEnteredCompany: true,
      };
      (getSessionUser as any).mockResolvedValue(superAdminActor);

      (db.team.findUnique as any).mockResolvedValue({
        id: 'team-foreign',
        name: 'Warehouse Operations',
        companyId: 'comp-1',
        manager: { id: 'mgr-foreign', name: 'Bob Manager', email: 'bob@corp.com' },
        members: [{ user: { id: 'worker-1', name: 'Alice Worker' } }],
      });

      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-foreign', managerId: 'mgr-foreign', members: [{ userId: 'worker-1' }] },
      ]);

      (db.task.findMany as any).mockResolvedValue([]);

      const req = new Request('http://localhost:3000/api/workload/team/team-foreign');
      const res = await getTeamWorkloadGET(req, {
        params: Promise.resolve({ id: 'team-foreign' }),
      });
      expect(res.status).toBe(200);
    });
  });
});
