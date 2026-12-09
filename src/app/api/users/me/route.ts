import { NextResponse, NextRequest } from 'next/server';
import { getSessionUser } from '@/lib/auth-helpers';
import { db } from '@/lib/db';

export async function GET() {
  try {
    const actor = await getSessionUser();
    if (!actor) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
    }

    if (actor.role === 'SUPER_ADMIN') {
      const superAdmin = db.superAdmin?.findUnique
        ? await db.superAdmin.findUnique({ where: { email: actor.email } }).catch(() => null)
        : null;
      return NextResponse.json({
        id: superAdmin?.id || actor.id,
        email: actor.email,
        name: superAdmin?.name || actor.name,
        role: 'SUPER_ADMIN',
        canMarkConfidential: true,
        canReallocateTasks: true,
        companyId: actor.companyId,
        companyName: actor.companyName || '',
        siteId: '',
        siteName: '',
        theme: actor.theme || 'dark',
        densityMode: 'COMFORTABLE',
        highContrast: false,
        dyslexicFont: false,
        reducedMotion: false,
        profileImage: superAdmin?.profileImage || null,
        skillsEnabled: false,
        skills: [],
        ledTeamIds: [],
        isTeamLeader: false,
      });
    }

    const user = await db.user.findUnique({
      where: { id: actor.id },
      include: {
        site: { select: { id: true, name: true } },
        company: true,
        skills: {
          where: actor.companyId ? { skill: { companyId: actor.companyId } } : undefined,
          include: {
            skill: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Resolve active company from session (actor.companyId) to respect the active tenant context
    const activeCompanyId = actor.companyId || user.companyId;
    let activeCompany: any = null;
    if (activeCompanyId && db.company?.findUnique) {
      try {
        activeCompany = await db.company.findUnique({
          where: { id: activeCompanyId },
          select: { id: true, name: true, skillsEnabled: true },
        });
      } catch (_err) {
        activeCompany = await db.company.findUnique({
          where: { id: activeCompanyId },
        });
      }
    }

    const userCompany = user.company as any;
    const skillsEnabled = activeCompany
      ? Boolean(activeCompany.skillsEnabled)
      : userCompany
      ? Boolean(userCompany.skillsEnabled)
      : false;

    return NextResponse.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: actor.role,
      canMarkConfidential: Boolean(actor.canMarkConfidential),
      canReallocateTasks: Boolean(actor.canReallocateTasks),
      companyId: actor.companyId,
      companyName: actor.companyName || userCompany?.name || '',
      siteId: actor.siteId,
      siteName: user.site?.name || '',
      theme: user.theme || 'dark',
      densityMode: user.densityMode || 'COMFORTABLE',
      highContrast: Boolean(user.highContrast),
      dyslexicFont: Boolean(user.dyslexicFont),
      reducedMotion: Boolean(user.reducedMotion),
      profileImage: user.profileImage,
      leaveStart: user.leaveStart,
      leaveEnd: user.leaveEnd,
      leaveReason: user.leaveReason,
      skillsEnabled,
      skills: skillsEnabled ? (user.skills?.map((us: any) => us.skill) || []) : [],
      ledTeamIds: actor.ledTeamIds || [],
      isTeamLeader: Boolean(actor.isTeamLeader),
    });
  } catch (error: any) {
    console.error('Error in GET /api/users/me:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      name,
      profileImage,
      theme,
      densityMode,
      highContrast,
      dyslexicFont,
      reducedMotion,
      leaveStart,
      leaveEnd,
      leaveReason,
    } = body;

    const dataToUpdate: {
      name?: string;
      profileImage?: string | null;
      theme?: string;
      densityMode?: string;
      highContrast?: boolean;
      dyslexicFont?: boolean;
      reducedMotion?: boolean;
      leaveStart?: Date | null;
      leaveEnd?: Date | null;
      leaveReason?: string | null;
    } = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim().length === 0) {
        return NextResponse.json({ error: 'Name cannot be empty' }, { status: 400 });
      }
      if (name.trim().length > 100) {
        return NextResponse.json({ error: 'Name must be 100 characters or fewer' }, { status: 400 });
      }
      dataToUpdate.name = name.trim();
    }

    if (theme !== undefined) {
      if (theme !== 'light' && theme !== 'dark' && theme !== 'system') {
        return NextResponse.json({ error: 'Theme must be "light", "dark", or "system"' }, { status: 400 });
      }
      dataToUpdate.theme = theme;
    }

    if (densityMode !== undefined) {
      const normalisedDensity = String(densityMode).toUpperCase();
      if (normalisedDensity !== 'COMFORTABLE' && normalisedDensity !== 'COMPACT') {
        return NextResponse.json({ error: 'Density mode must be "COMFORTABLE" or "COMPACT"' }, { status: 400 });
      }
      dataToUpdate.densityMode = normalisedDensity;
    }

    if (highContrast !== undefined) {
      if (typeof highContrast !== 'boolean') {
        return NextResponse.json({ error: 'High contrast must be a boolean' }, { status: 400 });
      }
      dataToUpdate.highContrast = highContrast;
    }

    if (dyslexicFont !== undefined) {
      if (typeof dyslexicFont !== 'boolean') {
        return NextResponse.json({ error: 'Dyslexic font must be a boolean' }, { status: 400 });
      }
      dataToUpdate.dyslexicFont = dyslexicFont;
    }

    if (reducedMotion !== undefined) {
      if (typeof reducedMotion !== 'boolean') {
        return NextResponse.json({ error: 'Reduced motion must be a boolean' }, { status: 400 });
      }
      dataToUpdate.reducedMotion = reducedMotion;
    }

    if (profileImage !== undefined) {
      dataToUpdate.profileImage = profileImage ? String(profileImage).trim() : null;
    }

    if (leaveStart !== undefined) {
      dataToUpdate.leaveStart = leaveStart ? new Date(leaveStart) : null;
    }
    if (leaveEnd !== undefined) {
      dataToUpdate.leaveEnd = leaveEnd ? new Date(leaveEnd) : null;
    }
    if (leaveReason !== undefined) {
      dataToUpdate.leaveReason = leaveReason ? String(leaveReason).trim() : null;
    }

    if (Object.keys(dataToUpdate).length === 0) {
      return NextResponse.json({ error: 'No valid fields provided for update' }, { status: 400 });
    }

    if (actor.role === 'SUPER_ADMIN') {
      let superAdmin = db.superAdmin?.findUnique
        ? await db.superAdmin.findUnique({ where: { email: actor.email } }).catch(() => null)
        : null;
      if (superAdmin && db.superAdmin?.update) {
        superAdmin = await db.superAdmin.update({
          where: { id: superAdmin.id },
          data: {
            name: dataToUpdate.name || superAdmin.name,
            profileImage: dataToUpdate.profileImage !== undefined ? dataToUpdate.profileImage : superAdmin.profileImage,
          },
        });
      }
      return NextResponse.json({
        id: superAdmin?.id || actor.id,
        email: actor.email,
        name: superAdmin?.name || dataToUpdate.name || actor.name,
        role: 'SUPER_ADMIN',
        theme: dataToUpdate.theme || actor.theme || 'dark',
        profileImage: superAdmin?.profileImage || null,
      });
    }

    const updatedUser = await db.user.update({
      where: { id: actor.id },
      data: dataToUpdate,
      include: {
        site: { select: { id: true, name: true } },
        company: { select: { id: true, name: true } },
      },
    });

    // Also sync companyMember leave fields if updated
    if (leaveStart !== undefined || leaveEnd !== undefined || leaveReason !== undefined) {
      await db.companyMember.updateMany({
        where: { userId: actor.id },
        data: {
          leaveStart: dataToUpdate.leaveStart,
          leaveEnd: dataToUpdate.leaveEnd,
          leaveReason: dataToUpdate.leaveReason,
        },
      });
    }

    const response = NextResponse.json({
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: actor.role,
      companyId: actor.companyId,
      companyName: actor.companyName || updatedUser.company?.name || '',
      siteId: actor.siteId,
      siteName: updatedUser.site?.name || '',
      theme: updatedUser.theme || 'dark',
      densityMode: updatedUser.densityMode || 'COMFORTABLE',
      highContrast: Boolean(updatedUser.highContrast),
      dyslexicFont: Boolean(updatedUser.dyslexicFont),
      reducedMotion: Boolean(updatedUser.reducedMotion),
      profileImage: updatedUser.profileImage,
      leaveStart: updatedUser.leaveStart,
      leaveEnd: updatedUser.leaveEnd,
      leaveReason: updatedUser.leaveReason,
    });

    if (dataToUpdate.theme) {
      response.cookies.set('app_theme', dataToUpdate.theme, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    if (dataToUpdate.densityMode) {
      response.cookies.set('app_density', dataToUpdate.densityMode.toLowerCase(), {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    if (dataToUpdate.highContrast !== undefined) {
      response.cookies.set('app_high_contrast', String(dataToUpdate.highContrast), {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    if (dataToUpdate.dyslexicFont !== undefined) {
      response.cookies.set('app_dyslexic_font', String(dataToUpdate.dyslexicFont), {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    if (dataToUpdate.reducedMotion !== undefined) {
      response.cookies.set('app_reduced_motion', String(dataToUpdate.reducedMotion), {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    return response;
  } catch (error: unknown) {
    console.error('Error updating user profile:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
