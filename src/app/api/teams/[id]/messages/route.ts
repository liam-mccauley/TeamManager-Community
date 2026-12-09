import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { canViewConfidential } from '@/lib/task-permissions';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId } = await params;

  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      members: true,
    },
  });

  if (!team) {
    return new NextResponse('Team Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Verify that the user is an explicit member or manager of this team
  const isMember = team.members.some((m) => m.userId === actor.id);

  if (!isMember) {
    return new NextResponse('Forbidden: You are not a member of this team channel', { status: 403 });
  }

  try {
    const messages = await db.teamMessage.findMany({
      where: { teamId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            profileImage: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    return NextResponse.json(messages);
  } catch (error: any) {
    console.error('Error fetching team messages:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: teamId } = await params;

  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      },
    },
  });

  if (!team) {
    return new NextResponse('Team Not Found', { status: 404 });
  }

  if (!hasAccessToTenant(actor, team)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Verify that the user is an explicit member or manager of this team
  const isMember = team.members.some((m) => m.userId === actor.id);

  if (!isMember) {
    return new NextResponse('Forbidden: You are not a member of this team channel', { status: 403 });
  }

  try {
    const body = await request.json();
    const { content, mentionedUserIds = [], mentionedTaskIds = [] } = body;

    if (!content || typeof content !== 'string' || !content.trim()) {
      return new NextResponse('Message content is required', { status: 400 });
    }

    const trimmedContent = content.trim();

    // 1. Create the team message
    const message = await db.teamMessage.create({
      data: {
        teamId,
        userId: actor.id,
        content: trimmedContent,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            profileImage: true,
          },
        },
      },
    });

    // 2. Identify all user mentions
    // Combine explicitly passed mentionedUserIds with any parsed "@[Name](userId)" in content
    const targetUserIds = new Set<string>(mentionedUserIds);
    
    // Also parse pattern @[User:Name](userId) if present
    const userMentionRegex = /@\[(?:User:)?([^\]]+)\]\(([^)]+)\)/g;
    let match;
    while ((match = userMentionRegex.exec(trimmedContent)) !== null) {
      if (match[2]) {
        targetUserIds.add(match[2]);
      }
    }

    // Also match simple @Name if it matches a team member
    for (const member of team.members) {
      if (member.user?.name && trimmedContent.toLowerCase().includes(`@${member.user.name.toLowerCase()}`)) {
        targetUserIds.add(member.userId);
      }
    }

    // Extract first task reference if mentioned
    let firstTaskId: string | null = mentionedTaskIds[0] || null;
    const taskMentionRegex = /#\[(?:Task:)?([^\]]+)\]\(([^)]+)\)/g;
    const taskMatch = taskMentionRegex.exec(trimmedContent);
    if (taskMatch && taskMatch[2]) {
      firstTaskId = taskMatch[2];
    }

    let referencedTask: any = null;
    if (firstTaskId) {
      referencedTask = await db.task.findUnique({
        where: { id: firstTaskId },
        select: {
          id: true,
          companyId: true,
          isConfidential: true,
          assignedToId: true,
          teamId: true,
          team: {
            select: {
              id: true,
              members: {
                where: { isLeader: true },
                select: { userId: true },
              },
            },
          },
          collaborators: { select: { userId: true } },
        },
      });
      if (!referencedTask || referencedTask.companyId !== team.companyId) {
        firstTaskId = null;
        referencedTask = null;
      }
    }

    // Snippet for notification
    const snippet = trimmedContent.length > 80 ? `${trimmedContent.slice(0, 77)}...` : trimmedContent;

    // Filter targetUserIds to ensure mentioned users belong to this team's company
    const rawTargetIds = Array.from(targetUserIds).filter((uid) => uid !== actor.id);
    let validTargetIds: string[] = [];
    if (rawTargetIds.length > 0) {
      const validUsers = await db.user.findMany({
        where: {
          id: { in: rawTargetIds },
          OR: [
            { companyId: team.companyId },
            { memberships: { some: { companyId: team.companyId } } },
          ],
        },
        select: { id: true },
      });
      validTargetIds = validUsers.map((u) => u.id);
    }

    // Send notifications to verified mentioned users (excluding author)
    for (const targetUserId of validTargetIds) {
      // If referenced task is confidential and target user cannot view it, omit taskId reference
      const canTargetView = referencedTask
        ? canViewConfidential({ id: targetUserId }, referencedTask)
        : true;
      const attachTaskId = referencedTask && referencedTask.isConfidential && !canTargetView
        ? null
        : firstTaskId;

      try {
        await db.notification.create({
          data: {
            userId: targetUserId,
            type: 'MENTION',
            message: `${actor.name} mentioned you in #${team.name}: "${snippet}"`,
            relatedTeamId: teamId,
            relatedTaskId: attachTaskId,
          },
        });
      } catch (notifyErr) {
        console.error('Failed to create mention notification:', notifyErr);
      }
    }

    return NextResponse.json(message, { status: 201 });
  } catch (error: any) {
    console.error('Error sending team message:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
