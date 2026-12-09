'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import TodayTaskCard, { TodayTask } from '@/components/tasks/TodayTaskCard';
import TaskCreateModal from '@/components/tasks/TaskCreateModal';
import Button from '@/components/ui/Button';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import UnifiedTimelineView from '@/components/tasks/UnifiedTimelineView';
import OverdueRolloverBanner from '@/components/tasks/OverdueRolloverBanner';
import TimelineTaskModal from '@/components/tasks/TimelineTaskModal';
import Toast from '@/components/ui/Toast';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import EmptyState from '@/components/ui/EmptyState';
import FilterPill from '@/components/ui/FilterPill';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Users,
  Search,
  Filter,
  Plus,
  RefreshCw,
  Layers,
  ArrowRight,
  TrendingUp,
  LayoutGrid,
  ListOrdered,
  Calendar,
} from 'lucide-react';
import Link from 'next/link';

export default function TodayPlanVsActualPage() {
  const [tasks, setTasks] = useState<TodayTask[]>([]);
  const [rolloverTasks, setRolloverTasks] = useState<TodayTask[]>([]);
  const [selectedModalTask, setSelectedModalTask] = useState<TodayTask | null>(null);
  const [teams, setTeams] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; variant?: 'success' | 'error' | 'info' } | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Filters
  const [selectedTeamId, setSelectedTeamId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL'); // ALL, OVERDUE, AT_RISK, INCOMPLETE, COMPLETED
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewLayout, setViewLayout] = useState<'grouped_by_team' | 'timeline'>('grouped_by_team');

  // Updating Task ID state for optimistic actions
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [rolledOverOrigins, setRolledOverOrigins] = useState<Record<string, string>>({});

  // Live System Clock State
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [mounted, setMounted] = useState(false);

  // Mark as mounted (client-side only) to prevent hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  // Auto-refresh the live clock every 30 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const loadData = async (isBackground = false) => {
    if (!isBackground) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      // Calculate local start of day and end of day in ISO string format
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);

      // Past 14 days for uncompleted rollover tasks
      const pastWindow = new Date(startOfDay.getTime() - 14 * 86400000);

      const query = new URLSearchParams({
        dueDateFrom: startOfDay.toISOString(),
        dueDateTo: endOfDay.toISOString(),
      });

      const rolloverQuery = new URLSearchParams({
        dueDateFrom: pastWindow.toISOString(),
        dueDateTo: startOfDay.toISOString(),
      });

      const [tasksRes, rolloverRes, teamsRes, catRes] = await Promise.all([
        api.get(`/api/tasks?${query.toString()}`),
        api.get(`/api/tasks?${rolloverQuery.toString()}`),
        api.get('/api/teams'),
        api.get('/api/categories'),
      ]);

      const activeRollovers = Array.isArray(rolloverRes)
        ? rolloverRes.filter((t: any) => t.status !== 'COMPLETE' && new Date(t.dueDate).getTime() < startOfDay.getTime())
        : [];

      const todayTasks = Array.isArray(tasksRes)
        ? tasksRes.filter((t: any) => new Date(t.dueDate).getTime() >= startOfDay.getTime())
        : [];

      setTasks(todayTasks);
      setRolloverTasks(activeRollovers);
      setTeams(Array.isArray(teamsRes) ? teamsRes : []);
      setCategories(Array.isArray(catRes) ? catRes : []);
    } catch (err: any) {
      console.error(err);
      setToastMessage({ text: err.message || 'Failed to load today\'s tasks', variant: 'error' });
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    api.get('/api/users/me').then(setCurrentUser).catch(() => {});
  }, []);

  const handleQuickStatusChange = async (taskId: string, newStatus: string) => {
    setUpdatingTaskId(taskId);
    try {
      await api.patch(`/api/tasks/${taskId}`, { status: newStatus });
      setToastMessage({
        text: `Task marked as ${newStatus.replace('_', ' ')}!`,
        variant: 'success',
      });
      // Refresh data to compute updated variance & completion stamps
      await loadData(true);
    } catch (err: any) {
      console.error(err);
      setToastMessage({ text: err.message || 'Failed to update task status', variant: 'error' });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleRescheduleToToday = async (taskId: string) => {
    setUpdatingTaskId(taskId);
    try {
      const targetTask = rolloverTasks.find((t) => t.id === taskId);
      const newDue = new Date();
      if (targetTask?.dueDate) {
        const orig = new Date(targetTask.dueDate);
        if (!isNaN(orig.getTime())) {
          newDue.setHours(orig.getHours(), orig.getMinutes(), orig.getSeconds(), orig.getMilliseconds());
          setRolledOverOrigins((prev) => ({ ...prev, [taskId]: orig.toISOString() }));
        }
      } else {
        newDue.setHours(newDue.getHours() + 2);
      }
      await api.patch(`/api/tasks/${taskId}`, { dueDate: newDue.toISOString() });
      setToastMessage({
        text: 'Rollover task moved to today’s timeline!',
        variant: 'success',
      });
      await loadData(true);
    } catch (err: any) {
      console.error(err);
      setToastMessage({ text: err.message || 'Failed to reschedule task', variant: 'error' });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleCompleteRollover = async (taskId: string) => {
    setUpdatingTaskId(taskId);
    try {
      await api.patch(`/api/tasks/${taskId}`, { status: 'COMPLETE' });
      setToastMessage({
        text: 'Rollover task marked as Complete!',
        variant: 'success',
      });
      await loadData(true);
    } catch (err: any) {
      console.error(err);
      setToastMessage({ text: err.message || 'Failed to complete task', variant: 'error' });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  // Filtered Tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      // Team filter
      if (selectedTeamId !== 'ALL' && t.team?.id !== selectedTeamId) {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = t.title.toLowerCase().includes(q);
        const matchesDesc = t.description?.toLowerCase().includes(q);
        const matchesAssignee =
          t.assignedTo?.name?.toLowerCase().includes(q) ||
          t.collaborators?.some((c: any) => c.user?.name?.toLowerCase().includes(q));
        const matchesCategory = t.category?.name?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesAssignee && !matchesCategory) {
          return false;
        }
      }

      // Execution state filter
      if (statusFilter !== 'ALL') {
        const isComplete = t.status === 'COMPLETE';
        const targetDate = new Date(t.dueDate);
        const diffMs = currentTime.getTime() - targetDate.getTime();
        const diffMins = Math.round(diffMs / 60000);

        if (statusFilter === 'OVERDUE') {
          return !isComplete && diffMins > 0;
        }
        if (statusFilter === 'AT_RISK') {
          return !isComplete && diffMins <= 0 && Math.abs(diffMins) <= 90;
        }
        if (statusFilter === 'INCOMPLETE') {
          return !isComplete;
        }
        if (statusFilter === 'COMPLETED') {
          return isComplete;
        }
      }

      return true;
    });
  }, [tasks, selectedTeamId, searchQuery, statusFilter, currentTime]);

  // Augment filtered tasks with rollover provenance if rescheduled in session or in DB
  const tasksWithProvenance = useMemo(() => {
    return filteredTasks.map((t) => ({
      ...t,
      rolledOverFrom:
        rolledOverOrigins[t.id] ||
        (t as any).rolledOverFrom ||
        ((t as any).originalDueDate ? new Date((t as any).originalDueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null),
      isRollover: Boolean((t as any).isRollover || (t as any).originalDueDate),
    }));
  }, [filteredTasks, rolledOverOrigins]);

  // Filtered Rollover Tasks from Previous Days
  const filteredRolloverTasks = useMemo(() => {
    return rolloverTasks.filter((t) => {
      if (selectedTeamId !== 'ALL' && t.team?.id !== selectedTeamId) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = t.title.toLowerCase().includes(q);
        const matchesDesc = t.description?.toLowerCase().includes(q);
        const matchesAssignee = t.assignedTo?.name?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesAssignee) return false;
      }
      return true;
    });
  }, [rolloverTasks, selectedTeamId, searchQuery]);

  // Team manager for selected modal task
  const selectedModalTeamManager = useMemo(() => {
    if (!selectedModalTask?.team?.id) return null;
    return teams.find((tm) => tm.id === selectedModalTask.team?.id)?.manager?.name || null;
  }, [selectedModalTask, teams]);

  // Operational Metrics Computation
  const metrics = useMemo(() => {
    const scopedTasks =
      selectedTeamId !== 'ALL'
        ? tasks.filter((t) => t.team?.id === selectedTeamId)
        : tasks;

    const total = scopedTasks.length;
    let completedOnTime = 0;
    let completedLate = 0;
    let overdue = 0;
    let atRisk = 0;
    let upcoming = 0;

    scopedTasks.forEach((t) => {
      const targetDate = new Date(t.dueDate);
      if (t.status === 'COMPLETE') {
        if (t.completedAt && new Date(t.completedAt) > targetDate) {
          completedLate++;
        } else {
          completedOnTime++;
        }
      } else {
        const diffMs = currentTime.getTime() - targetDate.getTime();
        const diffMins = Math.round(diffMs / 60000);

        if (diffMins > 0) {
          overdue++;
        } else if (Math.abs(diffMins) <= 90) {
          atRisk++;
        } else {
          upcoming++;
        }
      }
    });

    const totalCompleted = completedOnTime + completedLate;
    const completionRate = total > 0 ? Math.round((totalCompleted / total) * 100) : 0;
    const onTimeRate = totalCompleted > 0 ? Math.round((completedOnTime / totalCompleted) * 100) : 100;

    return {
      total,
      totalCompleted,
      completedOnTime,
      completedLate,
      overdue,
      atRisk,
      upcoming,
      completionRate,
      onTimeRate,
    };
  }, [tasks, selectedTeamId, currentTime]);

  // Tasks grouped by Team
  const teamGroupedTasks = useMemo(() => {
    const map = new Map<string, { team: any; tasks: TodayTask[] }>();

    // Initialise map with all known teams
    teams.forEach((tm) => {
      map.set(tm.id, { team: tm, tasks: [] });
    });

    // Also handle tasks with unassigned/null team
    map.set('UNASSIGNED_TEAM', { team: { id: 'UNASSIGNED_TEAM', name: 'General / No Team' }, tasks: [] });

    filteredTasks.forEach((t) => {
      const teamId = t.team?.id || 'UNASSIGNED_TEAM';
      if (map.has(teamId)) {
        map.get(teamId)!.tasks.push(t);
      } else {
        map.set(teamId, { team: t.team || { id: teamId, name: 'Other Team' }, tasks: [t] });
      }
    });

    // Sort tasks inside each team chronologically by dueDate
    map.forEach((group) => {
      group.tasks.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    });

    // Filter out teams with 0 tasks if a specific team filter is active or if general team has 0 tasks
    return Array.from(map.values()).filter((group) => {
      if (selectedTeamId !== 'ALL' && group.team.id !== selectedTeamId) return false;
      return group.tasks.length > 0;
    });
  }, [teams, filteredTasks, selectedTeamId]);

  // Sorted timeline tasks for unified timeline view
  const chronologicalTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [filteredTasks]);

  return (
    <div className="space-y-6 pb-12">
      {/* Hero Header Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-linear-to-tr from-white via-slate-50 to-indigo-50/50 dark:from-slate-900 dark:via-slate-900/90 dark:to-indigo-950/30 p-6 sm:p-8 shadow-xs dark:shadow-xl transition-colors duration-150">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 dark:bg-indigo-500/20 px-3 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
              <Clock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 animate-pulse" />
              Daily Operational Tracker
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400" suppressHydrationWarning>
              {mounted ? currentTime.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }) : ''}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-2">
            Today&apos;s Plan vs. Actual Execution
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Live real-time monitoring of today&apos;s scheduled tasks across all operational teams vs. planned target cut-offs.
          </p>
        </div>

        {/* Live Clock & Action Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex items-center justify-center gap-2 rounded-xl bg-white/90 dark:bg-slate-900/80 px-4 py-2.5 border border-slate-200 dark:border-slate-800 shadow-2xs text-center font-mono">
            <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">CLOCK:</span>
            <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400" suppressHydrationWarning>
              {mounted ? currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--'}
            </span>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => loadData(true)}
            isLoading={isRefreshing}
          >
            <RefreshCw className={`h-4 w-4 mr-1.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Sync
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Add Task
          </Button>
        </div>
      </div>

      {/* Plan vs Actual Metric HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Total Due Today */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Scheduled Today</p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{metrics.total}</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">100%</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Total day's volume</p>
        </div>

        {/* Completed On Time */}
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 shadow-xs">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Done On Time
          </p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400">{metrics.completedOnTime}</span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
              {metrics.total > 0 ? Math.round((metrics.completedOnTime / metrics.total) * 100) : 0}%
            </span>
          </div>
          <p className="text-[11px] text-emerald-600/90 dark:text-emerald-400/80 mt-1">Met target window</p>
        </div>

        {/* Completed Late */}
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 p-4 shadow-xs">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            Done Late
          </p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-black text-amber-700 dark:text-amber-400">{metrics.completedLate}</span>
            <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
              {metrics.total > 0 ? Math.round((metrics.completedLate / metrics.total) * 100) : 0}%
            </span>
          </div>
          <p className="text-[11px] text-amber-600/90 dark:text-amber-400/80 mt-1">Exceeded target time</p>
        </div>

        {/* Overdue / Missed Cut-offs */}
        <div className="rounded-2xl border border-red-300 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 p-4 shadow-xs">
          <p className="text-xs font-bold text-red-700 dark:text-red-400 uppercase tracking-wider flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400 animate-pulse" />
            Overdue
          </p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-black text-red-700 dark:text-red-400">{metrics.overdue}</span>
            <span className="text-xs font-extrabold text-red-700 dark:text-red-400">
              {metrics.total > 0 ? Math.round((metrics.overdue / metrics.total) * 100) : 0}%
            </span>
          </div>
          <p className="text-[11px] text-red-600 dark:text-red-400 mt-1 font-semibold">Missed target cut-off</p>
        </div>

        {/* At Risk (<90m remaining) */}
        <div className="rounded-2xl border border-orange-200 dark:border-orange-900/50 bg-orange-50/40 dark:bg-orange-950/20 p-4 shadow-xs">
          <p className="text-xs font-semibold text-orange-800 dark:text-orange-300 uppercase tracking-wider flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5 text-orange-600 dark:text-orange-400" />
            At Risk (&lt;90m)
          </p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-black text-orange-700 dark:text-orange-400">{metrics.atRisk}</span>
            <span className="text-xs font-bold text-orange-700 dark:text-orange-400">
              {metrics.total > 0 ? Math.round((metrics.atRisk / metrics.total) * 100) : 0}%
            </span>
          </div>
          <p className="text-[11px] text-orange-600/90 dark:text-orange-400/80 mt-1">Approaching cut-off</p>
        </div>

        {/* Upcoming / On Track */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">On Track</p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-2xl font-black text-slate-800 dark:text-slate-200">{metrics.upcoming}</span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {metrics.total > 0 ? Math.round((metrics.upcoming / metrics.total) * 100) : 0}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Scheduled for later</p>
        </div>
      </div>

      {/* Control Bar: Filters, Search & View Switcher */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 backdrop-blur-xs shadow-xs">
        {/* Left: Search & Selectors */}
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search today's tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>

          {/* Team Filter Pill */}
          <FilterPill
            label="Team"
            value={selectedTeamId === 'ALL' ? '' : selectedTeamId}
            options={[
              { label: 'All Teams', value: '' },
              ...teams.map((tm) => ({ label: tm.name, value: tm.id })),
            ]}
            onChange={(val) => setSelectedTeamId(val || 'ALL')}
            icon={<Users className="h-3.5 w-3.5" />}
          />

          {/* Execution State Filter Pill */}
          <FilterPill
            label="Status"
            value={statusFilter === 'ALL' ? '' : statusFilter}
            options={[
              { label: 'All Execution States', value: '' },
              { label: '🔴 Overdue Only', value: 'OVERDUE' },
              { label: '🟠 At Risk (<90m)', value: 'AT_RISK' },
              { label: '⏳ Incomplete Only', value: 'INCOMPLETE' },
              { label: '🟢 Completed', value: 'COMPLETED' },
            ]}
            onChange={(val) => setStatusFilter(val || 'ALL')}
            icon={<Clock className="h-3.5 w-3.5" />}
          />

          {/* Clear All Filters Button */}
          {(selectedTeamId !== 'ALL' || statusFilter !== 'ALL' || searchQuery.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSelectedTeamId('ALL');
                setStatusFilter('ALL');
                setSearchQuery('');
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors px-2 py-1"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Right: Layout Toggle */}
        <div className="flex items-center gap-1.5 self-end md:self-center border-t md:border-t-0 pt-2 md:pt-0 border-slate-100 dark:border-slate-800">
          <button
            onClick={() => setViewLayout('grouped_by_team')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              viewLayout === 'grouped_by_team'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Group by Team
          </button>
          <button
            onClick={() => setViewLayout('timeline')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              viewLayout === 'timeline'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Unified Timeline
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="flex justify-center py-24">
          <LoadingSpinner size="lg" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Overdue Rollovers Banner from Previous Days */}
          <OverdueRolloverBanner
            rolloverTasks={filteredRolloverTasks}
            onRescheduleToToday={handleRescheduleToToday}
            onCompleteTask={handleCompleteRollover}
            onSelectTask={setSelectedModalTask}
            updatingTaskId={updatingTaskId}
          />

          {filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-12 text-center shadow-xs">
              <EmptyState
                title="No tasks found for today"
                description={
                  searchQuery || selectedTeamId !== 'ALL' || statusFilter !== 'ALL'
                    ? 'Try adjusting your search or active filters.'
                    : 'No operations or tasks are scheduled for today across your teams.'
                }
                actionLabel="Create Today's Task"
                onAction={() => setIsCreateModalOpen(true)}
              />
            </div>
          ) : (
            <UnifiedTimelineView
              tasks={tasksWithProvenance}
              teams={teams}
              currentTime={currentTime}
              mode={viewLayout === 'grouped_by_team' ? 'grouped_by_team' : 'unified'}
              selectedTeamId={selectedTeamId}
            />
          )}
        </div>
      )}

      {/* Task Details Modal (for Rollover card clicks) */}
      <TimelineTaskModal
        task={selectedModalTask}
        isOpen={Boolean(selectedModalTask)}
        onClose={() => setSelectedModalTask(null)}
        teamManagerName={selectedModalTeamManager}
        currentTime={currentTime}
      />

      {/* Task Create Modal */}
      <TaskCreateModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={() => {
          setIsCreateModalOpen(false);
          setToastMessage({ text: 'Task created successfully!', variant: 'success' });
          loadData(true);
        }}
        currentUser={currentUser}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <Toast
          message={toastMessage.text}
          variant={toastMessage.variant || 'success'}
          onClose={() => setToastMessage(null)}
        />
      )}
    </div>
  );
}
