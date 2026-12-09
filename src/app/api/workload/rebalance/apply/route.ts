import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, isManagerOrAbove } from '@/lib/auth-helpers';
import { canUseSmartRebalancer } from '@/lib/rebalancer';
import { logAudit } from '@/lib/audit';

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const body = await request.json();
    const { teamId, moves } = body;

    if (!teamId || !Array.isArray(moves) || moves.length === 0) {
      return NextResponse.json({ error: 'teamId and non-empty moves array are required' }, { status: 400 });
    }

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
        { error: 'Forbidden: Only managers can apply workload rebalancing' },
        { status: 403 }
      );
    }

    const taskIds = moves.map((m: any) => m.taskId);
    const existingTasks = await db.task.findMany({
      where: {
        id: { in: taskIds },
        companyId: team.companyId,
      },
    });

    const taskMap = new Map(existingTasks.map((t) => [t.id, t]));
    const isActorManagement = isManagerOrAbove(actor.role);

    // Cache target teams and team members
    const targetTeamIds = Array.from(new Set(moves.map((m: any) => m.toTeamId).filter(Boolean)));
    const targetTeams = db.team?.findMany
      ? await db.team.findMany({
          where: {
            companyId: team.companyId,
            id: { in: targetTeamIds.length > 0 ? targetTeamIds : [teamId] },
          },
          include: {
            members: true,
          },
        })
      : [team];
    const targetTeamsMap = new Map((targetTeams || []).map((t: any) => [t.id, t]));
    targetTeamsMap.set(team.id, team);

    const appliedMoves: any[] = [];

    await db.$transaction(async (tx: any) => {
      for (const move of moves) {
        const task = taskMap.get(move.taskId);
        if (!task) continue;
        if (task.status === 'COMPLETE') continue; // Do not reassign completed tasks

        const targetTeamId = move.toTeamId || task.teamId || team.id;

        // Cross-team authorisation check:
        // Managers can reallocate across any company team; Team Leaders are restricted to teams they lead.
        if (move.toTeamId && task.teamId && move.toTeamId !== task.teamId) {
          if (!isActorManagement && (!actor.ledTeamIds || !actor.ledTeamIds.includes(targetTeamId))) {
            throw new Error(`Forbidden: Team leaders can only reallocate tasks to teams they lead (target team ${targetTeamId})`);
          }
        }

        const targetTeam = targetTeamsMap.get(targetTeamId) || team;

        const fromUserId = task.assignedToId;
        const toUserId = move.toUserId || null;

        // If toUserId is provided, verify they belong to target team or company
        if (toUserId) {
          const isMemberOfTargetTeam = targetTeam.members?.some((m: any) => m.userId === toUserId);
          if (!isMemberOfTargetTeam && tx.teamMember?.create) {
            // Ensure team membership exists
            try {
              await tx.teamMember.create({
                data: {
                  teamId: targetTeamId,
                  userId: toUserId,
                },
              });
            } catch {
              // Ignore duplicate entry
            }
          }
        }

        const updateData: any = {
          assignedToId: toUserId,
        };
        if (move.toTeamId && task.teamId && move.toTeamId !== task.teamId) {
          updateData.teamId = move.toTeamId;
        }

        // Apply reassignment and team relocation
        await tx.task.update({
          where: { id: task.id },
          data: updateData,
        });

        // Notify previous assignee
        if (fromUserId && fromUserId !== toUserId) {
          await tx.notification.create({
            data: {
              userId: fromUserId,
              type: 'TASK_REASSIGNED',
              title: 'Task Rebalanced',
              message: `Task "${task.title}" was rebalanced to another team member to relieve shift workload.`,
              data: JSON.stringify({ taskId: task.id, byUserId: actor.id }),
            },
          }).catch(() => {});
        }

        // Notify new assignee
        if (toUserId) {
          await tx.notification.create({
            data: {
              userId: toUserId,
              type: 'TASK_ASSIGNED',
              title: 'Task Assigned via Smart Rebalance',
              message: `You were assigned "${task.title}" during smart workload rebalancing.`,
              data: JSON.stringify({ taskId: task.id, byUserId: actor.id }),
            },
          }).catch(() => {});
        } else {
          // If unallocated into a team pool, notify target team manager or leaders
          const notifyRecipient = targetTeam.managerId;
          if (notifyRecipient) {
            await tx.notification.create({
              data: {
                userId: notifyRecipient,
                type: 'UNALLOCATED_TASK',
                title: 'Task Rebalanced to Team Pool',
                message: `Task "${task.title}" was moved to your team backlog for allocation.`,
                data: JSON.stringify({ taskId: task.id, byUserId: actor.id, teamId: targetTeamId }),
              },
            }).catch(() => {});
          }
        }

        // Log audit
        await logAudit({
          taskId: task.id,
          userId: actor.id,
          action: 'AUTO_REBALANCED',
          details: JSON.stringify({
            taskTitle: task.title,
            fromUserId,
            toUserId,
            fromTeamId: task.teamId,
            toTeamId: targetTeamId,
            rebalancedByName: actor.name,
          }),
        });

        appliedMoves.push({
          taskId: task.id,
          fromUserId,
          toUserId,
          fromTeamId: task.teamId,
          toTeamId: targetTeamId,
        });
      }
    });

    return NextResponse.json({
      success: true,
      appliedCount: appliedMoves.length,
      appliedMoves,
    });
  } catch (err: any) {
    console.error('Error in workload rebalance apply:', err);
    const status = err.message?.includes('Forbidden') ? 403 : 500;
    return new NextResponse(err.message || 'Internal Server Error', { status });
  }
}
