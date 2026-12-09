import { getSessionUser } from '@/lib/auth-helpers';
import { db } from '@/lib/db';
import { ShieldCheck, Calendar, Activity, CheckSquare, AlertTriangle, Plus, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import CapacityProgressRing from '@/components/dashboard/CapacityProgressRing';
import WhatsNewSection from '@/components/dashboard/WhatsNewSection';
import { parseWhatsNewConfig, WhatsNewConfig } from '@/lib/whats-new';
import { formatDuration, formatHours } from '@/lib/duration';
import { calculateDailyShiftHours, calculateWeeklyAvailableHours } from '@/lib/workload';
import { calculateVirtualRecurringWorkload } from '@/lib/recurrence';
import { syncOverdueRollovers } from '@/lib/rollover';
import { redirect } from 'next/navigation';

export default async function DashboardPage() {
  const actor = await getSessionUser();

  if (!actor) {
    redirect('/login');
  }

  // Super Admin lands on Super Admin Control Plane unless they explicitly entered a company view
  if (actor.role === 'SUPER_ADMIN' && !actor.isEnteredCompany) {
    redirect('/super-admin');
  }

  const userId = actor.id;
  const userRole = actor.role || 'STAFF';

  // Fetch real stats and recent tasks
  let activeTaskCount = 0;
  let overdueCount = 0;
  let recentTasks: any[] = [];
  let availableHours = 40;
  let totalAllocatedHours = 0;
  let remainingHours = 40;
  let capacityPercent = 100;
  let whatsNewConfig: WhatsNewConfig = parseWhatsNewConfig(null);

  try {
    if (actor.companyId) {
      await syncOverdueRollovers({ companyId: actor.companyId }).catch(() => {});
    }

    const [user, whatsNewSetting] = await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: {
          hoursPerWeek: true,
          shiftStart: true,
          shiftEnd: true,
          workingDays: true,
          lunchMinutes: true,
          company: {
            select: {
              defaultLunchMinutes: true,
              isLunchPaid: true,
            },
          },
        },
      }),
      (db as any).platformSetting?.findUnique
        ? db.platformSetting.findUnique({ where: { key: 'whats_new' } }).catch(() => null)
        : typeof (db as any).$queryRawUnsafe === 'function'
        ? (db as any).$queryRawUnsafe('SELECT `value` FROM `PlatformSetting` WHERE `key` = ? LIMIT 1', 'whats_new')
            .then((rows: any) => ({ value: rows?.[0]?.value || null }))
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    if (whatsNewSetting?.value) {
      whatsNewConfig = parseWhatsNewConfig(whatsNewSetting.value);
    }

    const defaultLunch = user?.company?.defaultLunchMinutes ?? 60;
    const isLunchPaid = user?.company?.isLunchPaid ?? true;
    const memberLunch = user?.lunchMinutes ?? defaultLunch;

    const companyFilter = actor.companyId ? { companyId: actor.companyId } : {};

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
    const windowEnd = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);

    const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const todayDayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()];
    const todayDayKey = DAY_NAMES[now.getDay()];

    const isWorkingDay = (userWorkingDaysJson?: string | null, dayName?: string, dayIndex?: number): boolean => {
      if (userWorkingDaysJson) {
        try {
          const parsed = JSON.parse(userWorkingDaysJson);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.some((d: string) => d.toLowerCase() === (dayName || '').toLowerCase());
          }
        } catch {}
      }
      return dayIndex !== 0 && dayIndex !== 6;
    };

    const dailyShiftHours = calculateDailyShiftHours({
      shiftStart: user?.shiftStart,
      shiftEnd: user?.shiftEnd,
      lunchMinutes: memberLunch,
      companyDefaultLunchMinutes: defaultLunch,
      hoursPerWeek: user?.hoursPerWeek,
    });

    availableHours = isWorkingDay(user?.workingDays, todayDayName, now.getDay()) ? dailyShiftHours : 0;

    const [activeCount, overdueTaskCount, thisWeekTasks, recurringTemplates, tasks] = await Promise.all([
      db.task.count({
        where: {
          OR: [
            { assignedToId: userId },
            { collaborators: { some: { userId } } },
          ],
          ...companyFilter,
          status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'] },
        },
      }),
      db.task.count({
        where: {
          OR: [
            { assignedToId: userId },
            { collaborators: { some: { userId } } },
          ],
          ...companyFilter,
          status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'] },
          AND: [
            {
              OR: [
                { dueDate: { lt: now } },
                { isRollover: true },
              ],
            },
          ],
        },
      }),
      db.task.findMany({
        where: {
          OR: [
            { assignedToId: userId },
            { collaborators: { some: { userId } } },
          ],
          ...companyFilter,
          status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'] },
          dueDate: { gte: startOfToday, lt: windowEnd },
        },
        select: {
          id: true,
          estimatedHours: true,
          dueDate: true,
          status: true,
          recurringTemplateId: true,
          isRollover: true,
        },
      }),
      db.task.findMany({
        where: {
          OR: [
            { assignedToId: userId },
            { collaborators: { some: { userId } } },
          ],
          ...companyFilter,
          isRecurring: true,
          recurringTemplateId: null,
        },
        select: {
          id: true,
          title: true,
          estimatedHours: true,
          dueDate: true,
          isRecurring: true,
          recurrencePattern: true,
        },
      }),
      db.task.findMany({
        where: {
          OR: [
            { assignedToId: userId },
            { collaborators: { some: { userId } } },
          ],
          ...companyFilter,
          status: { in: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'] },
        },
        include: {
          assignedTo: { select: { name: true } },
          team: { select: { name: true } },
        },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
    ]);

    activeTaskCount = activeCount ?? 0;
    overdueCount = overdueTaskCount ?? 0;
    recentTasks = tasks || [];

    const virtualWorkload = calculateVirtualRecurringWorkload({
      templates: (recurringTemplates || []) as any,
      existingTasks: (thisWeekTasks || []) as any,
      windowStart: startOfToday,
      windowEnd,
    });

    const todayTasks = (thisWeekTasks || []).filter((t) => {
      const d = new Date(t.dueDate);
      return d >= startOfToday && d < startOfTomorrow;
    });

    const todayProjectHours = Math.round(todayTasks.reduce((acc, t) => acc + (t.estimatedHours || 0.5), 0) * 10) / 10;
    const todayRecurringHours = virtualWorkload.occurrencesByDay[todayDayKey] || 0;
    totalAllocatedHours = Math.round((todayProjectHours + todayRecurringHours) * 10) / 10;
    remainingHours = Math.max(0, Math.round((availableHours - totalAllocatedHours) * 10) / 10);
    capacityPercent = availableHours > 0 ? Math.round((remainingHours / availableHours) * 100) : 0;
  } catch (error) {
    console.error('Error loading dashboard data:', error);
  }

  return (
    <div className="space-y-8">
      {/* Welcome Hero Card */}
      <div className="flex flex-col gap-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-linear-to-tr from-white via-slate-50 to-indigo-50/50 dark:from-slate-900 dark:via-slate-900/90 dark:to-indigo-950/30 p-6 sm:p-8 shadow-md dark:shadow-xl transition-colors duration-150">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Welcome back, {actor.name || 'Team Member'}
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Logistics Operations Centre — Overview & Workload Summary
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <Link
                href="/tasks"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all"
              >
                <Plus className="h-4 w-4" />
                New Task
              </Link>
              <Link
                href="/calendar"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all shadow-xs"
              >
                <Calendar className="h-4 w-4" />
                Calendar
              </Link>
            </div>
            <div className="hidden lg:flex items-center pl-6 border-l border-slate-200/80 dark:border-slate-800">
              <CapacityProgressRing
                percentage={capacityPercent}
                size={76}
                strokeWidth={7}
                label="Capacity"
                subtitle={`${formatHours(remainingHours)} free`}
              />
            </div>
          </div>
        </div>

        {/* What's New Mini Changelog Section */}
        <WhatsNewSection config={whatsNewConfig} />
      </div>

      {/* Grid of Stats */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[
          {
            name: 'Active Tasks',
            value: activeTaskCount.toString(),
            icon: CheckSquare,
            color: 'text-indigo-600 dark:text-indigo-400',
            bg: 'bg-indigo-50 dark:bg-indigo-500/10',
          },
          {
            name: 'Hours Allocated',
            value: formatHours(totalAllocatedHours),
            icon: Calendar,
            color: 'text-emerald-600 dark:text-emerald-400',
            bg: 'bg-emerald-50 dark:bg-emerald-500/10',
          },
          {
            name: 'Remaining Capacity',
            value: `${formatHours(remainingHours)} (${capacityPercent}%)`,
            icon: Activity,
            color: capacityPercent < 20 ? 'text-red-500 dark:text-red-400' : 'text-amber-600 dark:text-amber-400',
            bg: capacityPercent < 20 ? 'bg-red-50 dark:bg-red-500/10' : 'bg-amber-50 dark:bg-amber-500/10',
          },
          {
            name: 'Overdue Alerts',
            value: overdueCount.toString(),
            icon: AlertTriangle,
            color: overdueCount > 0 ? 'text-red-500 dark:text-red-400' : 'text-purple-600 dark:text-purple-400',
            bg: overdueCount > 0 ? 'bg-red-50 dark:bg-red-500/10' : 'bg-purple-50 dark:bg-purple-500/10',
          },
        ].map((stat) => (
          <div
            key={stat.name}
            className="flex items-center gap-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/35 p-6 shadow-xs backdrop-blur-xs transition-all duration-300 hover:scale-[1.01] hover:border-slate-300 dark:hover:border-slate-700/80 hover:shadow-md"
          >
            <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${stat.bg} ${stat.color}`}>
              <stat.icon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{stat.name}</p>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      {/* Main Content Sections */}
      <div className="grid gap-8 lg:grid-cols-3">
        {/* Recent Tasks List */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 shadow-xs backdrop-blur-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Your Assigned Tasks</h2>
            <Link
              href="/tasks"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentTasks.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">No active tasks assigned to you.</p>
          ) : (
            <div className="space-y-3">
              {recentTasks.map((task) => {
                const isOverdue = task.dueDate ? new Date(task.dueDate) < new Date() : false;
                return (
                  <Link
                    key={task.id}
                    href={`/tasks/${task.id}`}
                    className={`flex items-center justify-between gap-4 rounded-xl border p-4 transition-all duration-200 hover:scale-[1.005] ${
                      isOverdue
                        ? 'border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 hover:border-red-300 dark:hover:border-red-800'
                        : 'border-slate-200 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">{task.title}</span>
                        {isOverdue && (
                          <span className="rounded bg-red-100 dark:bg-red-500/20 px-1.5 py-0.5 text-xxs font-bold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30">
                            OVERDUE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Due: {task.dueDate ? new Date(task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date'} • {formatDuration(task.estimatedHours ?? 0.5)} est.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <PriorityBadge priority={task.priority} />
                      <StatusBadge status={task.status} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Operations Sidebar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-6 shadow-xs backdrop-blur-xs space-y-6">
          <h2 className="text-base font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-4">
            Operations Shortcuts
          </h2>

          <div className="space-y-3">
            <Link
              href="/tasks"
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/30 dark:hover:bg-slate-900 hover:text-indigo-600 dark:hover:text-white transition-all"
            >
              <span>Task List & Kanban</span>
              <ArrowRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </Link>
            <Link
              href="/calendar"
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/30 dark:hover:bg-slate-900 hover:text-indigo-600 dark:hover:text-white transition-all"
            >
              <span>Shift Calendar & Timeline</span>
              <ArrowRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </Link>
            <Link
              href="/team"
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/30 dark:hover:bg-slate-900 hover:text-indigo-600 dark:hover:text-white transition-all"
            >
              <span>Team Workload & Capacity</span>
              <ArrowRight className="h-4 w-4 text-slate-400 dark:text-slate-500" />
            </Link>
            {(userRole === 'SUPER_ADMIN' || userRole === 'COMPANY_ADMIN') && (
              <Link
                href="/admin"
                className="flex items-center justify-between rounded-xl border border-purple-200 dark:border-purple-900/40 bg-purple-50/50 dark:bg-purple-950/20 p-3.5 text-sm font-medium text-purple-700 dark:text-purple-300 hover:border-purple-300 dark:hover:border-purple-500/50 hover:bg-purple-100/50 dark:hover:bg-purple-950/40 transition-all"
              >
                <span>System Administration</span>
                <ShieldCheck className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

