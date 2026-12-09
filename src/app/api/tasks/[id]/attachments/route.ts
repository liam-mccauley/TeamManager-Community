import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { canViewConfidential } from '@/lib/task-permissions';
import fs from 'fs';
import path from 'path';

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
    include: {
      team: {
        select: {
          id: true,
          siteId: true,
          members: {
            where: { isLeader: true },
            select: { userId: true },
          },
        },
      },
      collaborators: { select: { userId: true } },
    },
  });

  if (!task) {
    return new NextResponse('Task Not Found', { status: 404 });
  }

  // Site & Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Confidential task isolation
  if (!canViewConfidential(actor, task)) {
    return NextResponse.json([]);
  }

  const attachments = await db.taskAttachment.findMany({
    where: { taskId: id },
    orderBy: { createdAt: 'desc' },
  });

  return NextResponse.json(attachments);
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
    include: {
      team: {
        select: {
          id: true,
          siteId: true,
          members: {
            where: { isLeader: true },
            select: { userId: true },
          },
        },
      },
      collaborators: { select: { userId: true } },
    },
  });

  if (!task) {
    return new NextResponse('Task Not Found', { status: 404 });
  }

  // Site & Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Confidential task isolation
  if (!canViewConfidential(actor, task)) {
    return new NextResponse('Forbidden: Cannot attach files to confidential task', { status: 403 });
  }

  try {
    const contentType = request.headers.get('content-type') || '';
    let fileName = '';
    let fileUrl = '';
    let fileType = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;

      if (!file) {
        return new NextResponse('No file uploaded', { status: 400 });
      }

      // Check size limit: 10MB
      if (file.size > 10 * 1024 * 1024) {
        return new NextResponse('File size exceeds 10MB limit', { status: 400 });
      }

      // Sanitise file name to prevent path traversal
      const rawFileName = path.basename(file.name || 'unnamed_file');
      const safeFileName = rawFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      fileName = safeFileName;
      fileType = file.type || 'application/octet-stream';

      // Save file locally in uploads folder
      const uploadsDir = path.resolve(process.cwd(), 'uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const uniqueName = `${Date.now()}-${safeFileName}`;
      const filePath = path.resolve(uploadsDir, uniqueName);

      // Verify resolved path stays strictly within uploadsDir
      if (!filePath.startsWith(uploadsDir)) {
        return new NextResponse('Invalid file name path', { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(filePath, buffer);

      fileUrl = `/uploads/${uniqueName}`;
    } else if (contentType.includes('application/json')) {
      const body = await request.json();
      fileName = body.fileName;
      fileUrl = body.fileUrl;
      fileType = body.fileType || 'link';

      if (!fileName || !fileUrl) {
        return new NextResponse('Missing required link fields', { status: 400 });
      }
    } else {
      return new NextResponse('Unsupported Content Type', { status: 415 });
    }

    const attachment = await db.taskAttachment.create({
      data: {
        taskId: id,
        userId: actor.id,
        fileName,
        fileUrl,
        fileType,
      },
    });

    // Create AuditLog entry
    await db.auditLog.create({
      data: {
        taskId: id,
        userId: actor.id,
        action: 'ATTACHMENT_ADDED',
        details: `Added attachment: ${fileName} (${fileType})`,
      },
    });

    return NextResponse.json(attachment, { status: 201 });
  } catch (error: any) {
    console.error('Error adding attachment:', error);
    return NextResponse.json({ error: 'Failed to process attachment' }, { status: 500 });
  }
}
