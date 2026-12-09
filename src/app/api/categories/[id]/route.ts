import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Admin can modify categories
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  const category = await db.category.findUnique({
    where: { id },
  });

  if (!category) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, category)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name } = body;

    const updatedCategory = await db.category.update({
      where: { id },
      data: {
        name: name || category.name,
      },
    });

    return NextResponse.json(updatedCategory);
  } catch (error: any) {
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

  // Only Admin can delete categories
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  const category = await db.category.findUnique({
    where: { id },
  });

  if (!category) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, category)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    // Unassign category from any tasks
    await db.task.updateMany({
      where: { categoryId: id },
      data: { categoryId: null },
    });

    await db.category.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Category deleted' }, { status: 200 });
  } catch (error: any) {
    console.error('Error deleting category:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
