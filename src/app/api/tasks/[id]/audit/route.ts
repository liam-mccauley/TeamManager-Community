import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { getTaskAuditLog } from '@/lib/audit';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Restricted to Manager and Admin roles
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'MANAGER' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { id } = await params;

  // Retrieve task to enforce site isolation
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

  try {
    const auditLogs = await getTaskAuditLog(id);
    return NextResponse.json(auditLogs);
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
