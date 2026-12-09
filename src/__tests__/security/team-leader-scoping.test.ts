import { describe, it, expect, vi, beforeEach } from 'vitest';
import { db } from '@/lib/db';
import { getSessionUser, SessionUser } from '@/lib/auth-helpers';
import { GET as getTeams } from '@/app/api/teams/route';
import { GET as getTeamById } from '@/app/api/teams/[id]/route';
import { GET as getTeamMembers } from '@/app/api/teams/[id]/members/route';
import { GET as getTasks } from '@/app/api/tasks/route';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    teamMember: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth-helpers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-helpers')>();
  return {
    ...actual,
    getSessionUser: vi.fn(),
  };
});

describe('Least Privilege Backend Scoping for Team Leaders & Non-Managers', () => {
  const mockTeamLeader: SessionUser = {
    id: 'tl-1',
    email: 'leader@company.com',
    name: 'Team Leader Alpha',
    role: 'USER',
    companyId: 'comp-1',
    siteId: 'site-1',
    canMarkConfidential: false,
    canReallocateTasks: true,
    ledTeamIds: ['team-alpha'],
    isTeamLeader: true,
  };

  const mockManager: SessionUser = {
    id: 'mgr-1',
    email: 'manager@company.com',
    name: 'Company Manager',
    role: 'MANAGER',
    companyId: 'comp-1',
    siteId: 'site-1',
    canMarkConfidential: true,
    canReallocateTasks: true,
    ledTeamIds: [],
    isTeamLeader: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. GET /api/teams least-privilege scoping', () => {
    it('scopes GET /api/teams to hierarchical/accessible teams by default for Team Leader (without query params)', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockTeamLeader);

      // getHierarchicalTeamIds queries team.findMany
      vi.mocked(db.team.findMany).mockResolvedValueOnce([
        { id: 'team-alpha', members: [{ userId: 'tl-1', isLeader: true }] },
        { id: 'team-beta', members: [{ userId: 'usr-99', isLeader: false }] },
      ] as any);

      // Then GET /api/teams queries team.findMany with filtered id: { in: ['team-alpha'] }
      vi.mocked(db.team.findMany).mockResolvedValueOnce([
        {
          id: 'team-alpha',
          name: 'Team Alpha',
          companyId: 'comp-1',
          members: [{ userId: 'tl-1', isLeader: true, user: { id: 'tl-1', name: 'Leader Alpha' } }],
        },
      ] as any);

      const req = new Request('http://localhost/api/teams');
      const res = await getTeams(req);
      expect(res.status).toBe(200);

      // Verify second db.team.findMany call was called with least privilege id: { in: ['team-alpha'] }
      expect(db.team.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'comp-1',
            id: { in: ['team-alpha'] },
          }),
        })
      );
      const data = await res.json();
      expect(data).toHaveLength(1);
      expect(data[0].id).toBe('team-alpha');
    });

    it('returns all company teams for a MANAGER without restriction', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockManager);

      vi.mocked(db.team.findMany).mockResolvedValueOnce([
        { id: 'team-alpha', name: 'Team Alpha', companyId: 'comp-1', members: [] },
        { id: 'team-beta', name: 'Team Beta', companyId: 'comp-1', members: [] },
      ] as any);

      const req = new Request('http://localhost/api/teams');
      const res = await getTeams(req);
      expect(res.status).toBe(200);

      expect(db.team.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'comp-1',
          }),
        })
      );
      // should NOT have restricted id: { in: ... }
      const lastCall = vi.mocked(db.team.findMany).mock.calls[0][0];
      expect(lastCall?.where?.id).toBeUndefined();

      const data = await res.json();
      expect(data).toHaveLength(2);
    });
  });

  describe('2. GET /api/teams/[id] access control', () => {
    it('returns 403 Forbidden when Team Leader attempts to fetch details of team-beta', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockTeamLeader);

      vi.mocked(db.team.findUnique).mockResolvedValueOnce({
        id: 'team-beta',
        companyId: 'comp-1',
        members: [
          { userId: 'usr-beta-1', isLeader: true, user: { id: 'usr-beta-1', name: 'Beta Lead' } },
        ],
      } as any);

      const req = new Request('http://localhost/api/teams/team-beta');
      const res = await getTeamById(req, { params: Promise.resolve({ id: 'team-beta' }) });
      expect(res.status).toBe(403);
    });

    it('returns 200 OK when Team Leader fetches details of team-alpha', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockTeamLeader);

      vi.mocked(db.team.findUnique).mockResolvedValueOnce({
        id: 'team-alpha',
        companyId: 'comp-1',
        members: [
          { userId: 'tl-1', isLeader: true, user: { id: 'tl-1', name: 'Leader Alpha' } },
        ],
      } as any);

      const req = new Request('http://localhost/api/teams/team-alpha');
      const res = await getTeamById(req, { params: Promise.resolve({ id: 'team-alpha' }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.id).toBe('team-alpha');
    });

    it('returns 200 OK for MANAGER when fetching any company team', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockManager);

      vi.mocked(db.team.findUnique).mockResolvedValueOnce({
        id: 'team-beta',
        companyId: 'comp-1',
        members: [],
      } as any);

      const req = new Request('http://localhost/api/teams/team-beta');
      const res = await getTeamById(req, { params: Promise.resolve({ id: 'team-beta' }) });
      expect(res.status).toBe(200);
    });
  });

  describe('3. GET /api/teams/[id]/members access control', () => {
    it('returns 403 Forbidden when Team Leader attempts to fetch members of team-beta', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockTeamLeader);

      vi.mocked(db.team.findUnique).mockResolvedValueOnce({
        id: 'team-beta',
        companyId: 'comp-1',
      } as any);

      vi.mocked(db.teamMember.findMany).mockResolvedValueOnce([
        { userId: 'usr-beta-1', teamId: 'team-beta' },
      ] as any);

      const req = new Request('http://localhost/api/teams/team-beta/members');
      const res = await getTeamMembers(req, { params: Promise.resolve({ id: 'team-beta' }) });
      expect(res.status).toBe(403);
    });

    it('returns 200 OK when Team Leader fetches members of team-alpha', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockTeamLeader);

      vi.mocked(db.team.findUnique).mockResolvedValueOnce({
        id: 'team-alpha',
        companyId: 'comp-1',
      } as any);

      vi.mocked(db.teamMember.findMany).mockResolvedValueOnce([
        { userId: 'tl-1', teamId: 'team-alpha', user: { id: 'tl-1', name: 'Leader Alpha' } },
      ] as any);

      const req = new Request('http://localhost/api/teams/team-alpha/members');
      const res = await getTeamMembers(req, { params: Promise.resolve({ id: 'team-alpha' }) });
      expect(res.status).toBe(200);
    });
  });

  describe('4. GET /api/tasks scoping even with query params', () => {
    it('enforces accessible team scope when teamId filter is passed by non-manager', async () => {
      vi.mocked(getSessionUser).mockResolvedValue(mockTeamLeader);

      // Accessible teams for mockTeamLeader is only team-alpha
      vi.mocked(db.team.findMany).mockResolvedValueOnce([
        { id: 'team-alpha', members: [{ userId: 'tl-1', isLeader: true }] },
      ] as any);

      vi.mocked(db.task.findMany).mockResolvedValueOnce([]);

      const req = new Request('http://localhost/api/tasks?teamId=team-beta');
      const res = await getTasks(req);
      expect(res.status).toBe(200);

      // Verify db.task.findMany was queried with an access boundary preventing team-beta task leakage
      expect(db.task.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: 'comp-1',
            teamId: 'team-beta',
            AND: expect.arrayContaining([
              expect.objectContaining({
                OR: [
                  { teamId: { in: ['team-alpha'] } },
                  { assignedToId: 'tl-1' },
                  { collaborators: { some: { userId: 'tl-1' } } },
                ],
              }),
            ]),
          }),
        })
      );
    });
  });
});
