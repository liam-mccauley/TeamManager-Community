import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, isManagerOrAbove } from '@/lib/auth-helpers';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; messageId: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId, messageId } = await params;

  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      members: {
        where: { isLeader: true },
        select: { userId: true },
      },
    },
  });

  if (!team) {
    return new NextResponse('Team Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const message = await db.teamMessage.findUnique({
    where: { id: messageId },
  });

  if (!message) {
    return new NextResponse('Message Not Found', { status: 404 });
  }

  if (message.teamId !== teamId) {
    return new NextResponse('Message does not belong to this team', { status: 400 });
  }

  // Permissions: Message Author, Team Leader, Manager, Company Admin, or Super Admin
  const isAuthor = message.userId === actor.id;
  const isLeader = team.members.some((m) => m.userId === actor.id);
  const isManagement = isManagerOrAbove(actor.role);

  if (!isAuthor && !isLeader && !isManagement) {
    return new NextResponse('Forbidden: You can only delete your own messages', { status: 403 });
  }

  try {
    await db.teamMessage.delete({
      where: { id: messageId },
    });

    return NextResponse.json({ success: true, message: 'Message deleted' });
  } catch (error: any) {
    console.error('Error deleting team message:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
