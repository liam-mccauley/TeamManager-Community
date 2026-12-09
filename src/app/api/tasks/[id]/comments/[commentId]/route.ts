import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; commentId: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: taskId, commentId } = await params;

  const task = await db.task.findUnique({
    where: { id: taskId },
    include: { team: true },
  });

  if (!task) {
    return new NextResponse('Task Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const comment = await db.taskComment.findUnique({
    where: { id: commentId },
    include: { user: true },
  });

  if (!comment) {
    return new NextResponse('Comment Not Found', { status: 404 });
  }

  if (comment.taskId !== taskId) {
    return new NextResponse('Comment does not belong to this task', { status: 400 });
  }

  // Permission check: Managers, Admins, Super Admins, or the original comment author
  const isManagerOrAdmin =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER';

  const isAuthor = comment.userId === actor.id;

  if (!isManagerOrAdmin && !isAuthor) {
    return NextResponse.json(
      { error: 'Forbidden: Only managers, admins, or the comment author can delete comments' },
      { status: 403 }
    );
  }

  try {
    await db.taskComment.delete({
      where: { id: commentId },
    });

    // Create Audit Log entry
    await db.auditLog.create({
      data: {
        taskId,
        userId: actor.id,
        action: 'COMMENT_DELETED',
        details: `Deleted comment by ${comment.user?.name || 'User'}`,
      },
    });

    return NextResponse.json({ success: true, message: 'Comment deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting comment:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
