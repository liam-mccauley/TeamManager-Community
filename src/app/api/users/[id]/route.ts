import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, canManageUser, hasAccessToTenant } from '@/lib/auth-helpers';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const user = await db.user.findUnique({
    where: { id },
    include: {
      reportsTo: {
        select: { id: true, name: true, email: true },
      },
      company: {
        select: { id: true, name: true, skillsEnabled: true },
      },
      memberships: {
        where: actor.companyId ? { companyId: actor.companyId } : undefined,
      },
      skills: {
        where: actor.companyId ? { skill: { companyId: actor.companyId } } : undefined,
        include: {
          skill: true,
        },
      },
    },
  });

  if (!user) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, user)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isManagement =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER';

  const canSeeLeaveReason =
    isManagement ||
    actor.id === id ||
    user.reportsToId === actor.id ||
    (await canManageUser(actor, id));

  const membership = user.memberships?.[0];
  const activeCompany = actor.companyId
    ? await db.company.findUnique({ where: { id: actor.companyId }, select: { skillsEnabled: true } })
    : null;
  const isSkillsEnabled = activeCompany ? activeCompany.skillsEnabled !== false : (user.company ? user.company.skillsEnabled !== false : true);

  const effectiveRole = membership ? membership.role : user.role;
  const isMgrOrAdmin = effectiveRole === 'COMPANY_ADMIN' || effectiveRole === 'MANAGER' || user.role === 'SUPER_ADMIN';
  const canMarkConfidential = isMgrOrAdmin || Boolean(membership?.canMarkConfidential);
  const canReallocateTasks = isMgrOrAdmin || Boolean(membership?.canReallocateTasks);

  const mappedUser = {
    ...user,
    role: effectiveRole,
    isAuthorised: membership ? membership.isAuthorised : user.isAuthorised,
    canMarkConfidential,
    canReallocateTasks,
    shiftStart: membership ? membership.shiftStart : user.shiftStart,
    shiftEnd: membership ? membership.shiftEnd : user.shiftEnd,
    hoursPerWeek: membership ? membership.hoursPerWeek : user.hoursPerWeek,
    lunchMinutes: membership ? membership.lunchMinutes : user.lunchMinutes,
    leaveReason: canSeeLeaveReason ? (membership?.leaveReason ?? user.leaveReason) : null,
    skills: isSkillsEnabled ? (user.skills?.map((us: any) => us.skill) || []) : [],
  };

  return NextResponse.json(mappedUser);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  // Authorisation check: allow self-updates for non-privilege fields (e.g. shift, skills, name),
  // while lines 129-134 block self-changes to role, authorisation, or permission flags.
  const allowed = actor.id === id || (await canManageUser(actor, id));
  if (!allowed) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const {
      email,
      name,
      role,
      reportsToId,
      shiftStart,
      shiftEnd,
      lunchMinutes,
      workingDays,
      hoursPerWeek,
      isAuthorised,
      canMarkConfidential,
      canReallocateTasks,
      skillIds,
    } = body;

    const data: any = {};
    if (email !== undefined) data.email = email;
    if (name !== undefined) data.name = name;
    
    // Prevent self-privilege escalation or self-authorisation/permission changes
    if (actor.id === id && (role !== undefined || isAuthorised !== undefined || canMarkConfidential !== undefined || canReallocateTasks !== undefined)) {
      return NextResponse.json(
        { error: 'Forbidden: You cannot modify your own role, authorisation status, or permissions' },
        { status: 403 }
      );
    }

    if (canMarkConfidential !== undefined || canReallocateTasks !== undefined) {
      if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
        return NextResponse.json(
          { error: 'Forbidden: Only administrators can modify permission flags' },
          { status: 403 }
        );
      }
    }

    if (skillIds !== undefined && actor.companyId) {
      const comp = await db.company.findUnique({
        where: { id: actor.companyId },
        select: { skillsEnabled: true },
      });
      if (comp && comp.skillsEnabled === false) {
        return NextResponse.json(
          { error: 'Skills module is disabled for this organisation' },
          { status: 403 }
        );
      }
    }

    if (role !== undefined) {
      const cleanRole = role === 'STAFF' || role === 'ADMIN' ? 'USER' : role;
      if (cleanRole === 'SUPER_ADMIN') {
        return NextResponse.json(
          { error: 'Super Admins cannot be assigned inside tenant companies. Manage Super Admins via the Super Admin Console.' },
          { status: 400 }
        );
      }
      if (cleanRole === 'COMPANY_ADMIN' && actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
        return NextResponse.json(
          { error: 'Forbidden: Only Company Admins or Super Admins can assign the Company Admin role' },
          { status: 403 }
        );
      }
      if (actor.role === 'MANAGER' && cleanRole !== 'USER') {
        return NextResponse.json(
          { error: 'Forbidden: Managers can only assign the USER role' },
          { status: 403 }
        );
      }
      if (actor.role === 'USER') {
        return NextResponse.json(
          { error: 'Forbidden: Team leaders and standard users cannot modify company roles' },
          { status: 403 }
        );
      }
      data.role = cleanRole;
    }

    if (isAuthorised !== undefined) {
      if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN') {
        return NextResponse.json(
          { error: 'Forbidden: Only administrators can modify authorisation status' },
          { status: 403 }
        );
      }
      data.isAuthorised = isAuthorised;
    }

    if (reportsToId !== undefined) {
      if (reportsToId) {
        const reportsToUser = await db.user.findUnique({
          where: { id: reportsToId },
          include: { memberships: { where: { companyId: actor.companyId } } },
        });
        if (!reportsToUser || (reportsToUser.companyId !== actor.companyId && reportsToUser.memberships.length === 0)) {
          return NextResponse.json(
            { error: 'Forbidden: Target manager does not belong to this company' },
            { status: 400 }
          );
        }
      }
      data.reportsToId = reportsToId || null;
    }
    if (shiftStart !== undefined) data.shiftStart = shiftStart;
    if (shiftEnd !== undefined) data.shiftEnd = shiftEnd;
    if (lunchMinutes !== undefined) data.lunchMinutes = Number(lunchMinutes);
    if (workingDays !== undefined) {
      data.workingDays = typeof workingDays === 'string' ? workingDays : JSON.stringify(workingDays);
    }
    if (hoursPerWeek !== undefined) data.hoursPerWeek = Number(hoursPerWeek);

    // Update global user
    const updatedUser = await db.user.update({
      where: { id },
      data,
    });

    // Also update company membership record for this company if actor has companyId
    if (actor.companyId) {
      const membershipData: any = {};
      if (role !== undefined) {
        membershipData.role = role;
        if (role === 'MANAGER' || role === 'COMPANY_ADMIN') {
          membershipData.canMarkConfidential = true;
          membershipData.canReallocateTasks = true;
        }
      }
      if (shiftStart !== undefined) membershipData.shiftStart = shiftStart;
      if (shiftEnd !== undefined) membershipData.shiftEnd = shiftEnd;
      if (lunchMinutes !== undefined) membershipData.lunchMinutes = Number(lunchMinutes);
      if (workingDays !== undefined) {
        membershipData.workingDays = typeof workingDays === 'string' ? workingDays : JSON.stringify(workingDays);
      }
      if (hoursPerWeek !== undefined) membershipData.hoursPerWeek = Number(hoursPerWeek);
      if (isAuthorised !== undefined) membershipData.isAuthorised = isAuthorised;
      if (canMarkConfidential !== undefined) membershipData.canMarkConfidential = Boolean(canMarkConfidential);
      if (canReallocateTasks !== undefined) membershipData.canReallocateTasks = Boolean(canReallocateTasks);

      const isMgrOrAdminRole = (role || updatedUser.role) === 'MANAGER' || (role || updatedUser.role) === 'COMPANY_ADMIN';

      if (Object.keys(membershipData).length > 0) {
        await db.companyMember.upsert({
          where: {
            userId_companyId: {
              userId: id,
              companyId: actor.companyId,
            },
          },
          update: membershipData,
          create: {
            userId: id,
            companyId: actor.companyId,
            role: role || updatedUser.role,
            shiftStart: shiftStart || updatedUser.shiftStart,
            shiftEnd: shiftEnd || updatedUser.shiftEnd,
            lunchMinutes: lunchMinutes !== undefined ? Number(lunchMinutes) : (updatedUser.lunchMinutes ?? 60),
            workingDays: workingDays ? JSON.stringify(workingDays) : updatedUser.workingDays,
            hoursPerWeek: hoursPerWeek !== undefined ? Number(hoursPerWeek) : updatedUser.hoursPerWeek,
            isAuthorised: isAuthorised !== undefined ? isAuthorised : updatedUser.isAuthorised,
            canMarkConfidential: canMarkConfidential !== undefined ? Boolean(canMarkConfidential) : isMgrOrAdminRole,
            canReallocateTasks: canReallocateTasks !== undefined ? Boolean(canReallocateTasks) : isMgrOrAdminRole,
          },
        });
      }
    }

    if (skillIds !== undefined && Array.isArray(skillIds)) {
      await db.userSkill.deleteMany({
        where: {
          userId: id,
          skill: {
            companyId: actor.companyId,
          },
        },
      });
      if (skillIds.length > 0) {
        const validSkills = await db.skill.findMany({
          where: {
            id: { in: skillIds },
            companyId: actor.companyId,
          },
          select: { id: true },
        });
        if (validSkills.length > 0) {
          await db.userSkill.createMany({
            data: validSkills.map((s) => ({
              userId: id,
              skillId: s.id,
            })),
            skipDuplicates: true,
          });
        }
      }
      const refreshedSkills = await db.userSkill.findMany({
        where: {
          userId: id,
          skill: {
            companyId: actor.companyId,
          },
        },
        include: { skill: true },
      });
      (updatedUser as any).skills = refreshedSkills.map((us) => us.skill);
    }

    const updatedMembership = actor.companyId ? await db.companyMember.findUnique({
      where: {
        userId_companyId: {
          userId: id,
          companyId: actor.companyId,
        },
      },
    }) : null;

    const effectiveRole = updatedMembership ? updatedMembership.role : updatedUser.role;
    const isMgrOrAdmin = effectiveRole === 'COMPANY_ADMIN' || effectiveRole === 'MANAGER' || updatedUser.role === 'SUPER_ADMIN';

    return NextResponse.json({
      ...updatedUser,
      role: effectiveRole,
      isAuthorised: updatedMembership ? updatedMembership.isAuthorised : updatedUser.isAuthorised,
      canMarkConfidential: isMgrOrAdmin || Boolean(updatedMembership?.canMarkConfidential),
      canReallocateTasks: isMgrOrAdmin || Boolean(updatedMembership?.canReallocateTasks),
    });
  } catch (error: any) {
    console.error('Error updating user:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Super Admin or Company Admin can remove users
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  // Non-SuperAdmins cannot delete their own user account
  if (actor.id === id && actor.role !== 'SUPER_ADMIN') {
    return NextResponse.json(
      { error: 'You cannot delete your own user account' },
      { status: 400 }
    );
  }

  const targetUser = await db.user.findUnique({
    where: { id },
  });

  if (!targetUser) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, targetUser)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const isTargetSuperAdmin =
    targetUser.role === 'SUPER_ADMIN' ||
    Boolean(process.env.ADMIN_EMAIL && targetUser.email && targetUser.email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase());

  // Super Admin removing their own association from the active company
  if (actor.id === id && actor.role === 'SUPER_ADMIN') {
    if (!actor.companyId) {
      return NextResponse.json(
        { error: 'No active company selected to remove yourself from' },
        { status: 400 }
      );
    }

    try {
      // 1. Remove company membership for this company
      await db.companyMember.deleteMany({
        where: {
          userId: id,
          companyId: actor.companyId,
        },
      });

      // 2. Remove team memberships in this company
      await db.teamMember.deleteMany({
        where: {
          userId: id,
          team: { companyId: actor.companyId },
        },
      });

      // 3. Reassign tasks in this company
      await db.task.deleteMany({
        where: {
          assignedToId: id,
          companyId: actor.companyId,
        },
      });

      // 5. If this company is targetUser's primary companyId, reassign to another company
      if (targetUser.companyId === actor.companyId) {
        const otherCompany = await db.company.findFirst({
          where: { id: { not: actor.companyId } },
          include: { sites: true },
        });
        if (otherCompany && otherCompany.sites[0]) {
          await db.user.update({
            where: { id },
            data: {
              companyId: otherCompany.id,
              siteId: otherCompany.sites[0].id,
            },
          });
        }
      }

      return NextResponse.json({ success: true, message: 'Super Admin removed from company' });
    } catch (error: any) {
      console.error('Error removing Super Admin from company:', error);
      return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
    }
  }

  try {
    // 1. Clear reportsToId for any subordinates reporting to this user in this company
    await db.user.updateMany({
      where: {
        reportsToId: id,
        ...(actor.companyId ? { companyId: actor.companyId } : {}),
      },
      data: { reportsToId: null },
    });

    // 2. Remove team memberships in this company
    await db.teamMember.deleteMany({
      where: {
        userId: id,
        ...(actor.companyId ? { team: { companyId: actor.companyId } } : {}),
      },
    });

    // 3b. Remove user skills in this company
    await db.userSkill.deleteMany({
      where: {
        userId: id,
        ...(actor.companyId ? { skill: { companyId: actor.companyId } } : {}),
      },
    });

    // 4. Clean up tasks in actor's company assigned to this user
    if (actor.companyId) {
      await db.task.deleteMany({
        where: {
          assignedToId: id,
          companyId: actor.companyId,
        },
      });

      await db.task.updateMany({
        where: {
          createdById: id,
          companyId: actor.companyId,
        },
        data: {
          createdById: actor.id,
        },
      });
    }

    // 5. Delete company membership for this company
    if (actor.companyId) {
      await db.companyMember.deleteMany({
        where: {
          userId: id,
          companyId: actor.companyId,
        },
      });
    }

    // 6. Check if user has other company memberships
    const remainingMemberships = await db.companyMember.count({
      where: { userId: id },
    });

    if (!isTargetSuperAdmin && remainingMemberships === 0) {
      // Delete any remaining user data and the global user record
      await db.notification.deleteMany({ where: { userId: id } });
      await db.auditLog.deleteMany({ where: { userId: id } });
      await db.taskComment.deleteMany({ where: { userId: id } });
      await db.taskAttachment.deleteMany({ where: { userId: id } });
      await db.task.deleteMany({ where: { assignedToId: id } });
      await db.task.updateMany({ where: { createdById: id }, data: { createdById: actor.id } });
      await db.user.delete({ where: { id } });
    }

    return NextResponse.json({ success: true, message: 'User permanently removed' });
  } catch (error: any) {
    console.error('Error deleting user:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
