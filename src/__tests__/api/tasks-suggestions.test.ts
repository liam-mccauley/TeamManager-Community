import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '@/app/api/tasks/suggestions/route';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    team: {
      findUnique: vi.fn(),
    },
    skill: {
      findMany: vi.fn(),
    },
    task: {
      findMany: vi.fn(),
    },
    user: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth-helpers', () => ({
  getSessionUser: vi.fn(),
  hasAccessToTenant: vi.fn(() => true),
}));

describe('/api/tasks/suggestions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ranks 100% skill match and available capacity into recommended', async () => {
    (getSessionUser as any).mockResolvedValue({
      id: 'actor-1',
      role: 'COMPANY_ADMIN',
      companyId: 'comp-1',
    });

    (db.team.findUnique as any).mockResolvedValue({
      id: 'team-1',
      name: 'Dispatch Alpha',
      companyId: 'comp-1',
      manager: null,
      members: [
        {
          user: {
            id: 'user-busy',
            name: 'Alice Busy',
            email: 'alice@example.com',
            role: 'STAFF',
            hoursPerWeek: 40,
            skills: [{ skill: { id: 'skill-forklift', name: 'Forklift' } }],
          },
        },
        {
          user: {
            id: 'user-free',
            name: 'Bob Free',
            email: 'bob@example.com',
            role: 'STAFF',
            hoursPerWeek: 40,
            skills: [{ skill: { id: 'skill-forklift', name: 'Forklift' } }],
          },
        },
        {
          user: {
            id: 'user-unqualified',
            name: 'Charlie Trainee',
            email: 'charlie@example.com',
            role: 'STAFF',
            hoursPerWeek: 40,
            skills: [],
          },
        },
      ],
    });

    (db.skill.findMany as any).mockResolvedValue([
      { id: 'skill-forklift', name: 'Forklift' },
    ]);

    // Open tasks in this week: Alice has 30 hours, Bob has 5 hours
    (db.task.findMany as any).mockResolvedValue([
      { assignedToId: 'user-busy', estimatedHours: 30 },
      { assignedToId: 'user-free', estimatedHours: 5 },
    ]);

    (db.user.findMany as any).mockResolvedValue([]);

    const req = new Request('http://localhost/api/tasks/suggestions?teamId=team-1&skillIds=skill-forklift&dueDate=2026-10-15');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.recommended).toHaveLength(2);
    // Bob has 35 remaining hours, Alice has 10 remaining hours -> Bob should be first!
    expect(data.recommended[0].id).toBe('user-free');
    expect(data.recommended[0].remainingHours).toBe(35);
    expect(data.recommended[1].id).toBe('user-busy');
    expect(data.recommended[1].remainingHours).toBe(10);

    // Charlie is missing Forklift -> in other
    expect(data.other).toHaveLength(1);
    expect(data.other[0].id).toBe('user-unqualified');
    expect(data.other[0].missingSkills).toContain('Forklift');
  });

  it('detects qualified candidates on other teams', async () => {
    (getSessionUser as any).mockResolvedValue({
      id: 'actor-1',
      role: 'COMPANY_ADMIN',
      companyId: 'comp-1',
    });

    (db.team.findUnique as any).mockResolvedValue({
      id: 'team-1',
      name: 'Dispatch Alpha',
      companyId: 'comp-1',
      members: [],
      manager: null,
    });

    (db.skill.findMany as any).mockResolvedValue([
      { id: 'skill-forklift', name: 'Forklift' },
    ]);
    (db.task.findMany as any).mockResolvedValue([]);

    // Other company members with Forklift in Logistics team
    (db.user.findMany as any).mockResolvedValue([
      {
        id: 'external-1',
        name: 'Dave Logistics',
        teams: [{ team: { id: 'team-logistics', name: 'Logistics Beta' } }],
      },
    ]);

    const req = new Request('http://localhost/api/tasks/suggestions?teamId=team-1&skillIds=skill-forklift');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.otherTeamsWithQualifiedMembers).toHaveLength(1);
    expect(data.otherTeamsWithQualifiedMembers[0]).toEqual({
      teamId: 'team-logistics',
      teamName: 'Logistics Beta',
      qualifiedCount: 1,
    });
  });
});
