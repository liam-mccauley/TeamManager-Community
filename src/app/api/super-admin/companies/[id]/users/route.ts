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

  const users = await db.user.findMany({
    where: { companyId: id },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json(users);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id: companyId } = await params;

  try {
    const company = await db.company.findUnique({
      where: { id: companyId },
      include: { sites: true },
    });

    if (!company) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 });
    }

    const body = await request.json();
    const {
      email,
      name,
      role: rawRole = 'COMPANY_ADMIN',
      shiftStart = '09:00',
      shiftEnd = '17:00',
      hoursPerWeek = 40,
      isAuthorised = true,
      siteId,
    } = body;

    if (rawRole !== 'COMPANY_ADMIN') {
      return NextResponse.json(
        { error: 'Super Admins can only provision COMPANY_ADMIN users directly. Use Enter Company View to manage standard users.' },
        { status: 400 }
      );
    }
    const role = 'COMPANY_ADMIN';

    if (!email || !name) {
      return NextResponse.json({ error: 'Email and name are required' }, { status: 400 });
    }

    const trimmedEmail = email.toLowerCase().trim();

    // Check if user already exists in this company
    const existing = await db.user.findFirst({
      where: {
        email: trimmedEmail,
        companyId,
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'A user with this email address already exists in this company' },
        { status: 409 }
      );
    }

    const targetSiteId = siteId || company.sites[0]?.id;

    if (!targetSiteId) {
      return NextResponse.json(
        { error: 'No site found for this company to assign user to' },
        { status: 400 }
      );
    }

    const newUser = await db.user.create({
      data: {
        email: trimmedEmail,
        name: name.trim(),
        role,
        companyId,
        siteId: targetSiteId,
        shiftStart,
        shiftEnd,
        workingDays: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
        hoursPerWeek: Number(hoursPerWeek) || 40,
        isAuthorised,
      },
    });

    return NextResponse.json(newUser, { status: 201 });
  } catch (error: any) {
    console.error('Error adding user to company:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
