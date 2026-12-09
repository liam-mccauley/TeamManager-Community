import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Find all users belonging to or having membership in this company
  let where: any = {};
  if (actor.role === 'SUPER_ADMIN' && !actor.companyId) {
    where = {};
  } else {
    where = {
      OR: [
        { companyId: actor.companyId },
        { memberships: { some: { companyId: actor.companyId } } },
      ],
    };
  }

  // Non-SuperAdmins should never see Super Admins in company user lists
  if (actor.role !== 'SUPER_ADMIN') {
    const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const andFilter: any[] = [{ role: { not: 'SUPER_ADMIN' } }];
    if (adminEmail) {
      andFilter.push({ email: { not: adminEmail } });
    }
    where.AND = andFilter;
  }

  const targetCompanyId = actor.companyId;
  const targetCompany = targetCompanyId && db.company?.findUnique
    ? await db.company.findUnique({ where: { id: targetCompanyId }, select: { id: true, skillsEnabled: true } })
    : null;
  const isSkillsEnabled = targetCompany ? targetCompany.skillsEnabled !== false : true;

  const users = await db.user.findMany({
    where,
    include: {
      reportsTo: {
        select: { id: true, name: true, email: true },
      },
      company: {
        select: { id: true, name: true, skillsEnabled: true },
      },
      memberships: {
        where: targetCompanyId ? { companyId: targetCompanyId } : undefined,
      },
      skills: {
        where: targetCompanyId ? { skill: { companyId: targetCompanyId } } : undefined,
        include: {
          skill: true,
        },
      },
    },
  });

  const isManagement =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER';

  // Map user role and settings to the active company membership if present
  const mappedUsers = users.map((u) => {
    const membership = u.memberships?.[0];
    const canSeeLeaveReason =
      isManagement ||
      u.id === actor.id ||
      u.reportsToId === actor.id;

    const rawLeaveReason = membership?.leaveReason !== undefined ? membership.leaveReason : u.leaveReason;

    const effectiveRole = membership ? membership.role : u.role;
    const isMgrOrAdmin = effectiveRole === 'COMPANY_ADMIN' || effectiveRole === 'MANAGER' || u.role === 'SUPER_ADMIN';
    const canMarkConfidential = isMgrOrAdmin || Boolean(membership?.canMarkConfidential ?? u.canMarkConfidential);
    const canReallocateTasks = isMgrOrAdmin || Boolean(membership?.canReallocateTasks ?? u.canReallocateTasks);

    return {
      ...u,
      role: effectiveRole,
      isAuthorised: membership ? membership.isAuthorised : u.isAuthorised,
      canMarkConfidential,
      canReallocateTasks,
      shiftStart: membership ? membership.shiftStart : u.shiftStart,
      shiftEnd: membership ? membership.shiftEnd : u.shiftEnd,
      workingDays: membership ? membership.workingDays : u.workingDays,
      lunchMinutes: membership ? membership.lunchMinutes : u.lunchMinutes,
      hoursPerWeek: membership ? membership.hoursPerWeek : u.hoursPerWeek,
      leaveStart: membership?.leaveStart !== undefined ? membership.leaveStart : u.leaveStart,
      leaveEnd: membership?.leaveEnd !== undefined ? membership.leaveEnd : u.leaveEnd,
      leaveReason: canSeeLeaveReason ? rawLeaveReason : null,
      skills: isSkillsEnabled ? (u.skills?.map((us: any) => us.skill) || []) : [],
    };
  });

  return NextResponse.json(mappedUsers);
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Super Admin and Company Admin can whitelist/create users
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const {
      email,
      name,
      role = 'STAFF',
      reportsToId,
      shiftStart = '09:00',
      shiftEnd = '17:00',
      workingDays,
      hoursPerWeek = 40,
      isAuthorised = true,
      canMarkConfidential = false,
      canReallocateTasks = false,
      companyId,
      siteId,
    } = body;

    const isMgrOrAdmin = role === 'MANAGER' || role === 'COMPANY_ADMIN' || role === 'SUPER_ADMIN';
    const memberCanMarkConfidential = isMgrOrAdmin || Boolean(canMarkConfidential);
    const memberCanReallocateTasks = isMgrOrAdmin || Boolean(canReallocateTasks);

    if (!email || !name || !role) {
      return new NextResponse('Missing required fields', { status: 400 });
    }

    // Role privilege escalation guards
    if (role === 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'Super Admins cannot be created inside tenant companies. Manage Super Admins via the Super Admin Console.' },
        { status: 400 }
      );
    }

    if (role === 'COMPANY_ADMIN' && actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
      return NextResponse.json(
        { error: 'Forbidden: Only Company Admins or Super Admins can assign Company Admin' },
        { status: 403 }
      );
    }


    // Target company
    const targetCompanyId = (actor.role === 'SUPER_ADMIN' && companyId) ? companyId : actor.companyId;

    // Validate siteId if provided
    if (siteId) {
      const site = await db.site.findUnique({ where: { id: siteId } });
      if (!site || site.companyId !== targetCompanyId) {
        return new NextResponse('Invalid site for this company', { status: 400 });
      }
    }

    // Validate reportsToId if provided
    if (reportsToId) {
      const reportsToUser = await db.user.findUnique({
        where: { id: reportsToId },
        include: { memberships: { where: { companyId: targetCompanyId } } },
      });
      if (!reportsToUser || (reportsToUser.companyId !== targetCompanyId && reportsToUser.memberships.length === 0)) {
        return new NextResponse('Invalid reportsTo manager for this company', { status: 400 });
      }
    }

    const targetSiteId = siteId || actor.siteId;
    const cleanEmail = email.toLowerCase().trim();

    const existingInCompany = await db.user.findFirst({
      where: {
        email: cleanEmail,
        companyId: targetCompanyId,
      },
    });

    if (existingInCompany) {
      return NextResponse.json(
        { error: 'This user is already a member of this company' },
        { status: 409 }
      );
    }

    // Brand new user entity scoped to this company
    const newUser = await db.user.create({
      data: {
        email: cleanEmail,
        name: name.trim(),
        role,
        companyId: targetCompanyId,
        siteId: targetSiteId,
        reportsToId: reportsToId || null,
        shiftStart,
        shiftEnd,
        lunchMinutes: 60,
        workingDays: workingDays ? JSON.stringify(workingDays) : JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
        hoursPerWeek: Number(hoursPerWeek) || 40,
        isAuthorised,
        canMarkConfidential: memberCanMarkConfidential,
        canReallocateTasks: memberCanReallocateTasks,
        memberships: {
          create: {
            companyId: targetCompanyId,
            role,
            shiftStart,
            shiftEnd,
            lunchMinutes: 60,
            workingDays: workingDays ? JSON.stringify(workingDays) : JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
            hoursPerWeek: Number(hoursPerWeek) || 40,
            isAuthorised,
            canMarkConfidential: memberCanMarkConfidential,
            canReallocateTasks: memberCanReallocateTasks,
          },
        },
      },
    });

    return NextResponse.json(newUser, { status: 201 });
  } catch (error: any) {
    console.error('Error creating user:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
