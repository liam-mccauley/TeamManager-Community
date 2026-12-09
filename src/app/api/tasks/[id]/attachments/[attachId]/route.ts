import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import fs from 'fs';
import path from 'path';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; attachId: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: taskId, attachId } = await params;

  const attachment = await db.taskAttachment.findUnique({
    where: { id: attachId },
    include: {
      task: {
        include: {
          team: true,
        },
      },
    },
  });

  if (!attachment) {
    return new NextResponse('Attachment Not Found', { status: 404 });
  }

  if (attachment.taskId !== taskId) {
    return new NextResponse('Attachment does not belong to this task', { status: 400 });
  }

  // Site & Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: attachment.task.companyId, siteId: attachment.task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Permissions: Creator of attachment, Creator of task, or Manager/Admin
  const isCreator = attachment.userId === actor.id || attachment.task.createdById === actor.id;
  const isManagerOrAdmin =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'MANAGER' ||
    actor.role === 'ADMIN';

  if (!isCreator && !isManagerOrAdmin) {
    return new NextResponse('Forbidden: You do not have permission to delete this attachment', { status: 403 });
  }

  try {
    // If it's a local file, safely delete it from disk
    if (attachment.fileUrl.startsWith('/uploads/')) {
      const rawFileName = path.basename(attachment.fileUrl.replace('/uploads/', ''));
      const uploadsDir = path.resolve(process.cwd(), 'uploads');
      const filePath = path.resolve(uploadsDir, rawFileName);
      if (filePath.startsWith(uploadsDir) && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    await db.taskAttachment.delete({
      where: { id: attachId },
    });

    // Create AuditLog entry
    await db.auditLog.create({
      data: {
        taskId: taskId,
        userId: actor.id,
        action: 'ATTACHMENT_DELETED',
        details: `Deleted attachment: ${attachment.fileName}`,
      },
    });

    return new NextResponse('Deleted', { status: 200 });
  } catch (error: any) {
    console.error('Error deleting attachment:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
