import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth-helpers';
import { getUserNotifications, getUnreadCount } from '@/lib/notifications';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const notifications = await getUserNotifications(actor.id, actor.companyId);
    const unreadCount = await getUnreadCount(actor.id, actor.companyId);

    return NextResponse.json({
      notifications,
      unreadCount,
    });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
