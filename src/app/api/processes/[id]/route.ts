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

  // Only Admin and Manager can modify processes
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'MANAGER' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  const process = await db.process.findUnique({
    where: { id },
  });

  if (!process) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, process)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name } = body;

    const updatedProcess = await db.process.update({
      where: { id },
      data: {
        name: name || process.name,
      },
    });

    return NextResponse.json(updatedProcess);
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

  // Only Admin and Manager can delete processes
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'MANAGER' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  const process = await db.process.findUnique({
    where: { id },
  });

  if (!process) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, process)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    // Unassign process from any tasks
    await db.task.updateMany({
      where: { processId: id },
      data: { processId: null },
    });

    await db.process.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Process deleted' }, { status: 200 });
  } catch (error: any) {
    console.error('Error deleting process:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
