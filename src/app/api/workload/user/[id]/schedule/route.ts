import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, canManageUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { getUserDailySchedule } from '@/lib/workload';
import { maskConfidentialTask } from '@/lib/task-privacy';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: userId } = await params;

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

  if (actor.id !== userId && !(await canManageUser(actor, userId))) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get('date');
  if (!dateParam) {
    return new NextResponse('Missing date query parameter', { status: 400 });
  }

  try {
    const schedule = await getUserDailySchedule(userId, new Date(dateParam), actor.companyId);
    const maskedSchedule = {
      ...schedule,
      tasks: schedule.tasks.map((item) => ({
        ...item,
        task: maskConfidentialTask(item.task, actor),
      })),
    };
    return NextResponse.json(maskedSchedule);
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

