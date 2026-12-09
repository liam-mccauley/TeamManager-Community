import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET as getTeams } from '@/app/api/teams/route';
import { GET as getTasks } from '@/app/api/tasks/route';
import { db } from '@/lib/db';
import * as authHelpers from '@/lib/auth-helpers';
import * as teamHierarchy from '@/lib/team-hierarchy';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findMany: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/task-privacy', () => ({
  maskConfidentialTasks: vi.fn((tasks) => tasks),
}));

describe('Teams and Tasks Hierarchical API Scoping', () => {
  const mockActor: authHelpers.SessionUser = {
    id: 'user-manager',
    email: 'manager@example.com',
    name: 'Top Manager',
    role: 'MANAGER',
    companyId: 'company-1',
    siteId: 'site-1',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue(mockActor);
    vi.spyOn(authHelpers, 'applyTenantFilter').mockImplementation((_actor, base = {}) => ({
      ...base,
      companyId: 'company-1',
    }));
  });

  describe('GET /api/teams', () => {
    it('scopes teams using getHierarchicalTeamIds when hierarchical=true is requested', async () => {
      vi.spyOn(teamHierarchy, 'getHierarchicalTeamIds').mockResolvedValue(['team-direct', 'team-sub']);
      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-direct', name: 'Executive Team' },
        { id: 'team-sub', name: 'Operations Team' },
      ]);

      const req = new Request('http://localhost:3000/api/teams?hierarchical=true');
      const res = await getTeams(req);
      const json = await res.json();

      expect(teamHierarchy.getHierarchicalTeamIds).toHaveBeenCalledWith(mockActor);
      expect(db.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-1',
            id: { in: ['team-direct', 'team-sub'] },
          }),
        })
      );
      expect(json).toHaveLength(2);
    });

    it('returns direct teams only when memberOnly=true is requested', async () => {
      (db.team.findMany as any).mockResolvedValue([{ id: 'team-direct', name: 'Executive Team' }]);

      const req = new Request('http://localhost:3000/api/teams?memberOnly=true');
      const res = await getTeams(req);
      const json = await res.json();

      expect(db.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-1',
            members: { some: { userId: 'user-manager' } },
          }),
        })
      );
      expect(json).toHaveLength(1);
    });

    it('returns all company teams when neither hierarchical nor memberOnly is passed (admin views)', async () => {
      (db.team.findMany as any).mockResolvedValue([
        { id: 'team-1', name: 'Team 1' },
        { id: 'team-2', name: 'Team 2' },
      ]);

      const req = new Request('http://localhost:3000/api/teams');
      const res = await getTeams(req);
      const json = await res.json();

      expect(db.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { companyId: 'company-1' },
        })
      );
      expect(json).toHaveLength(2);
    });
  });

  describe('GET /api/tasks', () => {
    it('scopes "All Tasks" to tasks belonging to hierarchical teams or assigned to the user', async () => {
      vi.spyOn(teamHierarchy, 'getHierarchicalTeamIds').mockResolvedValue(['team-direct', 'team-sub']);
      (db.task.findMany as any).mockResolvedValue([
        { id: 'task-1', title: 'Task in direct team', teamId: 'team-direct' },
        { id: 'task-2', title: 'Task in sub team', teamId: 'team-sub' },
      ]);

      const req = new Request('http://localhost:3000/api/tasks');
      const res = await getTasks(req);
      const json = await res.json();

      expect(teamHierarchy.getHierarchicalTeamIds).toHaveBeenCalledWith(mockActor);
      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-1',
            OR: [
              { teamId: { in: ['team-direct', 'team-sub'] } },
              { assignedToId: 'user-manager' },
              { collaborators: { some: { userId: 'user-manager' } } },
            ],
          }),
        })
      );
      expect(json).toHaveLength(2);
    });

    it('does not restrict to hierarchical teams if a specific teamId is explicitly provided', async () => {
      (db.task.findMany as any).mockResolvedValue([
        { id: 'task-1', title: 'Task in selected team', teamId: 'team-selected' },
      ]);

      const req = new Request('http://localhost:3000/api/tasks?teamId=team-selected');
      const res = await getTasks(req);
      const json = await res.json();

      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'company-1',
            teamId: 'team-selected',
          }),
        })
      );
      expect(json).toHaveLength(1);
    });
  });

  describe('GET /api/workload/team/[id]', () => {
    it('forbids access (403) if a non-manager user is not a member of the team', async () => {
      const { GET: getWorkload } = await import('@/app/api/workload/team/[id]/route');

      vi.spyOn(authHelpers, 'getSessionUser').mockResolvedValue({
        ...mockActor,
        id: 'user-outsider',
        role: 'USER',
      });

      (db.team as any).findUnique = vi.fn().mockResolvedValue({
        id: 'team-foreign',
        companyId: 'company-1',
        members: [{ userId: 'other-user', user: { id: 'other-user' } }],
      });

      const req = new Request('http://localhost:3000/api/workload/team/team-foreign');
      const res = await getWorkload(req, { params: Promise.resolve({ id: 'team-foreign' }) });

      expect(res.status).toBe(403);
    });
  });
});
