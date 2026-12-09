/**
 * Single-task API: resolves real or projected recurring IDs, enforces
 * confidentiality and reassignment rules, and triggers JIT recurrence,
 * support alerts, and downstream unblocking on status changes.
 */
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, hasAccessToTenant, isManagerOrAbove } from '@/lib/auth-helpers';
import { logAudit } from '@/lib/audit';
import { maskConfidentialTask } from '@/lib/task-privacy';
import { canViewConfidential, canSetConfidential, canReassignTask } from '@/lib/task-permissions';
import { spawnNextRecurringInstance } from '@/lib/recurrence';
import { formatDuration } from '@/lib/duration';
import { updateCollaboratorStatus } from '@/lib/task-collaborators';

async function resolveRealTaskId(rawId: string): Promise<string> {
  const projectedMatch = rawId.match(
    /^projected-(.+)-(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i
  );
  if (!projectedMatch) return rawId;

  const templateId = projectedMatch[1];
  if (db.task?.findFirst) {
    try {
      const activeInstance = await db.task.findFirst({
        where: {
          OR: [
            { id: templateId, status: { not: 'COMPLETE' } },
            { recurringTemplateId: templateId, status: { not: 'COMPLETE' } },
          ],
        },
        select: { id: true },
      });
      if (activeInstance?.id) return activeInstance.id;
    } catch {}
  }
  return templateId;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: rawId } = await params;
  const id = await resolveRealTaskId(rawId);

  const task = await db.task.findUnique({
    where: { id },
    include: {
      team: true,
      category: true,
      process: true,
      assignedTo: true,
      createdBy: true,
      notifyUser: {
        select: { id: true, name: true, email: true },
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
  });

  if (!task) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  if (actor.companyId && db.company?.findUnique) {
    const comp = await db.company.findUnique({
      where: { id: actor.companyId },
      select: { skillsEnabled: true },
    });
    if (comp && comp.skillsEnabled === false) {
      (task as any).requiredSkills = [];
    }
  }

  const maskedTask = maskConfidentialTask(task, actor);

  let activeRecurringInstance = null;
  const isPartOfRecurringSeries = Boolean(
    task.isRecurring ||
    task.recurringTemplateId ||
    (task.recurrencePattern && task.recurrencePattern !== 'NONE')
  );

  if (isPartOfRecurringSeries && task.status === 'COMPLETE' && db.task?.findFirst) {
    const seriesRootId = task.recurringTemplateId || task.id;
    try {
      activeRecurringInstance = await db.task.findFirst({
        where: {
          companyId: task.companyId,
          id: { not: task.id },
          status: { not: 'COMPLETE' },
          OR: [
            { id: seriesRootId },
            { recurringTemplateId: seriesRootId },
          ],
        },
        orderBy: { dueDate: 'desc' },
        select: {
          id: true,
          title: true,
          dueDate: true,
          status: true,
        },
      });
    } catch {}
  }

  return NextResponse.json({
    ...maskedTask,
    activeRecurringInstance: activeRecurringInstance || null,
  });
}

export async function PATCH(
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
      team: true,
      category: true,
      process: true,
      assignedTo: true,
      notifyUser: true,
      collaborators: { select: { id: true, userId: true, status: true } },
    },
  });

  if (!task) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const data: any = {};
    const auditEntries: Array<{ action: string; details: string }> = [];

    // Guard confidential fields against unauthorised users
    if (task.isConfidential && !canViewConfidential(actor, task)) {
      if (body?.title !== undefined || body?.description !== undefined) {
        return new NextResponse('Forbidden: You do not have permission to view or edit confidential task details', { status: 403 });
      }
    }

    // 1. Title change
    if (body.title !== undefined && body.title.trim() !== '') {
      data.title = body.title.trim();
      if (body.title.trim() !== task.title) {
        auditEntries.push({
          action: 'TITLE_CHANGED',
          details: `Title updated from "${task.title}" to "${body.title.trim()}"`,
        });
      }
    }

    // 2. Description change
    if (body.description !== undefined) {
      data.description = body.description ? body.description.trim() : null;
      if (body.description !== task.description) {
        auditEntries.push({
          action: 'DESCRIPTION_CHANGED',
          details: 'Task description was updated',
        });
      }
    }

    // 3. Priority change
    if (body.priority !== undefined && body.priority !== task.priority) {
      data.priority = body.priority;
      auditEntries.push({
        action: 'PRIORITY_CHANGED',
        details: `Priority changed from ${task.priority} to ${body.priority}`,
      });
    }

    // 4. Status change
    const actorCollaborator = (task.collaborators || []).find((c: any) => c.userId === actor.id);
    const hasMultipleCollaborators = (task.collaborators?.length || 0) > 1;

    if (body.status !== undefined) {
      if (actorCollaborator && hasMultipleCollaborators) {
        // Individual collaborator updating status via regular interface
        const { overallStatus } = await updateCollaboratorStatus(id, actor.id, body.status, actor.id, db);
        if (overallStatus !== task.status) {
          data.status = overallStatus;
          if (overallStatus === 'COMPLETE') {
            data.completedAt = new Date();
          } else if (task.status === 'COMPLETE' && overallStatus !== 'COMPLETE') {
            data.completedAt = null;
          }
        }
      } else if (hasMultipleCollaborators && isManagerOrAbove(actor.role) && (body.status === 'COMPLETE' || body.status === 'NOT_STARTED')) {
        // Manager override on multi-collaborator task: update task and sync all collaborators
        data.status = body.status;
        data.completedAt = body.status === 'COMPLETE' ? new Date() : null;
        auditEntries.push({
          action: 'STATUS_CHANGED',
          details: `Manager override: Status changed from ${task.status} to ${body.status}`,
        });
        if (db.taskCollaborator?.updateMany) {
          await db.taskCollaborator.updateMany({
            where: { taskId: id },
            data: {
              status: body.status,
              completedAt: body.status === 'COMPLETE' ? new Date() : null,
            },
          });
        }
      } else if (body.status !== task.status) {
        data.status = body.status;
        if (body.status === 'COMPLETE') {
          data.completedAt = new Date();
        } else {
          data.completedAt = null;
        }
        auditEntries.push({
          action: 'STATUS_CHANGED',
          details: `Status changed from ${task.status} to ${body.status}`,
        });
        if (actorCollaborator && db.taskCollaborator?.updateMany) {
          await db.taskCollaborator.updateMany({
            where: { taskId: id, userId: actor.id },
            data: {
              status: body.status,
              completedAt: body.status === 'COMPLETE' ? new Date() : null,
            },
          });
        }
      }
    }

    // 5. Estimated Hours change
    if (body.estimatedHours !== undefined) {
      const parsedHours = parseFloat(body.estimatedHours) || 0.5;
      data.estimatedHours = parsedHours;
      if (parsedHours !== task.estimatedHours) {
        auditEntries.push({
          action: 'ESTIMATED_HOURS_CHANGED',
          details: `Estimated hours changed from ${formatDuration(task.estimatedHours)} to ${formatDuration(parsedHours)}`,
        });
      }
    }

    // 6. Due Date & Time change
    if (body.dueDate !== undefined) {
      const newDueDate = new Date(body.dueDate);
      data.dueDate = newDueDate;
      if (newDueDate.getTime() !== new Date(task.dueDate).getTime()) {
        auditEntries.push({
          action: 'DUE_DATE_CHANGED',
          details: `Due date changed from ${new Date(task.dueDate).toLocaleString()} to ${newDueDate.toLocaleString()}`,
        });
      }
    }

    // 7. Team Assignment change
    if (body.teamId !== undefined && body.teamId !== task.teamId) {
      if (!canReassignTask(actor, task, body.assignedToId !== undefined ? body.assignedToId : task.assignedToId)) {
        return new NextResponse('Forbidden: You do not have permission to change team assignment for this task', { status: 403 });
      }
      const newTeam = await db.team.findUnique({ where: { id: body.teamId } });
      if (!newTeam || !hasAccessToTenant(actor, newTeam)) {
        return new NextResponse('Forbidden: Team not in your company organisation', { status: 403 });
      }
      data.teamId = body.teamId;
      auditEntries.push({
        action: 'TEAM_CHANGED',
        details: `Team assignment changed from "${task.team?.name || 'None'}" to "${newTeam.name}"`,
      });

      // Synchronise root template team if this is an instance of a recurring series
      if (task.recurringTemplateId) {
        try {
          await db.task.update({
            where: { id: task.recurringTemplateId },
            data: {
              teamId: body.teamId,
            },
          });
        } catch (syncErr) {
          console.error(`Failed to synchronise root template teamId for ${task.recurringTemplateId}:`, syncErr);
        }
      }
    }

    // 8. Category change
    if (body.categoryId !== undefined && body.categoryId !== task.categoryId) {
      let newCatName = 'None';
      if (body.categoryId) {
        const cat = await db.category.findUnique({ where: { id: body.categoryId } });
        if (!cat || cat.companyId !== task.companyId) {
          return new NextResponse('Forbidden: Category does not belong to your company organisation', { status: 403 });
        }
        newCatName = cat.name;
      }
      data.categoryId = body.categoryId || null;
      auditEntries.push({
        action: 'CATEGORY_CHANGED',
        details: `Category changed from "${task.category?.name || 'None'}" to "${newCatName}"`,
      });
    }

    // 9. Process change
    if (body.processId !== undefined && body.processId !== task.processId) {
      let newProcName = 'None';
      if (body.processId) {
        const proc = await db.process.findUnique({ where: { id: body.processId } });
        if (!proc || proc.companyId !== task.companyId) {
          return new NextResponse('Forbidden: Process does not belong to your company organisation', { status: 403 });
        }
        newProcName = proc.name;
      }
      data.processId = body.processId || null;
      auditEntries.push({
        action: 'PROCESS_CHANGED',
        details: `Process changed from "${task.process?.name || 'None'}" to "${newProcName}"`,
      });
    }

    // 10. Assignee change (if updated here)
    if (body.assignedToId !== undefined && body.assignedToId !== task.assignedToId) {
      if (!canReassignTask(actor, task, body.assignedToId)) {
        return new NextResponse('Forbidden: You do not have permission to reassign this task', { status: 403 });
      }
      if (body.assignedToId) {
        const assignee = await db.user.findUnique({
          where: { id: body.assignedToId },
          include: {
            memberships: {
              select: { companyId: true },
            },
          },
        });
        if (!assignee || !hasAccessToTenant(actor, assignee)) {
          return new NextResponse('Forbidden: Assignee not in your company organisation', { status: 403 });
        }

        const targetTeamId = body.teamId !== undefined ? body.teamId : task.teamId;
        const targetTeam = await db.team.findUnique({ where: { id: targetTeamId } });
        const isMemberOfTeam = await db.teamMember.findFirst({
          where: { teamId: targetTeamId, userId: body.assignedToId },
        });

        if (!isMemberOfTeam) {
          if (targetTeam && hasAccessToTenant(actor, targetTeam)) {
            try {
              await db.teamMember.create({
                data: {
                  teamId: targetTeamId,
                  userId: body.assignedToId,
                },
              });
            } catch {}
          } else {
            return new NextResponse('Bad Request: Assignee is not a member of the selected team', { status: 400 });
          }
        }

        data.assignedToId = body.assignedToId;
        auditEntries.push({
          action: 'REASSIGNED',
          details: `Reassigned from ${task.assignedTo?.name || 'Unassigned'} to ${assignee.name}`,
        });

        // Notify new assignee
        await db.notification.create({
          data: {
            userId: body.assignedToId,
            type: 'TASK_REASSIGNED',
            message: `You have been assigned to task: ${data.title || task.title}`,
            relatedTaskId: task.id,
          },
        });
      } else {
        data.assignedToId = null;
        auditEntries.push({
          action: 'REASSIGNED',
          details: `Unassigned from ${task.assignedTo?.name || 'User'}`,
        });
      }

      // If this task is an instance of a recurring series, synchronise the root template
      if (task.recurringTemplateId) {
        try {
          await db.task.update({
            where: { id: task.recurringTemplateId },
            data: {
              assignedToId: body.assignedToId ? String(body.assignedToId) : null,
              ...(body.teamId !== undefined ? { teamId: String(body.teamId) } : {}),
            },
          });
        } catch (syncErr) {
          console.error(`Failed to synchronise root template assignee for ${task.recurringTemplateId}:`, syncErr);
        }
      }
    } else if (body.teamId !== undefined && body.teamId !== task.teamId && task.assignedToId) {
      // If team changed but assignedToId wasn't explicitly changed, ensure current assignee is also in new team
      const newTeam = await db.team.findUnique({ where: { id: body.teamId } });
      const isMemberOfNewTeam = await db.teamMember.findFirst({
        where: { teamId: body.teamId, userId: task.assignedToId },
      });

      if (!isMemberOfNewTeam) {
        if (newTeam && hasAccessToTenant(actor, newTeam)) {
          try {
            await db.teamMember.create({
              data: {
                teamId: body.teamId,
                userId: task.assignedToId,
              },
            });
          } catch {}
        } else {
          return new NextResponse('Bad Request: Current task assignee is not a member of the newly selected team. Please select an assignee from the new team.', { status: 400 });
        }
      }
    }

    // 11. Confidentiality toggle
    if (body.isConfidential !== undefined && body.isConfidential !== task.isConfidential) {
      if (!canSetConfidential(actor, task, Boolean(body.isConfidential))) {
        return new NextResponse('Forbidden: You do not have permission to change confidentiality on this task', { status: 403 });
      }
      data.isConfidential = Boolean(body.isConfidential);
      auditEntries.push({
        action: 'CONFIDENTIALITY_CHANGED',
        details: `Confidential flag updated to ${body.isConfidential}`,
      });
    }

    // 12. Status tracking recipient (notifyUserId)
    if (body.notifyUserId !== undefined) {
      const newNotifyUserId = body.notifyUserId ? String(body.notifyUserId) : null;
      if (newNotifyUserId && db.user?.findUnique) {
        const targetNotify = await db.user.findUnique({
          where: { id: newNotifyUserId },
          include: {
            memberships: { where: { companyId: task.companyId } },
          },
        });
        if (targetNotify && (targetNotify.companyId !== task.companyId && (targetNotify.memberships?.length || 0) === 0)) {
          return new NextResponse('Forbidden: Notify user does not belong to your company organisation', { status: 403 });
        }
      }
      if (newNotifyUserId !== task.notifyUserId) {
        data.notifyUserId = newNotifyUserId;
        auditEntries.push({
          action: 'NOTIFY_USER_CHANGED',
          details: newNotifyUserId ? `Status notifications recipient set to user ${newNotifyUserId}` : 'Status notifications recipient removed',
        });
      }
    }

    // Recurrence pattern / frequency
    if (body.recurrencePattern !== undefined) {
      const newPattern = String(body.recurrencePattern);
      if (newPattern !== task.recurrencePattern) {
        data.recurrencePattern = newPattern;
        data.isRecurring = newPattern !== 'NONE';
        auditEntries.push({
          action: 'RECURRENCE_PATTERN_CHANGED',
          details: `Repeat frequency updated from ${task.recurrencePattern || 'NONE'} to ${newPattern}`,
        });

        // If this task is an instance belonging to a recurring series,
        // synchronise the root template so future JIT instances adopt the new pattern
        if (task.recurringTemplateId) {
          try {
            await db.task.update({
              where: { id: task.recurringTemplateId },
              data: {
                recurrencePattern: newPattern,
                isRecurring: newPattern !== 'NONE',
              },
            });
          } catch (syncErr) {
            console.error(`Failed to synchronise root template ${task.recurringTemplateId}:`, syncErr);
          }
        }
      }
    }

    // Collaborators update
    let syncCollaborators = false;
    let validCollaboratorIds: string[] = [];
    if (body.collaboratorIds !== undefined) {
      syncCollaborators = true;
      if (Array.isArray(body.collaboratorIds)) {
        for (const cId of body.collaboratorIds) {
          const cu = await db.user.findUnique({
            where: { id: cId },
            include: { memberships: { where: { companyId: task.companyId } } },
          });
          if (cu && (cu.companyId === task.companyId || (cu.memberships?.length || 0) > 0)) {
            validCollaboratorIds.push(cId);
          }
        }
      }

      // If currently unallocated and collaboratorIds are provided, promote first collaborator as assignedToId
      const finalAssigned = data.assignedToId !== undefined ? data.assignedToId : task.assignedToId;
      if (!finalAssigned && validCollaboratorIds.length > 0) {
        data.assignedToId = validCollaboratorIds[0];
        auditEntries.push({
          action: 'REASSIGNED',
          details: `Allocated to ${validCollaboratorIds[0]} via collaborator assignment`,
        });
      }
    }

    // Update the task in DB
    const updatedTask = await db.task.update({
      where: { id },
      data,
      include: {
        team: true,
        category: true,
        process: true,
        assignedTo: true,
        createdBy: true,
        notifyUser: {
          select: { id: true, name: true, email: true },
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
    });

    if (body.requiredSkillIds !== undefined && Array.isArray(body.requiredSkillIds)) {
      await db.taskSkill.deleteMany({
        where: { taskId: id },
      });
      const comp = await db.company.findUnique({
        where: { id: task.companyId },
        select: { skillsEnabled: true },
      });
      const isSkillsEnabled = comp ? comp.skillsEnabled !== false : true;
      if (isSkillsEnabled && body.requiredSkillIds.length > 0) {
        const validSkills = await db.skill.findMany({
          where: {
            id: { in: body.requiredSkillIds },
            companyId: task.companyId,
          },
          select: { id: true },
        });
        if (validSkills.length > 0) {
          await db.taskSkill.createMany({
            data: validSkills.map((s) => ({
              taskId: id,
              skillId: s.id,
            })),
            skipDuplicates: true,
          });
        }
      }
      updatedTask.requiredSkills = isSkillsEnabled
        ? await db.taskSkill.findMany({
            where: { taskId: id },
            include: {
              skill: true,
            },
          })
        : [];
    }

    if (syncCollaborators) {
      const existingCollaborators = await db.taskCollaborator.findMany({
        where: { taskId: id },
      });

      // If validCollaboratorIds has <= 1 member, this task is not collaborative: prune all collaborator records
      if (validCollaboratorIds.length <= 1) {
        for (const rem of existingCollaborators) {
          await db.taskCollaborator.delete({
            where: { id: rem.id },
          });
          await logAudit({
            taskId: id,
            userId: actor.id,
            action: 'COLLABORATOR_REMOVED',
            details: JSON.stringify({ userId: rem.userId, removedByName: actor.name }),
          });
        }
        updatedTask.collaborators = [];
      } else {
        const existingUserIds = existingCollaborators.map((c: any) => c.userId);

        // Remove collaborators not in validCollaboratorIds
        const toRemove = existingCollaborators.filter((c: any) => !validCollaboratorIds.includes(c.userId));
        for (const rem of toRemove) {
          await db.taskCollaborator.delete({
            where: { id: rem.id },
          });
          await logAudit({
            taskId: id,
            userId: actor.id,
            action: 'COLLABORATOR_REMOVED',
            details: JSON.stringify({ userId: rem.userId, removedByName: actor.name }),
          });
        }

        // Add newly added collaborators
        const toAdd = validCollaboratorIds.filter((uid) => !existingUserIds.includes(uid));
        for (const addUserId of toAdd) {
          await db.taskCollaborator.create({
            data: {
              taskId: id,
              userId: addUserId,
              status: 'NOT_STARTED',
            },
          });
          await logAudit({
            taskId: id,
            userId: actor.id,
            action: 'COLLABORATOR_ADDED',
            details: JSON.stringify({ userId: addUserId, addedByName: actor.name }),
          });
        }

        updatedTask.collaborators = await db.taskCollaborator.findMany({
          where: { taskId: id },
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
        });
      }
    }

    // Write all audit log entries
    for (const entry of auditEntries) {
      await logAudit({
        taskId: id,
        userId: actor.id,
        action: entry.action,
        details: entry.details,
      });
    }

    // Status tracking notification (mask title if confidential)
    const effectiveNotifyUserId = data.notifyUserId !== undefined ? data.notifyUserId : task.notifyUserId;
    if (data.status && data.status !== task.status && effectiveNotifyUserId && effectiveNotifyUserId !== actor.id) {
      try {
        const statusLabels: Record<string, string> = {
          NOT_STARTED: 'Not Started',
          IN_PROGRESS: 'In Progress',
          SUPPORT_REQUIRED: 'Support Required',
          COMPLETE: 'Completed',
        };
        const formattedStatus = statusLabels[data.status] || data.status;
        const actorName = actor.name || actor.email || 'A team member';
        const statusTaskTitle = updatedTask.isConfidential ? 'Confidential Task' : updatedTask.title;

        await db.notification.create({
          data: {
            userId: effectiveNotifyUserId,
            type: 'TASK_STATUS_UPDATED',
            message: `Task "${statusTaskTitle}" status changed to ${formattedStatus} by ${actorName}.`,
            relatedTaskId: updatedTask.id,
            relatedTeamId: updatedTask.teamId,
          },
        });
      } catch (notifErr) {
        console.error('Failed to dispatch task status tracking notification:', notifErr);
      }
    }

    // Automated team channel alert and manager escalation for SUPPORT_REQUIRED tasks
    if (data.status === 'SUPPORT_REQUIRED' && task.status !== 'SUPPORT_REQUIRED') {
      try {
        const priorityFormatted = updatedTask.priority || 'MEDIUM';
        const assigneeName = updatedTask.assignedTo?.name || 'Unassigned';
        const dueFormatted = new Date(updatedTask.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' });
        const actorName = actor.name || actor.email;
        const alertTaskTitle = updatedTask.isConfidential ? 'Confidential Task' : updatedTask.title;

        // Structured tag prefix containing clean metadata for the UI card parser, with fallback markdown
        const alertContent = `[SUPPORT_ALERT:${updatedTask.id}|${priorityFormatted}|${alertTaskTitle}|${assigneeName}|${dueFormatted}|${actorName}] ` +
          `🚨 Support requested on task "${alertTaskTitle}" (${priorityFormatted} Priority) assigned to ${assigneeName}. Flagged by ${actorName}.`;

        // 1. Post to team channel
        await db.teamMessage.create({
          data: {
            teamId: updatedTask.teamId,
            userId: actor.id,
            content: alertContent,
          },
        });

        // 2. Fetch team leaders to notify if not the actor
        const teamLeaders = await db.teamMember.findMany({
          where: { teamId: updatedTask.teamId, isLeader: true },
          select: { userId: true },
        });

        for (const leader of teamLeaders) {
          if (leader.userId !== actor.id) {
            await db.notification.create({
              data: {
                userId: leader.userId,
                type: 'TASK_SUPPORT_REQUIRED',
                message: `Support required on task "${alertTaskTitle}" in your team.`,
                relatedTaskId: updatedTask.id,
                companyId: task.companyId,
              },
            }).catch(() => null);
          }
        }
      } catch (alertErr) {
        console.error('Failed to dispatch support required alert:', alertErr);
      }
    }

    // JIT Recurrence: If recurring task was marked COMPLETE, spawn single next instance idempotently
    if (data.status === 'COMPLETE' && updatedTask.isRecurring) {
      try {
        await spawnNextRecurringInstance(updatedTask, db);
      } catch (recurrenceErr) {
        console.error('Failed to spawn next recurring instance:', recurrenceErr);
      }
    }

    // Auto-unblocking downstream tasks when a prerequisite reaches COMPLETE
    if (data.status === 'COMPLETE' && task.status !== 'COMPLETE') {
      try {
        const downstreamDeps = await db.taskDependency.findMany({
          where: { dependsOnId: id },
          include: {
            task: {
              include: {
                blockedBy: {
                  include: {
                    dependsOn: {
                      select: { id: true, status: true },
                    },
                  },
                },
              },
            },
          },
        });

        if (Array.isArray(downstreamDeps)) {
          for (const dep of downstreamDeps) {
            const downstreamTask = dep.task;
            if (!downstreamTask) continue;

            const blockers = Array.isArray(downstreamTask.blockedBy)
              ? downstreamTask.blockedBy
              : [];

            const hasIncompletePrereq = blockers.some((b: any) => {
              const prereqId = b.dependsOn?.id;
              const prereqStatus = prereqId === id ? 'COMPLETE' : b.dependsOn?.status;
              return prereqStatus !== 'COMPLETE';
            });

            const unblockTaskTitle = downstreamTask.isConfidential ? 'Confidential Task' : downstreamTask.title;

            if (!hasIncompletePrereq && downstreamTask.assignedToId) {
              await db.notification.create({
                data: {
                  userId: downstreamTask.assignedToId,
                  type: 'TASK_UNBLOCKED',
                  message: `Task "${unblockTaskTitle}" is now unblocked and ready to work on! All prerequisite tasks have been completed.`,
                  relatedTaskId: downstreamTask.id,
                  relatedTeamId: downstreamTask.teamId,
                },
              });
            }
          }
        }
      } catch (unblockErr) {
        console.error('Failed to notify unblocked downstream tasks:', unblockErr);
      }
    }

    if (task.companyId && db.company?.findUnique) {
      const comp = await db.company.findUnique({
        where: { id: task.companyId },
        select: { skillsEnabled: true },
      });
      if (comp && comp.skillsEnabled === false) {
        (updatedTask as any).requiredSkills = [];
      }
    }

    return NextResponse.json(maskConfidentialTask(updatedTask, actor));
  } catch (error: any) {
    console.error('Error updating task:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { id: rawId } = await params;
  const id = await resolveRealTaskId(rawId);

  const task = await db.task.findUnique({
    where: { id },
    include: {
      team: true,
    },
  });

  if (!task) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Site & Tenant isolation
  if (!hasAccessToTenant(actor, { companyId: task.companyId, siteId: task.team?.siteId })) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // Permissions: Creator, Manager, Company Admin, or Super Admin
  const isCreator = task.createdById === actor.id;
  const isManagerOrAdmin =
    actor.role === 'SUPER_ADMIN' ||
    actor.role === 'COMPANY_ADMIN' ||
    actor.role === 'MANAGER' ||
    actor.role === 'ADMIN';

  if (!isCreator && !isManagerOrAdmin) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    let deleteMode = 'series';
    try {
      const { searchParams } = new URL(request.url);
      const requestedMode = searchParams.get('mode');
      if (requestedMode === 'occurrence' || requestedMode === 'single') {
        deleteMode = 'occurrence';
      }
    } catch {}

    const isRecurringTask = Boolean(
      task.isRecurring || task.recurringTemplateId || (task.recurrencePattern && task.recurrencePattern !== 'NONE')
    );

    if (isRecurringTask && deleteMode === 'occurrence') {
      const isRoot = !task.recurringTemplateId;
      const spawnedNext = await spawnNextRecurringInstance(task, db, {
        ignoreTaskId: task.id,
        promoteToRoot: isRoot,
      });

      if (isRoot && db.task.updateMany) {
        if (spawnedNext?.id) {
          await db.task.updateMany({
            where: {
              recurringTemplateId: task.id,
              id: { not: spawnedNext.id },
            },
            data: { recurringTemplateId: spawnedNext.id },
          });
        } else {
          await db.task.updateMany({
            where: { recurringTemplateId: task.id },
            data: {
              recurringTemplateId: null,
              isRecurring: false,
              recurrencePattern: 'NONE',
            },
          });
        }
      }

      await db.task.delete({
        where: { id: task.id },
      });

      return NextResponse.json(
        {
          success: true,
          message: 'Task occurrence deleted and advanced to next due date',
          nextTaskId: spawnedNext?.id || null,
        },
        { status: 200 }
      );
    }

    // Default ('series') or non-recurring task:
    // Terminate the entire recurring series so every projected recurring instance is removed
    const rootId = task.recurringTemplateId || task.id;
    const explicitSeriesConditions: any[] = [
      { id: rootId },
      { recurringTemplateId: rootId },
      { recurringTemplateId: task.id },
    ];
    const historyCleanupConditions: any[] = [...explicitSeriesConditions];
    if (isRecurringTask && task.title) {
      historyCleanupConditions.push({
        title: task.title,
        teamId: task.teamId,
        assignedToId: task.assignedToId,
        recurrencePattern: task.recurrencePattern,
        recurringTemplateId: null,
        status: 'COMPLETE',
        isRecurring: true,
      });
    }

    if (db.task.updateMany) {
      await db.task.updateMany({
        where: {
          companyId: task.companyId,
          OR: historyCleanupConditions,
        },
        data: {
          recurringTemplateId: null,
          isRecurring: false,
          recurrencePattern: 'NONE',
        },
      });
    }

    if (isRecurringTask && db.task.deleteMany) {
      await db.task.deleteMany({
        where: {
          companyId: task.companyId,
          id: { not: task.id },
          status: { not: 'COMPLETE' },
          OR: explicitSeriesConditions,
        },
      });
    }

    await db.task.delete({
      where: { id: task.id },
    });

    return NextResponse.json({ success: true, message: 'Task deleted' }, { status: 200 });
  } catch (error: any) {
    console.error('Error deleting task:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
