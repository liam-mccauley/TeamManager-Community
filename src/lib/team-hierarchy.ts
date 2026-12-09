import { db } from './db';
import { SessionUser } from './auth-helpers';

/**
 * Returns all team IDs that the actor is authorised to access:
 * - SUPER_ADMIN, COMPANY_ADMIN, and MANAGER have access to ALL teams in the company.
 * - USER (including TEAM LEADER) has access only to teams where they are a direct member/leader.
 */
export async function getHierarchicalTeamIds(actor: SessionUser): Promise<string[]> {
  const companyTeams = (await db.team.findMany({
    where: { companyId: actor.companyId },
    select: {
      id: true,
      members: {
        select: { userId: true, isLeader: true },
      },
    },
  })) || [];

  // Super Admins, Company Admins, and Managers receive all company teams
  if (actor.role === 'SUPER_ADMIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'MANAGER') {
    return companyTeams.map((t) => t.id);
  }

  // Standard USER / TEAM LEADER: only teams where they are a direct member or leader
  return companyTeams
    .filter((team) => Array.isArray(team.members) && team.members.some((m) => m.userId === actor.id))
    .map((team) => team.id);
}
