import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const skill = await db.skill.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          users: true,
          tasks: true,
        },
      },
      users: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              profileImage: true,
            },
          },
        },
      },
    },
  });

  if (!skill) {
    return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
  }

  if (!hasAccessToTenant(actor, skill)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  return NextResponse.json(skill);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (
    actor.role !== 'SUPER_ADMIN' &&
    actor.role !== 'COMPANY_ADMIN' &&
    actor.role !== 'ADMIN'
  ) {
    return new NextResponse('Forbidden: Only administrators can modify skills', { status: 403 });
  }

  const { id } = await params;

  const skill = await db.skill.findUnique({
    where: { id },
    include: {
      company: {
        select: { skillsEnabled: true },
      },
    },
  });

  if (!skill) {
    return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
  }

  if (skill.company && skill.company.skillsEnabled === false) {
    return NextResponse.json({ error: 'Skills module is disabled for this organisation' }, { status: 403 });
  }

  if (!hasAccessToTenant(actor, skill)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, description, icon } = body;

    const trimmedName = name !== undefined ? name.trim() : undefined;
    if (trimmedName !== undefined && !trimmedName) {
      return NextResponse.json({ error: 'Skill name cannot be empty' }, { status: 400 });
    }

    // If changing name, check uniqueness within company
    if (trimmedName && trimmedName !== skill.name) {
      const existing = await db.skill.findUnique({
        where: {
          companyId_name: {
            companyId: skill.companyId,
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
    }

    const updated = await db.skill.update({
      where: { id },
      data: {
        name: trimmedName ?? skill.name,
        description: description !== undefined ? (description?.trim() || null) : skill.description,
        icon: icon !== undefined ? (icon?.trim() || 'award') : skill.icon,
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

    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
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

  if (
    actor.role !== 'SUPER_ADMIN' &&
    actor.role !== 'COMPANY_ADMIN' &&
    actor.role !== 'ADMIN'
  ) {
    return new NextResponse('Forbidden: Only administrators can delete skills', { status: 403 });
  }

  const { id } = await params;

  const skill = await db.skill.findUnique({
    where: { id },
    include: {
      company: {
        select: { skillsEnabled: true },
      },
      _count: {
        select: {
          users: true,
          tasks: true,
        },
      },
    },
  });

  if (!skill) {
    return NextResponse.json({ error: 'Skill not found' }, { status: 404 });
  }

  if (skill.company && skill.company.skillsEnabled === false) {
    return NextResponse.json({ error: 'Skills module is disabled for this organisation' }, { status: 403 });
  }

  if (!hasAccessToTenant(actor, skill)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    await db.skill.delete({
      where: { id },
    });

    return NextResponse.json({
      success: true,
      message: 'Skill deleted',
      deletedCounts: {
        users: skill._count.users,
        tasks: skill._count.tasks,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
