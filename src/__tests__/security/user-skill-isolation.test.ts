import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET as getUsers, POST as createUser } from '@/app/api/users/route';
import { GET as getUserById, PATCH as updateUser, DELETE as deleteUser } from '@/app/api/users/[id]/route';
import { GET as getMe } from '@/app/api/users/me/route';
import { POST as createCompany } from '@/app/api/super-admin/companies/route';
import { POST as createCompanyUser } from '@/app/api/super-admin/companies/[id]/users/route';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

vi.mock('@/lib/db', () => ({
  db: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    company: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    companyMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
      count: vi.fn(),
    },
    site: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    skill: {
      findMany: vi.fn(),
    },
    userSkill: {
      findMany: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    team: {
      updateMany: vi.fn(),
    },
    teamMember: {
      deleteMany: vi.fn(),
    },
    task: {
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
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

describe('Phase 3 Security: User Management & Skills Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const actorCompanyB = {
    id: 'admin-b-uuid',
    email: 'admin@companyb.com',
    name: 'Admin B',
    role: 'COMPANY_ADMIN',
    companyId: 'company-b',
    siteId: 'site-b',
  };

  describe('1. Reproduction: Creating a user who already exists in Company A', () => {
    it('creates a brand new separate User entity for Company B instead of leaking Company A data', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      // Check if user already exists in Company B: none exists in Company B
      (db.user.findFirst as any).mockResolvedValueOnce(null);

      // Site validation
      (db.site.findUnique as any).mockResolvedValueOnce({
        id: 'site-b',
        companyId: 'company-b',
      });

      // User creation
      const createdUserInCompB = {
        id: 'new-user-b-uuid',
        email: 'alice@example.com',
        name: 'Alice in Company B',
        role: 'STAFF',
        companyId: 'company-b',
        siteId: 'site-b',
        reportsToId: null,
        skills: [],
      };
      (db.user.create as any).mockResolvedValueOnce(createdUserInCompB);

      const request = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'alice@example.com',
          name: 'Alice in Company B',
          role: 'STAFF',
          siteId: 'site-b',
        }),
      });

      const response = await createUser(request);
      expect(response.status).toBe(201);

      // Must create a new User row scoped to target company
      expect(db.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'alice@example.com',
            name: 'Alice in Company B',
            companyId: 'company-b',
            siteId: 'site-b',
          }),
        })
      );
    });

    it('rejects duplicate user creation if the email already exists in Company B', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      // User already exists in Company B
      (db.user.findFirst as any).mockResolvedValueOnce({
        id: 'existing-b-uuid',
        email: 'alice@example.com',
        companyId: 'company-b',
      });

      const request = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'alice@example.com',
          name: 'Alice in Company B',
          role: 'STAFF',
        }),
      });

      const response = await createUser(request);
      expect(response.status).toBe(409);
    });
  });

  describe('2. User Skills Scoping in GET /api/users', () => {
    it('scopes skills to the actor active company and checks active company skillsEnabled', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      (db.company.findUnique as any).mockResolvedValueOnce({
        id: 'company-b',
        skillsEnabled: true,
      });

      // Return a user record
      (db.user.findMany as any).mockResolvedValueOnce([
        {
          id: 'user-b-uuid',
          email: 'alice@example.com',
          name: 'Alice B',
          role: 'STAFF',
          companyId: 'company-b',
          siteId: 'site-b',
          reportsTo: null,
          skills: [
            {
              skill: {
                id: 'skill-b-1',
                name: 'Company B Skill',
                companyId: 'company-b',
              },
            },
          ],
        },
      ]);

      const response = await getUsers(new Request('http://localhost/api/users'));
      expect(response.status).toBe(200);

      // Verify db.user.findMany filtered skills by companyId
      expect(db.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          include: expect.objectContaining({
            skills: expect.objectContaining({
              where: {
                skill: {
                  companyId: 'company-b',
                },
              },
            }),
          }),
        })
      );
    });
  });

  describe('3. Cross-Tenant Protection in PATCH /api/users/[id] & Skills Update', () => {
    it('only deletes UserSkill rows belonging to the actor company and validates new skills', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      // Target user in company B
      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        email: 'alice@example.com',
        companyId: 'company-b',
        role: 'STAFF',
        memberships: [],
      });

      // Valid skill in Company B
      (db.skill.findMany as any).mockResolvedValueOnce([
        { id: 'skill-b-1', companyId: 'company-b' },
      ]);

      (db.user.update as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        companyId: 'company-b',
      });

      (db.userSkill.findMany as any).mockResolvedValueOnce([
        { skill: { id: 'skill-b-1', name: 'Skill B' } },
      ]);

      const request = new Request('http://localhost/api/users/user-b-uuid', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillIds: ['skill-b-1'],
        }),
      });

      const response = await updateUser(request, { params: Promise.resolve({ id: 'user-b-uuid' }) });
      expect(response.status).toBe(200);

      // Must scope skill deletion strictly to actor's company
      expect(db.userSkill.deleteMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-b-uuid',
          skill: {
            companyId: 'company-b',
          },
        },
      });
    });

    it('denies PATCH if target user belongs to a different company', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      // Target user belongs to Company A
      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-a-uuid',
        companyId: 'company-a',
        role: 'STAFF',
        memberships: [],
      });

      const request = new Request('http://localhost/api/users/user-a-uuid', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Hacked Name' }),
      });

      const response = await updateUser(request, { params: Promise.resolve({ id: 'user-a-uuid' }) });
      expect(response.status).toBe(403);
    });
  });

  describe('4. Cross-Tenant Protection in DELETE /api/users/[id]', () => {
    it('scopes cleanup strictly to actor company and never touches other tenants', async () => {
      (getSessionUser as any).mockResolvedValue(actorCompanyB);

      (db.user.findUnique as any).mockResolvedValueOnce({
        id: 'user-b-uuid',
        email: 'alice@example.com',
        companyId: 'company-b',
        role: 'STAFF',
        memberships: [],
      });

      const request = new Request('http://localhost/api/users/user-b-uuid', {
        method: 'DELETE',
      });

      const response = await deleteUser(request, { params: Promise.resolve({ id: 'user-b-uuid' }) });
      expect(response.status).toBe(200);

      // Team cleanup must be scoped to actor.companyId
      expect(db.teamMember.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'user-b-uuid',
            team: {
              companyId: 'company-b',
            },
          }),
        })
      );
    });
  });

  describe('5. Super Admin Company & User Creation with Existing Email', () => {
    it('creates a new User record for the new company when admin email exists in an existing company', async () => {
      const superAdminActor = {
        id: 'super-admin-uuid',
        email: 'super@platform.com',
        role: 'SUPER_ADMIN',
        companyId: '',
      };
      (getSessionUser as any).mockResolvedValue(superAdminActor);

      (db.company.findUnique as any).mockResolvedValue(null); // name available
      (db.company.create as any).mockResolvedValue({
        id: 'new-comp-uuid',
        name: 'New Company',
      });
      (db.site.create as any).mockResolvedValue({
        id: 'new-site-uuid',
        companyId: 'new-comp-uuid',
      });

      // Existing user in Company A with the same adminEmail, but not in new-comp-uuid
      (db.user.findFirst as any).mockImplementation(async ({ where }: any) => {
        if (where?.companyId === 'new-comp-uuid') return null;
        return {
          id: 'existing-in-comp-a',
          email: 'alice@example.com',
          companyId: 'comp-a',
          role: 'STAFF',
        };
      });

      // Create new user in new company
      (db.user.create as any).mockResolvedValue({
        id: 'admin-in-new-comp',
        email: 'alice@example.com',
        companyId: 'new-comp-uuid',
        role: 'COMPANY_ADMIN',
      });

      const request = new Request('http://localhost/api/super-admin/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'New Company',
          adminEmail: 'alice@example.com',
          adminName: 'Alice',
        }),
      });

      const response = await createCompany(request);
      expect(response.status).toBe(201);

      // Must create a brand new User in new company, NOT overwrite existing-in-comp-a's companyId
      expect(db.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'alice@example.com',
            companyId: 'new-comp-uuid',
            role: 'COMPANY_ADMIN',
          }),
        })
      );
      expect(db.user.update).not.toHaveBeenCalled();
    });
  });
});
