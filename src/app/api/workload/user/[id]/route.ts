import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, canManageUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { getUserWorkload } from '@/lib/workload';
import { maskConfidentialTasks } from '@/lib/task-privacy';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: userId } = await params;

  // Retrieve user to enforce tenant isolation
  const targetUser = await db.user.findUnique({
    where: { id: userId },
    include: {
      memberships: {
        where: actor.companyId ? { companyId: actor.companyId } : undefined,
      },
    },
  });

  if (!targetUser) {
    return new NextResponse('User Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, targetUser)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Access check: must be self or managed by actor
  if (actor.id !== userId && !(await canManageUser(actor, userId))) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Parse week query parameter
  const { searchParams } = new URL(request.url);
  const weekParam = searchParams.get('week');
  if (!weekParam) {
    return new NextResponse('Missing week query parameter', { status: 400 });
  }

  try {
    const workload = await getUserWorkload(userId, new Date(weekParam), actor.companyId);
    const maskedWorkload = {
      ...workload,
      tasks: maskConfidentialTasks(workload.tasks, actor),
    };
    return NextResponse.json(maskedWorkload);
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

