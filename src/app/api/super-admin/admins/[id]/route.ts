import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id: targetId } = await params;

  const targetAdmin = await db.superAdmin.findUnique({
    where: { id: targetId },
  });

  if (!targetAdmin) {
    return new NextResponse('Super Admin not found', { status: 404 });
  }

  // 1. Guard against removing yourself
  if (actor.id === targetId || actor.email.toLowerCase() === targetAdmin.email.toLowerCase()) {
    return NextResponse.json(
      { error: 'Action not allowed: You cannot remove your own Super Admin access.' },
      { status: 400 }
    );
  }

  // 2. Guard against removing the only remaining Super Admin
  const superAdminCount = await db.superAdmin.count();

  if (superAdminCount <= 1) {
    return NextResponse.json(
      { error: 'Action not allowed: Cannot remove the only remaining Super Admin in the system.' },
      { status: 400 }
    );
  }

  try {
    const targetEmail = targetAdmin.email.toLowerCase();

    // Delete target from dedicated SuperAdmin table completely
    await db.superAdmin.delete({
      where: { id: targetId },
    });

    // Demote any corresponding user records in db.user holding SUPER_ADMIN
    if (db.user?.updateMany) {
      await Promise.resolve(
        db.user.updateMany({
          where: {
            email: targetEmail,
            role: 'SUPER_ADMIN',
          },
          data: {
            role: 'USER',
          },
        })
      ).catch(() => null);
    }

    return NextResponse.json({
      success: true,
      message: 'Super Admin removed successfully',
    });
  } catch (error: any) {
    console.error('Error removing Super Admin:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
