import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();

  // Guarantee ADMIN_EMAIL exists in SuperAdmin table
  if (adminEmail && db.superAdmin?.upsert) {
    await db.superAdmin.upsert({
      where: { email: adminEmail },
      update: {},
      create: {
        email: adminEmail,
        name: 'Super Admin',
      },
    }).catch(() => null);
  }

  const superAdmins = db.superAdmin?.findMany
    ? await db.superAdmin.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          profileImage: true,
          lastLoginAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      })
    : [];

  return NextResponse.json(
    superAdmins.map((sa) => ({
      ...sa,
      role: 'SUPER_ADMIN',
      isAuthorised: true,
    }))
  );
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { email, name } = body;

    if (!email || !name) {
      return NextResponse.json({ error: 'Email and name are required' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Check if Super Admin already exists
    const existing = await db.superAdmin.findUnique({
      where: { email: cleanEmail },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'This user is already a Super Admin' },
        { status: 409 }
      );
    }

    // Create new Super Admin in dedicated table
    const newSuperAdmin = await db.superAdmin.create({
      data: {
        email: cleanEmail,
        name: name.trim(),
      },
    });

    return NextResponse.json(
      {
        ...newSuperAdmin,
        role: 'SUPER_ADMIN',
        isAuthorised: true,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Error creating Super Admin:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
