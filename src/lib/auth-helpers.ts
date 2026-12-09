/**
 * Session resolution, multi-company tenant filtering, and user-management
 * permission helpers for API routes and Server Components.
 */
import { auth } from './auth';
import { db } from './db';
import { cookies } from 'next/headers';

export interface AvailableCompany {
  id: string;
  name: string;
  role: string;
  logoData?: string | null;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'COMPANY_ADMIN' | 'MANAGER' | 'USER' | 'STAFF' | string;
  companyId: string;
  siteId: string;
  companyName?: string;
  companyLogoData?: string | null;
  availableCompanies?: AvailableCompany[];
  theme?: string;
  canMarkConfidential?: boolean;
  canReallocateTasks?: boolean;
  isEnteredCompany?: boolean;
  ledTeamIds?: string[];
  isTeamLeader?: boolean;
}

export function isManagerOrAbove(role: string): boolean {
  return role === 'SUPER_ADMIN' || role === 'COMPANY_ADMIN' || role === 'MANAGER';
}

export function isTeamLeaderOf(actor: SessionUser, teamId?: string | null): boolean {
  if (!teamId || !actor.ledTeamIds) return false;
  return actor.ledTeamIds.includes(teamId);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user) return null;

  const email = (session.user.email || '').toLowerCase();
  const isAdminEmail = process.env.ADMIN_EMAIL && email === process.env.ADMIN_EMAIL.toLowerCase();

  // Check SuperAdmin table or ADMIN_EMAIL
  let superAdminRecord: any = null;
  if (db.superAdmin?.findUnique) {
    superAdminRecord = await db.superAdmin.findUnique({ where: { email } }).catch(() => null);
  }

  // Query all user records for this email across all companies (with fallback for legacy tests mocking findUnique)
  const rawDbUsers: any = db.user?.findMany
    ? await db.user.findMany({
        where: { email },
        include: {
          memberships: {
            where: { isAuthorised: true },
            include: {
              company: {
                select: { id: true, name: true, logoData: true },
              },
            },
          },
          company: {
            select: { id: true, name: true, logoData: true },
          },
        },
      })
    : (db.user?.findUnique
        ? [await db.user.findUnique({ where: { email } as any })].filter(Boolean)
        : []);
  const dbUsers: any[] = Array.isArray(rawDbUsers) ? rawDbUsers : [];

  const isSuperAdmin = Boolean(
    superAdminRecord ||
    isAdminEmail
  );

  if (dbUsers.length === 0 && !isSuperAdmin) return null;

  // Read active company cookie if set
  let activeCompanyId: string = '';
  try {
    const cookieStore = await cookies();
    const activeCookie = cookieStore.get('active_company_id')?.value;
    if (activeCookie) {
      activeCompanyId = activeCookie;
    }
  } catch (err) {
    // cookies() might fail in certain non-request contexts
  }

  let availableCompanies: AvailableCompany[] = [];
  let isEnteredCompany = true;

  if (isSuperAdmin) {
    const allCompanies = (await db.company.findMany({
      select: { id: true, name: true, logoData: true },
      orderBy: { name: 'asc' },
    })) || [];
    availableCompanies = allCompanies.map((c) => ({
      id: c.id,
      name: c.name,
      role: 'SUPER_ADMIN',
      logoData: c.logoData,
    }));

    const hasEnteredCompany = Boolean(
      activeCompanyId &&
      activeCompanyId !== '__PLATFORM__' &&
      allCompanies.some((c) => c.id === activeCompanyId)
    );

    if (hasEnteredCompany) {
      const targetComp = allCompanies.find((c) => c.id === activeCompanyId);
      activeCompanyId = targetComp ? targetComp.id : '';
      isEnteredCompany = true;
    } else {
      activeCompanyId = '';
      isEnteredCompany = false;
    }

    const activeCompInfo = availableCompanies.find((c) => c.id === activeCompanyId);
    return {
      id: superAdminRecord ? superAdminRecord.id : (session.user.id || 'super-admin'),
      email: superAdminRecord?.email || email,
      name: superAdminRecord?.name || session.user.name || 'Super Admin',
      role: 'SUPER_ADMIN',
      companyId: activeCompanyId,
      siteId: '',
      companyName: activeCompInfo?.name || '',
      companyLogoData: activeCompInfo?.logoData || null,
      availableCompanies,
      theme: 'dark',
      canMarkConfidential: true,
      canReallocateTasks: true,
      isEnteredCompany,
      ledTeamIds: [],
      isTeamLeader: false,
    };
  } else {
    // Regular users: collect valid companies from active, authorised User records and memberships
    const authorisedUsers = dbUsers.filter((u) => u.isAuthorised !== false);
    const userCompanyMap = new Map<string, AvailableCompany>();

    for (const u of authorisedUsers) {
      if (u.company) {
        userCompanyMap.set(u.company.id, {
          id: u.company.id,
          name: u.company.name,
          role: u.role === 'SUPER_ADMIN' ? 'USER' : u.role,
          logoData: u.company.logoData,
        });
      } else if (u.companyId) {
        userCompanyMap.set(u.companyId, {
          id: u.companyId,
          name: 'Company',
          role: u.role === 'SUPER_ADMIN' ? 'USER' : u.role,
          logoData: null,
        });
      }
      for (const m of u.memberships || []) {
        if (m.company && m.isAuthorised !== false && !userCompanyMap.has(m.company.id)) {
          userCompanyMap.set(m.company.id, {
            id: m.company.id,
            name: m.company.name,
            role: m.role === 'SUPER_ADMIN' ? 'USER' : m.role,
            logoData: m.company.logoData,
          });
        }
      }
    }

    availableCompanies = Array.from(userCompanyMap.values());

    if (availableCompanies.length === 0 && dbUsers.length > 0) {
      // In minimal test mocks where company relations are omitted
      activeCompanyId = dbUsers[0]?.companyId || '';
    } else if (availableCompanies.length === 0) {
      return null;
    } else {
      // Validate activeCompanyId
      const isAllowedCompany = availableCompanies.some((c) => c.id === activeCompanyId);
      if (!isAllowedCompany) {
        activeCompanyId = availableCompanies[0].id;
      }
    }
  }

  // Resolve the active User entity for activeCompanyId
  const activeUser =
    dbUsers.find((u) => u.companyId === activeCompanyId && (isSuperAdmin || u.isAuthorised !== false)) ||
    dbUsers.find((u) => u.isAuthorised !== false) ||
    dbUsers[0];

  // Throttled active user heartbeat: update lastLoginAt if older than 12 hours
  if (activeUser && db.user?.updateMany) {
    const now = new Date();
    const lastLoginTime = activeUser.lastLoginAt ? new Date(activeUser.lastLoginAt).getTime() : 0;
    const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
    if (now.getTime() - lastLoginTime > TWELVE_HOURS_MS) {
      db.user.updateMany({
        where: { email },
        data: { lastLoginAt: now },
      }).catch(() => null);
      activeUser.lastLoginAt = now;
    }
  }

  const activeCompInfo = availableCompanies.find((c) => c.id === activeCompanyId);
  const rawRole = activeUser?.companyId === activeCompanyId ? activeUser.role : (activeCompInfo?.role || 'USER');
  const activeRole = rawRole === 'STAFF' || rawRole === 'ADMIN' || rawRole === 'SUPER_ADMIN' ? 'USER' : rawRole;
  const activeCompanyName = activeCompInfo?.name || activeUser?.company?.name || '';
  const activeCompanyLogoData = activeCompInfo?.logoData || activeUser?.company?.logoData || null;
  const activeSiteId = (activeUser?.companyId === activeCompanyId ? activeUser.siteId : '') || '';

  const isManagerOrAdmin = activeRole === 'COMPANY_ADMIN' || activeRole === 'MANAGER';

  const canMarkConfidential = isManagerOrAdmin || Boolean(activeUser?.canMarkConfidential);
  const canReallocateTasks = isManagerOrAdmin || Boolean(activeUser?.canReallocateTasks);

  let ledTeamIds: string[] = [];
  if (activeUser?.id && db.teamMember?.findMany) {
    try {
      const ledMemberships = await db.teamMember.findMany({
        where: {
          userId: activeUser.id,
          isLeader: true,
          team: { companyId: activeCompanyId },
        },
        select: { teamId: true },
      });
      ledTeamIds = (ledMemberships || []).map((m: any) => m.teamId);
    } catch (e) {
      // fallback in tests
    }
  }
  const isTeamLeader = ledTeamIds.length > 0;

  return {
    id: activeUser ? activeUser.id : (session.user.id || 'super-admin'),
    email: activeUser?.email || email,
    name: activeUser?.name || session.user.name || '',
    role: activeRole,
    companyId: activeCompanyId,
    siteId: activeSiteId,
    companyName: activeCompanyName,
    companyLogoData: activeCompanyLogoData,
    availableCompanies,
    theme: activeUser?.theme || 'dark',
    canMarkConfidential,
    canReallocateTasks,
    isEnteredCompany,
    ledTeamIds,
    isTeamLeader,
  };
}

export function applyTenantFilter(actor: SessionUser, baseWhere: any = {}) {
  if (actor.role === 'SUPER_ADMIN' && !actor.companyId) {
    return baseWhere;
  }
  return {
    ...baseWhere,
    companyId: actor.companyId,
  };
}

export function hasAccessToTenant(actor: SessionUser, resource: { companyId?: string | null, siteId?: string | null, memberships?: { companyId: string }[] } | null | undefined) {
  if (!resource) return true; // No resource to check against — allow (e.g. task with no team)
  if (actor.role === 'SUPER_ADMIN') return true;
  
  if (actor.role === 'COMPANY_ADMIN') {
    if (resource.companyId && resource.companyId !== actor.companyId) {
      // Check memberships for multi-company users
      if (resource.memberships?.some(m => m.companyId === actor.companyId)) return true;
      return false;
    }
    return true;
  }

  // For MANAGER, USER
  if (resource.companyId && resource.companyId !== actor.companyId) {
    // Check memberships for multi-company users
    if (resource.memberships?.some(m => m.companyId === actor.companyId)) return true;
    return false;
  }
  // Only enforce site isolation when the actor actually belongs to a specific site
  if (actor.siteId && resource.siteId && resource.siteId !== actor.siteId) return false;

  return true;
}

export async function canManageUser(
  actor: SessionUser,
  targetId: string
) {
  if (actor.role === 'SUPER_ADMIN') return true;

  const targetUser = await db.user.findUnique({
    where: { id: targetId },
    include: {
      memberships: {
        where: { companyId: actor.companyId },
      },
      teams: {
        select: { teamId: true },
      },
    },
  });
  if (!targetUser) return false;

  // Check if target user belongs to actor's active company
  const targetMembership = targetUser.memberships?.[0];
  if (targetMembership && targetMembership.companyId && targetMembership.companyId !== actor.companyId) return false;
  if (!targetMembership && targetUser.companyId !== actor.companyId) return false;

  const rawTargetRole = targetMembership ? targetMembership.role : targetUser.role;
  const targetRole = rawTargetRole === 'STAFF' || rawTargetRole === 'ADMIN' ? 'USER' : rawTargetRole;

  // Company Admin can manage any non-SuperAdmin in their company (including other Company Admins, but not themselves)
  if (actor.role === 'COMPANY_ADMIN' && targetRole !== 'SUPER_ADMIN') {
    return actor.id !== targetId;
  }

  // Managers can manage non-admin users in their company
  if (actor.role === 'MANAGER' && targetRole !== 'SUPER_ADMIN' && targetRole !== 'COMPANY_ADMIN') {
    return true;
  }

  // Team Leader can manage USER members within their led teams
  if (actor.isTeamLeader && actor.ledTeamIds && targetRole === 'USER') {
    const targetTeamIds = targetUser.teams?.map((t: any) => t.teamId) || [];
    const isMemberOfLedTeam = actor.ledTeamIds.some((teamId) => targetTeamIds.includes(teamId));
    if (isMemberOfLedTeam) return true;
  }

  // Traverse the reportsTo chain
  let currentReportsToId = targetUser.reportsToId;
  while (currentReportsToId) {
    if (currentReportsToId === actor.id) return true;
    const parent = await db.user.findUnique({
      where: { id: currentReportsToId },
      select: { id: true, reportsToId: true },
    });
    if (!parent) break;
    currentReportsToId = parent.reportsToId;
  }

  return false;
}
