import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const task = await db.task.findUnique({
    where: { id },
    include: { team: true },
  });

  if (!task) {
    return new NextResponse('Task Not Found', { status: 404 });
  }

  // Site & Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Confidential task isolation
  if (task.isConfidential && actor.id !== task.assignedToId) {
    return NextResponse.json([]);
  }

  const comments = await db.taskComment.findMany({
    where: { taskId: id },
    orderBy: { createdAt: 'asc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          profileImage: true,
        },
      },
    },
  });

  return NextResponse.json(comments);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id } = await params;

  const task = await db.task.findUnique({
    where: { id },
    include: { team: true },
  });

  if (!task) {
    return new NextResponse('Task Not Found', { status: 404 });
  }

  // Site & Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Confidential task isolation
  if (task.isConfidential && actor.id !== task.assignedToId) {
    return new NextResponse('Forbidden: Cannot comment on confidential task', { status: 403 });
  }

  // Check if commenter is allowed (team member, manager/admin, creator, or assignee)
  let isAllowed = false;
  if (
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'ADMIN' ||
    actor.role === 'MANAGER'
  ) {
    isAllowed = true;
  } else if (task.createdById === actor.id || task.assignedToId === actor.id) {
    isAllowed = true;
  } else {
    const isMember = await db.teamMember.findFirst({
      where: {
        userId: actor.id,
        teamId: task.teamId,
      },
    });
    if (isMember) {
      isAllowed = true;
    }
  }

  if (!isAllowed) {
    return new NextResponse('Forbidden: You do not have permission to comment on this task', { status: 403 });
  }

  try {
    const body = await request.json();
    const { content } = body;

    if (!content) {
      return new NextResponse('Missing content', { status: 400 });
    }

    const comment = await db.taskComment.create({
      data: {
        taskId: id,
        userId: actor.id,
        content,
      },
    });

    // Create AuditLog entry
    await db.auditLog.create({
      data: {
        taskId: id,
        userId: actor.id,
        action: 'COMMENT_ADDED',
        details: `Added comment: "${content.length > 40 ? content.substring(0, 40) + '...' : content}"`,
      },
    });

    // Send notifications to assignee and creator (if they are not the commenter)
    if (task.assignedToId && task.assignedToId !== actor.id) {
      await db.notification.create({
        data: {
          userId: task.assignedToId,
          type: 'TASK_COMMENT_ADDED',
          message: `${actor.name} commented on task: ${task.title}`,
          relatedTaskId: task.id,
        },
      });
    }

    if (task.createdById !== actor.id && task.createdById !== task.assignedToId) {
      await db.notification.create({
        data: {
          userId: task.createdById,
          type: 'TASK_COMMENT_ADDED',
          message: `${actor.name} commented on task: ${task.title}`,
          relatedTaskId: task.id,
        },
      });
    }

    return NextResponse.json(comment, { status: 201 });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
