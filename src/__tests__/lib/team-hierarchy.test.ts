import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';
import { db } from '@/lib/db';
import { SessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findMany: vi.fn(),
    },
  },
}));

describe('getHierarchicalTeamIds', () => {
  const companyTeams = [
    {
      id: 'team-exec',
      members: [{ userId: 'user-manager', isLeader: true }, { userId: 'user-alice', isLeader: false }],
    },
    {
      id: 'team-ops',
      members: [{ userId: 'user-alice', isLeader: true }, { userId: 'user-staff', isLeader: false }],
    },
    {
      id: 'team-isolated',
      members: [{ userId: 'user-other', isLeader: true }],
    },
  ];

  const baseActor: SessionUser = {
    id: 'user-manager',
    email: 'manager@example.com',
    name: 'Top Manager',
    role: 'MANAGER',
    companyId: 'comp-1',
    siteId: 'site-1',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('grants SUPER_ADMIN access to all teams in the active company', async () => {
    const superAdminActor: SessionUser = { ...baseActor, role: 'SUPER_ADMIN' };
    (db.team.findMany as any).mockResolvedValueOnce(companyTeams);

    const result = await getHierarchicalTeamIds(superAdminActor);
    expect(result.sort()).toEqual(['team-exec', 'team-isolated', 'team-ops']);
  });

  it('grants COMPANY_ADMIN and MANAGER access to all teams in the company', async () => {
    const companyAdminActor: SessionUser = { ...baseActor, role: 'COMPANY_ADMIN' };
    (db.team.findMany as any).mockResolvedValueOnce(companyTeams);
    expect((await getHierarchicalTeamIds(companyAdminActor)).sort()).toEqual(['team-exec', 'team-isolated', 'team-ops']);

    (db.team.findMany as any).mockResolvedValueOnce(companyTeams);
    expect((await getHierarchicalTeamIds(baseActor)).sort()).toEqual(['team-exec', 'team-isolated', 'team-ops']);
  });

  it('scopes standard USER actors to only the teams they belong to', async () => {
    const userActor: SessionUser = { ...baseActor, id: 'user-staff', role: 'USER' };
    (db.team.findMany as any).mockResolvedValueOnce(companyTeams);

    const result = await getHierarchicalTeamIds(userActor);
    expect(result).toEqual(['team-ops']);
    expect(result).not.toContain('team-isolated');
  });

  it('scopes Team Leaders (USER with isLeader=true) to only their direct teams', async () => {
    const leaderActor: SessionUser = {
      ...baseActor,
      id: 'user-alice',
      role: 'USER',
      isTeamLeader: true,
      ledTeamIds: ['team-ops'],
    };
    (db.team.findMany as any).mockResolvedValueOnce(companyTeams);

    const result = await getHierarchicalTeamIds(leaderActor);
    expect(result.sort()).toEqual(['team-exec', 'team-ops']);
    expect(result).not.toContain('team-isolated');
  });
});
