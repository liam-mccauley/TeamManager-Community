import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-helpers';
import { markAllAsRead } from '@/lib/notifications';

async function handleReadAll() {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    await markAllAsRead(actor.id);
    return new NextResponse('Success', { status: 200 });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function POST(request: Request) {
  return handleReadAll();
}

export async function PATCH(request: Request) {
  return handleReadAll();
}
