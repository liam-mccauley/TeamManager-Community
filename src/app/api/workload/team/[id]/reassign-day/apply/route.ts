import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { canUseSmartRebalancer } from '@/lib/rebalancer';
import { logAudit } from '@/lib/audit';
import {
  toLocalDateKey,
  selectTasksForDayReassignment,
} from '@/lib/day-reassignment';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId } = await params;

  try {
    const body = await request.json();
    const { userId, date, moves } = body || {};

    if (
      !userId ||
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ||
      !Array.isArray(moves)
    ) {
      return NextResponse.json(
        { error: 'Valid userId, YYYY-MM-DD date, and moves array are required' },
        { status: 400 }
      );
    }

    const dateKey = date.trim();

    const team = await db.team.findUnique({
      where: { id: teamId },
      include: {
        members: true,
      },
    });

    if (!team) {
      return NextResponse.json({ error: 'Team not found' }, { status: 404 });
    }

    if (!hasAccessToTenant(actor, team)) {
      return new NextResponse('Forbidden', { status: 403 });
    }

    if (!canUseSmartRebalancer(actor, team)) {
      return NextResponse.json(
        { error: 'Forbidden: Only managers or team leaders can apply day reassignment' },
        { status: 403 }
      );
    }

    const teamMemberUserIds = new Set(
      (team.members || []).map((m: any) => m.userId || m.user?.id).filter(Boolean)
    );

    if (!teamMemberUserIds.has(userId)) {
      return NextResponse.json(
        { error: 'Target user is not a member of this team' },
        { status: 400 }
      );
    }

    // Validate all move destinations upfront
    for (const move of moves) {
      if (!move || !move.taskId || !['ASSIGNEE', 'COLLABORATOR'].includes(move.role)) {
        return NextResponse.json(
          { error: 'Each move requires taskId and role (ASSIGNEE | COLLABORATOR)' },
          { status: 400 }
        );
      }
      if (move.toUserId === userId) {
        return NextResponse.json(
          { error: 'Cannot reassign a task back to the same user' },
          { status: 400 }
        );
      }
      if (move.toUserId && !teamMemberUserIds.has(move.toUserId)) {
        return NextResponse.json(
          { error: `Recipient ${move.toUserId} is not a member of this team` },
          { status: 400 }
        );
      }
    }

    const [y, m, d] = dateKey.split('-').map(Number);
    const endOfSelectedDay = new Date(y, m - 1, d, 23, 59, 59, 999);
    const todayKey = toLocalDateKey(new Date());

    // Fetch tasks for userId on this team/company up to endOfSelectedDay and re-verify scope
    const userTasks = await db.task.findMany({
      where: {
        companyId: team.companyId,
        status: { not: 'COMPLETE' },
        dueDate: { lte: endOfSelectedDay },
        OR: [
          { assignedToId: userId },
          { collaborators: { some: { userId } } },
        ],
      },
      include: {
        collaborators: {
          select: { id: true, userId: true, status: true },
        },
      },
    });

    const selection = selectTasksForDayReassignment({
      tasks: userTasks as any,
      userId,
      dateKey,
      todayKey,
    });

    const eligibleAssignedMap = new Map(selection.assigned.map((t) => [t.id, t]));
    const eligibleCollabMap = new Map(selection.collaborating.map((t) => [t.id, t]));

    for (const move of moves) {
      const isEligible =
        move.role === 'ASSIGNEE'
          ? eligibleAssignedMap.has(move.taskId)
          : eligibleCollabMap.has(move.taskId);
      if (!isEligible) {
        return NextResponse.json(
          {
            error: `Task ${move.taskId} is not eligible for day reassignment for this member and date`,
          },
          { status: 400 }
        );
      }
    }

    let appliedCount = 0;

    await db.$transaction(async (tx: any) => {
      for (const move of moves) {
        const toUserId: string | null = move.toUserId || null;
        const task =
          move.role === 'ASSIGNEE'
            ? eligibleAssignedMap.get(move.taskId)!
            : eligibleCollabMap.get(move.taskId)!;

        if (move.role === 'ASSIGNEE') {
          await tx.task.update({
            where: { id: task.id },
            data: { assignedToId: toUserId },
          });
        } else {
          await tx.taskCollaborator.deleteMany({
            where: {
              taskId: task.id,
              userId,
            },
          });

          if (toUserId) {
            const alreadyAssignee = task.assignedToId === toUserId;
            const alreadyCollab = (task.collaborators || []).some(
              (c: any) => c.userId === toUserId
            );
            if (!alreadyAssignee && !alreadyCollab) {
              await tx.taskCollaborator.create({
                data: {
                  taskId: task.id,
                  userId: toUserId,
                  status: 'NOT_STARTED',
                },
              });
            }
          }
        }

        // Notify ONLY the new recipient (never notify `userId`)
        if (toUserId && tx.notification?.create) {
          await tx.notification
            .create({
              data: {
                userId: toUserId,
                type: 'TASK_ASSIGNED',
                title: 'Task Assigned',
                message: `You were assigned "${task.title}".`,
                data: JSON.stringify({ taskId: task.id, byUserId: actor.id }),
              },
            })
            .catch(() => {});
        }

        await logAudit({
          taskId: task.id,
          userId: actor.id,
          action: 'DAY_REASSIGNED',
          details: JSON.stringify({
            fromUserId: userId,
            toUserId,
            role: move.role,
            byName: actor.name,
          }),
        });

        appliedCount += 1;
      }
    });

    return NextResponse.json({
      success: true,
      appliedCount,
    });
  } catch (err: any) {
    console.error('Error in reassign-day apply:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}
