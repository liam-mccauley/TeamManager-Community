import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter } from '@/lib/auth-helpers';
import {
  computeTaskReportMetrics,
  computePersonSummaries,
  generateProductivityExcelBuffer,
  ProductivityReportData,
} from '@/lib/reports';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const startDate = searchParams.get('startDate');
  const endDate = searchParams.get('endDate');
  const teamId = searchParams.get('teamId');
  const userId = searchParams.get('userId');
  const format = searchParams.get('format');

  // Compute date boundaries defensively
  let start = new Date(Date.now() - 30 * 86400000);
  if (startDate) {
    const parsed = new Date(startDate);
    if (!isNaN(parsed.getTime())) {
      start = parsed;
    }
  }
  start.setHours(0, 0, 0, 0);

  let end = new Date();
  if (endDate) {
    const parsed = new Date(endDate);
    if (!isNaN(parsed.getTime())) {
      end = parsed;
    }
  }
  end.setHours(23, 59, 59, 999);

  // Build query filter
  let baseWhere: any = {
    dueDate: {
      gte: start,
      lte: end,
    },
  };

  // RBAC Scoping:
  // 1. Regular USER (non-leader): sees only their own productivity
  // 2. TEAM LEADER (role USER with led teams): sees productivity scoped to their led teams
  // 3. MANAGER, COMPANY_ADMIN, SUPER_ADMIN: sees company-wide productivity
  const isManagement = actor.role === 'SUPER_ADMIN' || actor.role === 'COMPANY_ADMIN' || actor.role === 'MANAGER';
  const isTeamLeader = Boolean(actor.isTeamLeader && actor.ledTeamIds && actor.ledTeamIds.length > 0);

  if (!isManagement) {
    if (isTeamLeader) {
      if (teamId && actor.ledTeamIds?.includes(teamId)) {
        baseWhere.teamId = teamId;
      } else {
        baseWhere.teamId = { in: actor.ledTeamIds };
      }
      if (userId) {
        baseWhere.assignedToId = userId;
      }
    } else {
      // Standard USER: strictly own tasks
      baseWhere.assignedToId = actor.id;
    }
  } else {
    // Managers & Admins can filter by any team or user across company
    if (userId) {
      baseWhere.assignedToId = userId;
    }
    if (teamId) {
      baseWhere.teamId = teamId;
    }
  }

  const where = applyTenantFilter(actor, baseWhere);

  try {
    const tasks = await db.task.findMany({
      where,
      include: {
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
        category: { select: { id: true, name: true } },
        assignedTo: { select: { id: true, name: true, email: true, role: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        collaborators: { select: { userId: true } },
        auditLogs: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            action: true,
            details: true,
            createdAt: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: {
        dueDate: 'asc',
      },
    });

    const taskItems = computeTaskReportMetrics(tasks, actor);
    const personSummaries = computePersonSummaries(taskItems);

    // Compute top-level summary metrics
    const totalTasks = taskItems.length;
    const completedTasks = taskItems.filter((t) => t.status === 'COMPLETE').length;
    const completedLate = taskItems.filter((t) => t.status === 'COMPLETE' && t.isCompletedLate).length;
    const completedOnTime = completedTasks - completedLate;
    const onTimeRate = completedTasks > 0 ? Math.round((completedOnTime / completedTasks) * 100) : 0;
    const totalEstimatedHours = Math.round(taskItems.reduce((acc, t) => acc + (t.estimatedHours || 0), 0) * 10) / 10;
    const totalActualHours = Math.round(
      taskItems.reduce((acc, t) => acc + (t.actualHours || (t.status === 'COMPLETE' ? t.estimatedHours || 0 : 0)), 0) * 10
    ) / 10;

    // Stream Excel (.xlsx) file if requested
    if (format === 'xlsx') {
      const buffer = generateProductivityExcelBuffer(taskItems, personSummaries);
      const filename = `productivity-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}.xlsx`;

      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }

    const reportPayload: ProductivityReportData = {
      timeframe: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
      },
      overview: {
        totalTasks,
        completedTasks,
        completedOnTime,
        completedLate,
        onTimeRate,
        totalEstimatedHours,
        totalActualHours,
      },
      tasks: taskItems,
      persons: personSummaries,
    };

    return NextResponse.json(reportPayload);
  } catch (error: any) {
    console.error('Error generating productivity report:', error);
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
