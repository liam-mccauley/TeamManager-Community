import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import { markAsRead } from '@/lib/notifications';

async function handleRead(request: Request, id: string) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Retrieve notification to ensure ownership
  const notification = await db.notification.findUnique({
    where: { id },
  });

  if (!notification) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (notification.userId !== actor.id) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const updated = await markAsRead(id);
    return NextResponse.json(updated);
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleRead(request, id);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleRead(request, id);
}
