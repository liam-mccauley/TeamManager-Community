import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const company = await db.company.findUnique({
    where: { id: actor.companyId },
    include: {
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

  return NextResponse.json(company);
}

export async function PATCH(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Company Admin or Super Admin can edit company name
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, defaultLunchMinutes, isLunchPaid, skillsEnabled } = body;

    const data: any = {};
    if (name !== undefined) {
      if (!name.trim()) {
        return new NextResponse('Name cannot be empty', { status: 400 });
      }
      data.name = name;
    }

    if (defaultLunchMinutes !== undefined) {
      const parsedMinutes = Number(defaultLunchMinutes);
      if (isNaN(parsedMinutes) || parsedMinutes < 0) {
        return new NextResponse('Invalid lunch break duration', { status: 400 });
      }
      data.defaultLunchMinutes = parsedMinutes;
    }

    if (isLunchPaid !== undefined) {
      data.isLunchPaid = Boolean(isLunchPaid);
    }

    if (skillsEnabled !== undefined) {
      return new NextResponse('Feature modules can only be configured in the Super Admin page (/super-admin)', { status: 403 });
    }

    if (Object.keys(data).length === 0) {
      return new NextResponse('No fields to update', { status: 400 });
    }

    const updated = await db.company.update({
      where: { id: actor.companyId },
      data,
    });

    // If defaultLunchMinutes was updated, synchronise all existing company members
    if (defaultLunchMinutes !== undefined) {
      const parsedMinutes = Number(defaultLunchMinutes);
      await db.$transaction([
        db.user.updateMany({
          where: { companyId: actor.companyId },
          data: { lunchMinutes: parsedMinutes },
        }),
        db.companyMember.updateMany({
          where: { companyId: actor.companyId },
          data: { lunchMinutes: parsedMinutes },
        }),
      ]);
    }

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('Failed to update company settings:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
