import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  const company = await db.company.findUnique({
    where: { id },
    include: {
      sites: true,
      users: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isAuthorised: true,
          shiftStart: true,
          shiftEnd: true,
          hoursPerWeek: true,
          siteId: true,
          createdAt: true,
        },
      },
      teams: {
        include: {
          members: {
            where: { isLeader: true },
            include: { user: { select: { id: true, name: true, email: true } } },
          },
          _count: { select: { members: true, tasks: true } },
        },
      },
      _count: {
        select: {
          users: true,
          teams: true,
          tasks: true,
        },
      },
    },
  });

  if (!company) {
    return new NextResponse('Company Not Found', { status: 404 });
  }

  const formattedCompany = {
    ...company,
    teams: company.teams.map((t: any) => ({
      ...t,
      leaders: (t.members || []).map((m: any) => m.user),
      manager: t.members?.[0]?.user || null,
    })),
  };

  return NextResponse.json(formattedCompany);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  try {
    const body = await request.json();
    const { name, skillsEnabled } = body;

    const data: any = {};

    if (name !== undefined) {
      if (!name || !name.trim()) {
        return NextResponse.json({ error: 'Company name is required' }, { status: 400 });
      }

      const trimmedName = name.trim();

      // Check for duplicate name
      const existing = await db.company.findFirst({
        where: {
          name: trimmedName,
          NOT: { id },
        },
      });

      if (existing) {
        return NextResponse.json(
          { error: 'Another company already exists with this name' },
          { status: 409 }
        );
      }

      data.name = trimmedName;
    }

    if (skillsEnabled !== undefined) {
      data.skillsEnabled = Boolean(skillsEnabled);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const updated = await db.company.update({
      where: { id },
      data,
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('Error updating company:', error);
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
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  try {
    const totalCompanies = await db.company.count();
    if (totalCompanies <= 1) {
      return NextResponse.json(
        { error: 'Cannot delete the only remaining company on the platform. The platform must maintain at least one organisation for administrators.' },
        { status: 400 }
      );
    }

    const company = await db.company.findUnique({
      where: { id },
    });

    if (!company) {
      return new NextResponse('Company Not Found', { status: 404 });
    }

    // Unlink any reportsTo relations to prevent foreign key issues before cascade
    await db.user.updateMany({
      where: { companyId: id },
      data: { reportsToId: null },
    });

    // Delete tasks, categories, processes, teams, sites, users, and company
    await db.company.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Company deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting company:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to delete company' },
      { status: 500 }
    );
  }
}
