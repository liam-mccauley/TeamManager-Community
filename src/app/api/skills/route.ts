import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (actor.companyId) {
    const company = await db.company.findUnique({
      where: { id: actor.companyId },
      select: { skillsEnabled: true },
    });
    if (company && company.skillsEnabled === false) {
      return NextResponse.json([]);
    }
  }

  const where = applyTenantFilter(actor);

  const skills = await db.skill.findMany({
    where,
    include: {
      _count: {
        select: {
          users: true,
          tasks: true,
        },
      },
    },
    orderBy: {
      name: 'asc',
    },
  });

  return NextResponse.json(skills);
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (
    actor.role !== 'SUPER_ADMIN' &&
    actor.role !== 'COMPANY_ADMIN' &&
    actor.role !== 'ADMIN'
  ) {
    return new NextResponse('Forbidden: Only administrators can create skills', { status: 403 });
  }

  if (actor.companyId) {
    const company = await db.company.findUnique({
      where: { id: actor.companyId },
      select: { skillsEnabled: true },
    });
    if (company && company.skillsEnabled === false) {
      return NextResponse.json({ error: 'Skills module is disabled for this organisation' }, { status: 403 });
    }
  }

  try {
    const body = await request.json();
    const { name, description, icon } = body;

    const trimmedName = name?.trim();
    if (!trimmedName) {
      return NextResponse.json({ error: 'Skill name is required' }, { status: 400 });
    }

    if (!actor.companyId) {
      return NextResponse.json({ error: 'User does not belong to a company' }, { status: 400 });
    }

    // Check uniqueness within company
    const existing = await db.skill.findUnique({
      where: {
        companyId_name: {
          companyId: actor.companyId,
          name: trimmedName,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Skill "${trimmedName}" already exists in this company` },
        { status: 409 }
      );
    }

    const skill = await db.skill.create({
      data: {
        name: trimmedName,
        description: description?.trim() || null,
        icon: icon?.trim() || 'award',
        companyId: actor.companyId,
      },
      include: {
        _count: {
          select: {
            users: true,
            tasks: true,
          },
        },
      },
    });

    return NextResponse.json(skill, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
