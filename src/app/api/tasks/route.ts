/**
 * Tasks collection API: lists tenant-scoped tasks (syncing overdue rollovers and
 * projecting recurring occurrences on demand) and creates new tasks with skills,
 * collaborators, and confidentiality guards.
 */
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter, isManagerOrAbove } from '@/lib/auth-helpers';
import { logAudit } from '@/lib/audit';
import { maskConfidentialTasks } from '@/lib/task-privacy';
import { canSetConfidential } from '@/lib/task-permissions';
import { getHierarchicalTeamIds } from '@/lib/team-hierarchy';
import { syncOverdueRollovers } from '@/lib/rollover';
import { calculateVirtualRecurringWorkload } from '@/lib/recurrence';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (actor.companyId) {
    await syncOverdueRollovers({ companyId: actor.companyId }).catch(() => {});
  }

  const { searchParams } = new URL(request.url);
  const assignedTo = searchParams.get('assignedTo');
  const teamId = searchParams.get('teamId');
  const status = searchParams.get('status');
  const priority = searchParams.get('priority');
  const categoryId = searchParams.get('categoryId');
  const date = searchParams.get('date');
  const dueDateFrom = searchParams.get('dueDateFrom');
  const dueDateTo = searchParams.get('dueDateTo');
  const trackedOnly = searchParams.get('trackedOnly') === 'true' || searchParams.get('tracked') === 'true';

  // Build tenant-isolated where clause
  let baseWhere: any = {};
  if (trackedOnly) {
    baseWhere.notifyUserId = actor.id;
    if (assignedTo && assignedTo !== 'me') {
      baseWhere.OR = [
        { assignedToId: assignedTo },
        { collaborators: { some: { userId: assignedTo } } },
      ];
    }
  } else {
    if (assignedTo === 'me') {
      baseWhere.OR = [
        { assignedToId: actor.id },
        { collaborators: { some: { userId: actor.id } } },
      ];
    } else if (assignedTo) {
      baseWhere.OR = [
        { assignedToId: assignedTo },
        { collaborators: { some: { userId: assignedTo } } },
      ];
    }
  }

  if (teamId) baseWhere.teamId = teamId;
  if (status) baseWhere.status = status;
  if (priority) baseWhere.priority = priority;
  if (categoryId) baseWhere.categoryId = categoryId;

  if (!isManagerOrAbove(actor.role)) {
    const accessibleTeamIds = await getHierarchicalTeamIds(actor);
    const accessFilter = {
      OR: [
        { teamId: { in: accessibleTeamIds } },
        { assignedToId: actor.id },
        { collaborators: { some: { userId: actor.id } } },
      ],
    };
    baseWhere.AND = [
      ...(Array.isArray(baseWhere.AND) ? baseWhere.AND : baseWhere.AND ? [baseWhere.AND] : []),
      accessFilter,
    ];
  } else if (!teamId && !assignedTo && !trackedOnly) {
    if (actor.role !== 'SUPER_ADMIN') {
      const accessibleTeamIds = await getHierarchicalTeamIds(actor);
      baseWhere.OR = [
        { teamId: { in: accessibleTeamIds } },
        { assignedToId: actor.id },
        { collaborators: { some: { userId: actor.id } } },
      ];
    }
  }

  try {
    if (dueDateFrom || dueDateTo) {
      baseWhere.dueDate = {};
      if (dueDateFrom) {
        const parsedFrom = new Date(dueDateFrom);
        if (!isNaN(parsedFrom.getTime())) {
          baseWhere.dueDate.gte = parsedFrom;
        }
      }
      if (dueDateTo) {
        const parsedTo = new Date(dueDateTo);
        if (!isNaN(parsedTo.getTime())) {
          baseWhere.dueDate.lte = parsedTo;
        }
      }
    } else if (date === 'today') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      baseWhere.dueDate = {
        gte: startOfToday,
        lte: endOfToday,
      };
    }

    const where = applyTenantFilter(actor, baseWhere);

    const tasks = await db.task.findMany({
      where,
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true, profileImage: true },
        },
        notifyUser: {
          select: { id: true, name: true, email: true, profileImage: true },
        },
        team: {
          select: {
            id: true,
            name: true,
            members: {
              where: { isLeader: true },
              select: { userId: true },
            },
          },
        },
        category: {
          select: { id: true, name: true },
        },
        process: {
          select: { id: true, name: true },
        },
        blockedBy: {
          select: {
            id: true,
            dependsOnId: true,
            dependsOn: {
              select: {
                id: true,
                title: true,
                status: true,
                isConfidential: true,
                assignedToId: true,
                team: {
                  select: {
                    id: true,
                    members: {
                      where: { isLeader: true },
                      select: { userId: true },
                    },
                  },
                },
              },
            },
          },
        },
        blocking: {
          select: {
            id: true,
            taskId: true,
            task: {
              select: {
                id: true,
                title: true,
                status: true,
                isConfidential: true,
                assignedToId: true,
                team: {
                  select: {
                    id: true,
                    members: {
                      where: { isLeader: true },
                      select: { userId: true },
                    },
                  },
                },
              },
            },
          },
        },
        collaborators: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                profileImage: true,
                role: true,
                teams: {
                  where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
                  include: {
                    team: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        requiredSkills: {
          include: {
            skill: true,
          },
        },
      },
      orderBy: {
        dueDate: 'asc',
      },
    });

    if (actor.companyId && db.company?.findUnique) {
      const comp = await db.company.findUnique({
        where: { id: actor.companyId },
        select: { skillsEnabled: true },
      });
      if (comp && comp.skillsEnabled === false) {
        tasks.forEach((t: any) => {
          t.requiredSkills = [];
        });
      }
    }

    const maskedTasks = maskConfidentialTasks(tasks, actor);

    const includeProjected = searchParams.get('includeProjected') === 'true';
    if (includeProjected) {
      const activeRecurringTemplates = maskedTasks.filter(
        (t: any) => t.isRecurring && t.status !== 'COMPLETE'
      );
      if (activeRecurringTemplates.length > 0) {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const windowEnd = new Date(startOfToday);
        windowEnd.setDate(startOfToday.getDate() + 30);
        windowEnd.setHours(23, 59, 59, 999);

        const projection = calculateVirtualRecurringWorkload({
          templates: activeRecurringTemplates,
          existingTasks: maskedTasks,
          windowStart: startOfToday,
          windowEnd,
          excludeToday: true,
        });

        const templateMap = new Map(activeRecurringTemplates.map((t: any) => [t.id, t]));
        const seenIds = new Set(maskedTasks.map((t: any) => t.id));

        for (const [key, dayProjections] of Object.entries(projection.projectedTasksByDay)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
          for (const proj of dayProjections) {
            if (seenIds.has(proj.id)) continue;
            seenIds.add(proj.id);
            const sourceTask: any =
              templateMap.get(proj.realTaskId) ||
              templateMap.get(proj.recurringTemplateId) ||
              {};
            maskedTasks.push({
              ...proj,
              assignedTo: sourceTask.assignedTo || null,
              team: sourceTask.team || null,
              category: sourceTask.category || null,
            } as any);
          }
        }
      }
    }

    return NextResponse.json(maskedTasks);
  } catch (err: any) {
    console.error('Error fetching tasks:', err);
    return new NextResponse(err.message || 'Internal Server Error', { status: 500 });
  }
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      title,
      description,
      status,
      priority,
      estimatedHours,
      dueDate,
      assignedToId,
      teamId,
      categoryId,
      processId,
      isRecurring,
      recurrencePattern,
      isConfidential,
      notifyUserId,
      collaboratorIds,
      requiredSkillIds,
    } = body;

    // Validate required fields
    const finalEstimatedHours = estimatedHours !== undefined ? parseFloat(estimatedHours) : 0.5;
    if (!title || dueDate === undefined || !teamId) {
      return new NextResponse('Missing required fields', { status: 400 });
    }

    // Verify team exists and belongs to actor's company
    const team = await db.team.findUnique({
      where: { id: teamId },
    });
    if (!team || (actor.role !== 'SUPER_ADMIN' && team.companyId !== actor.companyId)) {
      return new NextResponse('Forbidden: Team does not belong to your company', { status: 403 });
    }

    // Verify actor has access to this team (same as team board visibility)
    const isActorManagement = isManagerOrAbove(actor.role);
    const isActorTeamMember = Boolean(
      await db.teamMember.findFirst({
        where: { teamId, userId: actor.id },
      })
    );
    if (!isActorManagement && !isActorTeamMember) {
      return new NextResponse('Forbidden: You do not have permission to view or assign tasks for this team', { status: 403 });
    }

    // Guard confidential task creation
    if (isConfidential) {
      if (!canSetConfidential(actor, { teamId }, true)) {
        return new NextResponse('Forbidden: You do not have permission to create confidential tasks', { status: 403 });
      }
    }

    let finalAssignedToId: string | null = null;
    if (assignedToId) {
      // Verify assignee exists
      const assignee = await db.user.findUnique({
        where: { id: assignedToId },
        include: {
          memberships: {
            where: { companyId: actor.companyId },
          },
        },
      });
      if (!assignee || (actor.role !== 'SUPER_ADMIN' && assignee.companyId !== actor.companyId && assignee.memberships.length === 0)) {
        return new NextResponse('Forbidden: Assignee does not belong to your company', { status: 403 });
      }

      // Verify assignee is a member of the selected team; if not, link them
      const isMemberOfTeam = await db.teamMember.findFirst({
        where: {
          teamId,
          userId: assignedToId,
        },
      });
      if (!isMemberOfTeam) {
        try {
          await db.teamMember.create({
            data: {
              teamId,
              userId: assignedToId,
            },
          });
        } catch {
          // ignore duplicate entry
        }
      }
      finalAssignedToId = assignedToId;
    }

    let validCollaboratorIds: string[] = [];
    if (Array.isArray(collaboratorIds) && collaboratorIds.length > 0) {
      for (const cId of collaboratorIds) {
        const cu = await db.user.findUnique({
          where: { id: cId },
          include: { memberships: { where: { companyId: actor.companyId } } },
        });
        if (cu && (actor.role === 'SUPER_ADMIN' || cu.companyId === actor.companyId || cu.memberships.length > 0)) {
          validCollaboratorIds.push(cId);
        }
      }
    }

    if (!finalAssignedToId && validCollaboratorIds.length > 0) {
      finalAssignedToId = validCollaboratorIds[0];
      const isMember = await db.teamMember.findFirst({
        where: { teamId, userId: finalAssignedToId },
      });
      if (!isMember) {
        try {
          await db.teamMember.create({
            data: { teamId, userId: finalAssignedToId },
          });
        } catch {}
      }
    }

    // Validate categoryId belongs to tenant
    if (categoryId) {
      const cat = await db.category.findUnique({ where: { id: categoryId } });
      if (!cat || (actor.role !== 'SUPER_ADMIN' && cat.companyId !== actor.companyId)) {
        return new NextResponse('Forbidden: Category does not belong to your company', { status: 403 });
      }
    }

    // Validate processId belongs to tenant
    if (processId) {
      const proc = await db.process.findUnique({ where: { id: processId } });
      if (!proc || (actor.role !== 'SUPER_ADMIN' && proc.companyId !== actor.companyId)) {
        return new NextResponse('Forbidden: Process does not belong to your company', { status: 403 });
      }
    }

    // Validate notifyUserId belongs to tenant
    if (notifyUserId) {
      const nu = await db.user.findUnique({
        where: { id: notifyUserId },
        include: { memberships: { where: { companyId: actor.companyId } } },
      });
      if (!nu || (actor.role !== 'SUPER_ADMIN' && nu.companyId !== actor.companyId && nu.memberships.length === 0)) {
        return new NextResponse('Forbidden: Notify user does not belong to your company', { status: 403 });
      }
    }

    let validSkillIds: string[] = [];
    if (Array.isArray(requiredSkillIds) && requiredSkillIds.length > 0) {
      const comp = await db.company.findUnique({
        where: { id: actor.companyId },
        select: { skillsEnabled: true },
      });
      if (comp && comp.skillsEnabled !== false) {
        const allowedSkills = await db.skill.findMany({
          where: {
            id: { in: requiredSkillIds },
            companyId: actor.companyId,
          },
          select: { id: true },
        });
        validSkillIds = allowedSkills.map((s) => s.id);
      }
    }

    const newTask = await db.task.create({
      data: {
        title,
        description: description || null,
        status: status || 'NOT_STARTED',
        priority: priority || 'MEDIUM',
        estimatedHours: finalEstimatedHours,
        dueDate: new Date(dueDate),
        companyId: actor.companyId,
        assignedToId: finalAssignedToId,
        createdById: actor.id,
        teamId,
        categoryId: categoryId || null,
        processId: processId || null,
        isRecurring: isRecurring !== undefined ? !!isRecurring : false,
        recurrencePattern: recurrencePattern || 'NONE',
        isConfidential: isConfidential !== undefined ? Boolean(isConfidential) : false,
        notifyUserId: notifyUserId || null,
        requiredSkills: validSkillIds.length > 0
          ? {
              create: validSkillIds.map((sId: string) => ({
                skill: { connect: { id: sId } },
              })),
            }
          : undefined,
      },
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true, profileImage: true },
        },
        notifyUser: {
          select: { id: true, name: true, email: true },
        },
        team: {
          select: { id: true, name: true },
        },
        category: {
          select: { id: true, name: true },
        },
        process: {
          select: { id: true, name: true },
        },
        requiredSkills: {
          include: {
            skill: true,
          },
        },
        collaborators: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                profileImage: true,
                teams: {
                  where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
                  include: {
                    team: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    let finalCollaborators = newTask.collaborators || [];
    // Create collaborator records only for multi-assignee collaborative tasks (> 1 collaborator)
    if (validCollaboratorIds.length > 0) {
      if (finalAssignedToId && !validCollaboratorIds.includes(finalAssignedToId)) {
        validCollaboratorIds.unshift(finalAssignedToId);
      }
    }

    if (validCollaboratorIds.length > 1) {
      for (const cId of validCollaboratorIds) {
        try {
          if (db.taskCollaborator?.create) {
            await db.taskCollaborator.create({
              data: {
                taskId: newTask.id,
                userId: cId,
                status: status || 'NOT_STARTED',
              },
            });
          }
        } catch {
          // ignore duplicate entry
        }
      }

      if (db.taskCollaborator?.findMany) {
        const collabs = await db.taskCollaborator.findMany({
          where: { taskId: newTask.id },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                profileImage: true,
                teams: {
                  where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
                  include: {
                    team: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        });
        if (collabs && collabs.length > 0) {
          finalCollaborators = collabs;
        }
      }

      if ((!finalCollaborators || finalCollaborators.length === 0) && db.task?.findUnique) {
        const refreshed = await db.task.findUnique({
          where: { id: newTask.id },
          include: {
            collaborators: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    profileImage: true,
                    teams: {
                      where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
                      include: {
                        team: { select: { id: true, name: true } },
                      },
                    },
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
        if (refreshed?.collaborators) {
          finalCollaborators = refreshed.collaborators;
        }
      }
    }

    // Create Audit Log
    await logAudit({
      taskId: newTask.id,
      userId: actor.id,
      action: 'TASK_CREATED',
      details: `Task created: "${newTask.title}"`,
    });

    // If task is unallocated, notify all team leaders
    if (!finalAssignedToId) {
      try {
        const teamLeaders = await db.teamMember.findMany({
          where: { teamId: team.id, isLeader: true },
          select: { userId: true },
        });
        for (const leader of teamLeaders) {
          await db.notification.create({
            data: {
              userId: leader.userId,
              type: 'UNALLOCATED_TASK',
              message: `New unallocated task "${newTask.title}" submitted for team "${team.name}".`,
              relatedTaskId: newTask.id,
              relatedTeamId: team.id,
              companyId: team.companyId,
            },
          }).catch(() => null);
        }
      } catch (notifErr) {
        console.error('Error dispatching unallocated task notification:', notifErr);
      }
    }

    return NextResponse.json({ ...newTask, collaborators: finalCollaborators }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating task:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
