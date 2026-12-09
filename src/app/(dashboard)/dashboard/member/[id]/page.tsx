import React from 'react';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { getSessionUser, canManageUser, hasAccessToTenant } from '@/lib/auth-helpers';
import { getUserDailySchedule } from '@/lib/workload';
import { maskConfidentialTasks, maskConfidentialTask } from '@/lib/task-privacy';
import MemberDrillDownView from '@/components/dashboard/MemberDrillDownView';

export default async function ManagerMemberDrillDownPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const actor = await getSessionUser();

  if (!actor) {
    redirect('/login');
  }

  // Find target user
  const member = await db.user.findUnique({
    where: { id },
    include: {
      company: { select: { id: true, name: true } },
      teams: {
        where: actor.companyId ? { team: { companyId: actor.companyId } } : undefined,
        include: {
          team: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!member) {
    notFound();
  }

  // Tenant access verification
  if (!hasAccessToTenant(actor, member)) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-8 text-center space-y-2">
        <h2 className="text-lg font-bold text-red-700 dark:text-red-400">Access Restricted</h2>
        <p className="text-xs text-slate-500">You do not have permission to view members outside of your company or site scope.</p>
      </div>
    );
  }

  // Management / Self access verification
  const isSelf = actor.id === id;
  const canManage = await canManageUser(actor, id);
  if (!isSelf && !canManage) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/20 p-8 text-center space-y-2">
        <h2 className="text-lg font-bold text-red-700 dark:text-red-400">Access Restricted</h2>
        <p className="text-xs text-slate-500">You do not have permission to view this member&apos;s drill-down schedule.</p>
      </div>
    );
  }

  // Fetch active tasks for member
  const tasks = await db.task.findMany({
    where: {
      assignedToId: id,
      ...(actor.companyId ? { companyId: actor.companyId } : {}),
    },
    include: {
      team: {
        select: {
          id: true,
          name: true,
          members: {
            include: {
              user: {
                select: { id: true, name: true, email: true, role: true },
              },
            },
          },
        },
      },
      category: { select: { id: true, name: true } },
      process: { select: { id: true, name: true } },
    },
    orderBy: {
      dueDate: 'asc',
    },
  });

  // Fetch eligible assignees for reallocations (within same company)
  const eligibleAssignees = await db.user.findMany({
    where: {
      companyId: actor.companyId,
      isAuthorised: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      leaveStart: true,
      leaveEnd: true,
      leaveReason: true,
    },
    orderBy: {
      name: 'asc',
    },
  });

  // Calculate today's schedule
  let schedule = null;
  try {
    const rawSchedule = await getUserDailySchedule(id, new Date());
    schedule = {
      date: new Date().toISOString().split('T')[0],
      ...rawSchedule,
      tasks: (rawSchedule.tasks || []).map((item: any) => ({
        ...item,
        task: maskConfidentialTask(item.task, actor.id),
      })),
    };
  } catch (err) {
    console.error('Error fetching initial member schedule:', err);
  }

  return (
    <MemberDrillDownView
      member={{
        id: member.id,
        name: member.name,
        email: member.email,
        role: member.role,
        shiftStart: member.shiftStart || '09:00',
        shiftEnd: member.shiftEnd || '17:00',
        workingDays: member.workingDays || '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
        hoursPerWeek: member.hoursPerWeek || 40,
        profileImage: member.profileImage,
        company: member.company || undefined,
        teams: member.teams,
        leaveStart: member.leaveStart ? member.leaveStart.toISOString().split('T')[0] : null,
        leaveEnd: member.leaveEnd ? member.leaveEnd.toISOString().split('T')[0] : null,
        leaveReason: (isSelf || canManage) ? (member.leaveReason || null) : null,
      }}
      initialTasks={maskConfidentialTasks(tasks, actor.id)}
      eligibleAssignees={eligibleAssignees.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        role: a.role,
        leaveStart: a.leaveStart ? a.leaveStart.toISOString().split('T')[0] : null,
        leaveEnd: a.leaveEnd ? a.leaveEnd.toISOString().split('T')[0] : null,
        leaveReason: null,
      }))}
      initialSchedule={schedule}
    />
  );
}

