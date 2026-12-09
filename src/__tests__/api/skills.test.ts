import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET as getSkills, POST as createSkill } from '@/app/api/skills/route';
import { GET as getSkill, PATCH as updateSkill, DELETE as deleteSkill } from '@/app/api/skills/[id]/route';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    company: {
      findUnique: vi.fn(),
    },
    skill: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth-helpers', () => ({
  getSessionUser: vi.fn(),
  applyTenantFilter: vi.fn(() => ({ companyId: 'comp-1' })),
  hasAccessToTenant: vi.fn(() => true),
}));

describe('/api/skills routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (db.company.findUnique as any).mockResolvedValue({ id: 'comp-1', skillsEnabled: true });
  });

  describe('GET /api/skills', () => {
    it('returns 401 when not authenticated', async () => {
      (getSessionUser as any).mockResolvedValue(null);
      const res = await getSkills(new Request('http://localhost/api/skills'));
      expect(res.status).toBe(401);
    });

    it('returns empty array when skillsEnabled is false for company', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (db.company.findUnique as any).mockResolvedValue({ id: 'comp-1', skillsEnabled: false });

      const res = await getSkills(new Request('http://localhost/api/skills'));
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data).toEqual([]);
      expect(db.skill.findMany).not.toHaveBeenCalled();
    });

    it('returns skills list for company', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });

      const mockSkills = [
        { id: 'skill-1', name: 'First Aid', description: 'Certified responder', _count: { users: 2, tasks: 1 } },
        { id: 'skill-2', name: 'Forklift', description: 'Counterbalance license', _count: { users: 4, tasks: 3 } },
      ];
      (db.skill.findMany as any).mockResolvedValue(mockSkills);

      const res = await getSkills(new Request('http://localhost/api/skills'));
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data).toHaveLength(2);
      expect(data[0].name).toBe('First Aid');
    });
  });

  describe('POST /api/skills', () => {
    it('returns 403 for staff and manager users (admin only)', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'MANAGER',
        companyId: 'comp-1',
      });

      const res = await createSkill(new Request('http://localhost/api/skills', {
        method: 'POST',
        body: JSON.stringify({ name: 'Welding' }),
      }));
      expect(res.status).toBe(403);
    });

    it('returns 403 when skillsEnabled is false', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (db.company.findUnique as any).mockResolvedValue({ id: 'comp-1', skillsEnabled: false });

      const res = await createSkill(new Request('http://localhost/api/skills', {
        method: 'POST',
        body: JSON.stringify({ name: 'Night Dispatch' }),
      }));
      expect(res.status).toBe(403);
      const data = await res.json();
      expect(data.error).toMatch(/disabled/i);
    });

    it('creates a new skill for admins', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (db.company.findUnique as any).mockResolvedValue({ id: 'comp-1', skillsEnabled: true });
      (db.skill.findUnique as any).mockResolvedValue(null);
      (db.skill.create as any).mockResolvedValue({
        id: 'skill-3',
        name: 'Night Dispatch',
        description: 'Level 2 Certified',
        companyId: 'comp-1',
        _count: { users: 0, tasks: 0 },
      });

      const res = await createSkill(new Request('http://localhost/api/skills', {
        method: 'POST',
        body: JSON.stringify({ name: 'Night Dispatch', description: 'Level 2 Certified' }),
      }));
      const data = await res.json();

      expect(res.status).toBe(201);
      expect(data.id).toBe('skill-3');
      expect(data.name).toBe('Night Dispatch');
    });

    it('returns 409 when duplicate name in company', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (db.company.findUnique as any).mockResolvedValue({ id: 'comp-1', skillsEnabled: true });
      (db.skill.findUnique as any).mockResolvedValue({ id: 'skill-1', name: 'Forklift' });

      const res = await createSkill(new Request('http://localhost/api/skills', {
        method: 'POST',
        body: JSON.stringify({ name: 'Forklift' }),
      }));
      expect(res.status).toBe(409);
    });
  });

  describe('PATCH & DELETE /api/skills/[id]', () => {
    it('PATCH renames a skill', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (hasAccessToTenant as any).mockReturnValue(true);
      (db.skill.findUnique as any)
        .mockResolvedValueOnce({ id: 'skill-1', name: 'Forklift', companyId: 'comp-1' })
        .mockResolvedValueOnce(null); // uniqueness check
      (db.skill.update as any).mockResolvedValue({
        id: 'skill-1',
        name: 'Forklift Certified',
        description: null,
      });

      const res = await updateSkill(
        new Request('http://localhost/api/skills/skill-1', {
          method: 'PATCH',
          body: JSON.stringify({ name: 'Forklift Certified' }),
        }),
        { params: Promise.resolve({ id: 'skill-1' }) }
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.name).toBe('Forklift Certified');
    });

    it('DELETE removes a skill', async () => {
      (getSessionUser as any).mockResolvedValue({
        id: 'u-1',
        role: 'COMPANY_ADMIN',
        companyId: 'comp-1',
      });
      (hasAccessToTenant as any).mockReturnValue(true);
      (db.skill.findUnique as any).mockResolvedValue({
        id: 'skill-1',
        name: 'Forklift',
        companyId: 'comp-1',
        _count: { users: 2, tasks: 1 },
      });
      (db.skill.delete as any).mockResolvedValue({ id: 'skill-1' });

      const res = await deleteSkill(
        new Request('http://localhost/api/skills/skill-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'skill-1' }) }
      );
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.deletedCounts).toEqual({ users: 2, tasks: 1 });
    });
  });
});
