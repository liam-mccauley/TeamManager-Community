'use client';

import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import Card from '@/components/ui/Card';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import StatusBadge from '@/components/tasks/StatusBadge';
import Link from 'next/link';
import { formatHours, formatDurationDetailed } from '@/lib/duration';
import {
  Users,
  Shield,
  CheckSquare,
  AlertTriangle,
  Clock,
  ArrowLeft,
  ArrowRight,
  Crown,
  ChevronDown,
  ChevronUp,
  Activity,
  Layers,
  Search,
  Filter,
} from 'lucide-react';

export default function AdminOperationsPage() {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OVERDUE' | 'SUPPORT_REQUIRED'>('ALL');
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>({});

  const loadOperations = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/api/operations/teams');
      setData(res);
      // Expand all teams by default if few teams
      if (res?.teams) {
        const initialExpand: Record<string, boolean> = {};
        res.teams.forEach((t: any) => {
          initialExpand[t.id] = true;
        });
        setExpandedTeams(initialExpand);
      }
    } catch (err) {
      console.error('Failed to load team operations data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOperations();
  }, []);

  const toggleTeamExpand = (teamId: string) => {
    setExpandedTeams((prev) => ({
      ...prev,
      [teamId]: !prev[teamId],
    }));
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const summary = data?.summary || {
    totalTeams: 0,
    totalMembers: 0,
    totalTasks: 0,
    activeTasks: 0,
    overdueTasks: 0,
    supportRequiredTasks: 0,
    completedTasks: 0,
    totalAllocatedHours: 0,
    totalAvailableHours: 0,
  };

  const teams = data?.teams || [];

  // Filter teams based on search and status
  const filteredTeams = teams.filter((t: any) => {
    const matchesSearch =
      (t.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.manager?.name && t.manager.name.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (statusFilter === 'OVERDUE') {
      return (t.stats?.overdueCount || 0) > 0;
    }
    if (statusFilter === 'SUPPORT_REQUIRED') {
      return (t.stats?.supportRequired || 0) > 0;
    }

    return true;
  });

  const overallCapacityRate =
    (summary.totalAvailableHours || 0) > 0
      ? Math.round(((summary.totalAllocatedHours || 0) / summary.totalAvailableHours) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Admin Overview
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Activity className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            Operations Overview
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Top-level executive view of task completion, user workload, and team operations
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/teams"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-xs"
          >
            <Users className="h-4 w-4" />
            Manage Team Rosters
          </Link>
          <Link
            href="/tasks"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500 transition-all"
          >
            <CheckSquare className="h-4 w-4" />
            All Tasks Board
          </Link>
        </div>
      </div>

      {/* Top-Level KPI Summary Banner */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Teams</p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {summary.totalTeams} <span className="text-xs text-slate-400 dark:text-slate-500 font-normal">({summary.totalMembers} members)</span>
              </h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Tasks</p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {summary.activeTasks} <span className="text-xs text-slate-400 dark:text-slate-500 font-normal">/ {summary.totalTasks} total</span>
              </h3>
            </div>
          </div>
        </div>

        <div className={`rounded-2xl border p-5 backdrop-blur-xs transition-all shadow-xs ${
          summary.overdueTasks > 0
            ? 'border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-950/20 shadow-md shadow-red-950/20'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              summary.overdueTasks > 0 ? 'bg-red-100 dark:bg-red-500/20 text-red-600 dark:text-red-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overdue Tasks</p>
              <h3 className={`text-xl font-bold mt-0.5 ${summary.overdueTasks > 0 ? 'text-red-600 dark:text-red-400 font-extrabold' : 'text-slate-900 dark:text-white'}`}>
                {summary.overdueTasks}
              </h3>
            </div>
          </div>
        </div>

        <div className={`rounded-2xl border p-5 backdrop-blur-xs transition-all shadow-xs ${
          summary.supportRequiredTasks > 0
            ? 'border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/20'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              summary.supportRequiredTasks > 0 ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}>
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Needs Support</p>
              <h3 className={`text-xl font-bold mt-0.5 ${summary.supportRequiredTasks > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
                {summary.supportRequiredTasks}
              </h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 backdrop-blur-xs shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Allocated Workload</p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5" title={formatDurationDetailed(summary.totalAllocatedHours)}>
                {formatHours(summary.totalAllocatedHours)} <span className="text-xs text-slate-400 dark:text-slate-500 font-normal">({overallCapacityRate}%)</span>
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search teams or team managers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-hidden focus:border-indigo-500 shadow-xs"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={statusFilter === 'ALL' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setStatusFilter('ALL')}
          >
            All Teams ({teams.length})
          </Button>
          <Button
            variant={statusFilter === 'OVERDUE' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setStatusFilter('OVERDUE')}
            className={statusFilter === 'OVERDUE' ? 'bg-red-600 text-white' : 'text-red-500 dark:text-red-400 hover:border-red-500/30'}
          >
            Has Overdue ({teams.filter((t: any) => (t.stats?.overdueCount || 0) > 0).length})
          </Button>
          <Button
            variant={statusFilter === 'SUPPORT_REQUIRED' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setStatusFilter('SUPPORT_REQUIRED')}
            className={statusFilter === 'SUPPORT_REQUIRED' ? 'bg-amber-600 text-white' : 'text-amber-500 dark:text-amber-400 hover:border-amber-500/30'}
          >
            Needs Support ({teams.filter((t: any) => (t.stats?.supportRequired || 0) > 0).length})
          </Button>
        </div>
      </div>

      {/* Teams Operational Cards */}
      {filteredTeams.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/30 p-12 text-center shadow-xs">
          <Layers className="h-10 w-10 text-slate-400 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-300">No teams matching the filter</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Try searching for a different team or clearing the filter.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredTeams.map((team: any) => {
            const isExpanded = expandedTeams[team.id];
            const stats = team.stats || {};

            return (
              <div
                key={team.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 backdrop-blur-xs overflow-hidden shadow-xs dark:shadow-lg transition-all"
              >
                {/* Team Card Header */}
                <div className="p-6 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/50">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">{team.name}</h2>
                        {team.manager && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                            <Crown className="h-3 w-3" /> Manager: {team.manager.name}
                          </span>
                        )}
                        {(stats.overdueCount || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 dark:bg-red-500/10 px-2.5 py-0.5 text-xs font-bold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/30">
                            <AlertTriangle className="h-3 w-3" /> {stats.overdueCount} Overdue
                          </span>
                        )}
                        {(stats.supportRequired || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                            <Shield className="h-3 w-3" /> {stats.supportRequired} Support Req.
                          </span>
                        )}
                      </div>
                      <p
                        className="text-xs text-slate-500 dark:text-slate-400"
                        title={formatDurationDetailed(stats.activeEstimatedHours || 0)}
                      >
                        {team.memberCount || 0} Team Members • {formatHours(stats.activeEstimatedHours || 0)} Active Workload Allocated
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <Link
                        href={`/tasks?teamId=${team.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors py-1.5 px-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/20 hover:border-indigo-300 dark:hover:border-indigo-500/40 shadow-xs"
                      >
                        Team Tasks <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        onClick={() => toggleTeamExpand(team.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 py-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-all bg-white dark:bg-transparent shadow-xs"
                      >
                        {isExpanded ? (
                          <>
                            Hide Breakdown <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Show Breakdown <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Task Status Progress Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-5 mt-4 border-t border-slate-200 dark:border-slate-800/60">
                    <div className="space-y-1">
                      <span className="text-xxs uppercase font-semibold text-slate-500">Not Started</span>
                      <p className="text-base font-bold text-slate-800 dark:text-slate-200">{stats.notStarted || 0}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-xxs uppercase font-semibold text-blue-600 dark:text-blue-400">In Progress</span>
                      <p className="text-base font-bold text-blue-600 dark:text-blue-400">{stats.inProgress || 0}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-xxs uppercase font-semibold text-amber-600 dark:text-amber-400">Needs Support</span>
                      <p className="text-base font-bold text-amber-600 dark:text-amber-400">{stats.supportRequired || 0}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-xxs uppercase font-semibold text-emerald-600 dark:text-emerald-400">Completed</span>
                      <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">{stats.complete || 0}</p>
                    </div>
                    <div className="space-y-1 col-span-2 sm:col-span-1">
                      <span className="text-xxs uppercase font-semibold text-slate-500 dark:text-slate-400">Completion Rate</span>
                      <p className="text-base font-bold text-indigo-600 dark:text-indigo-400">{stats.completionRate || 0}%</p>
                    </div>
                  </div>

                  {/* Visual Completion Progress Bar */}
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden mt-3 flex">
                    {(stats.totalTasks || 0) > 0 && (
                      <>
                        <div
                          style={{ width: `${(stats.complete / stats.totalTasks) * 100}%` }}
                          className="bg-emerald-500 h-full"
                          title={`Completed: ${stats.complete}`}
                        />
                        <div
                          style={{ width: `${(stats.inProgress / stats.totalTasks) * 100}%` }}
                          className="bg-blue-500 h-full"
                          title={`In Progress: ${stats.inProgress}`}
                        />
                        <div
                          style={{ width: `${(stats.supportRequired / stats.totalTasks) * 100}%` }}
                          className="bg-amber-500 h-full"
                          title={`Support Required: ${stats.supportRequired}`}
                        />
                        <div
                          style={{ width: `${(stats.notStarted / stats.totalTasks) * 100}%` }}
                          className="bg-slate-300 dark:bg-slate-700 h-full"
                          title={`Not Started: ${stats.notStarted}`}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded Member & Task Details */}
                {isExpanded && (
                  <div className="p-6 grid gap-6 lg:grid-cols-2">
                    {/* Member Roster & Capacity */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Team Member Workloads ({(team.members || []).length})
                      </h3>
                      <div className="space-y-2.5">
                        {(team.members || []).map((member: any) => (
                          <div
                            key={member.id}
                            className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
                          >
                            <div className="flex items-center gap-3">
                              <Avatar name={member.name} size="sm" />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{member.name}</span>
                                  {member.isManager && (
                                    <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold flex items-center gap-0.5">
                                      <Crown className="h-2.5 w-2.5" /> Manager
                                    </span>
                                  )}
                                </div>
                                <p className="text-xxs text-slate-500">{member.email}</p>
                              </div>
                            </div>

                            <div className="text-right space-y-1">
                              <div className="flex items-center gap-2 justify-end">
                                <span
                                  className="text-xs font-bold text-slate-700 dark:text-slate-300"
                                  title={`Allocated: ${formatDurationDetailed(member.allocatedHours || 0)} of ${formatDurationDetailed(member.hoursPerWeek || 40)}`}
                                >
                                  {formatHours(member.allocatedHours || 0)} / {formatHours(member.hoursPerWeek || 40)}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${
                                    (member.utilisationPercent || 0) > 90
                                      ? 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/30'
                                      : (member.utilisationPercent || 0) > 70
                                      ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400'
                                      : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {member.utilisationPercent || 0}%
                                </span>
                              </div>
                              <p className="text-xxs text-slate-500">
                                {member.activeTaskCount || 0} active tasks
                                {(member.overdueCount || 0) > 0 && (
                                  <span className="text-red-600 dark:text-red-400 font-bold ml-1">({member.overdueCount} overdue)</span>
                                )}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Active Tasks In Progress */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Active Tasks ({(team.activeTasks || []).length})
                        </h3>
                        <Link
                          href={`/tasks?teamId=${team.id}`}
                          className="text-xxs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
                        >
                          View Board
                        </Link>
                      </div>

                      {(team.activeTasks || []).length === 0 ? (
                        <p className="text-xs text-slate-500 py-6 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-950/20">
                          All tasks completed for this team! 🎉
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                          {(team.activeTasks || []).slice(0, 6).map((task: any) => {
                            const isOverdue = task.dueDate ? new Date(task.dueDate) < new Date() : false;
                            return (
                              <Link
                                key={task.id}
                                href={`/tasks/${task.id}`}
                                className={`flex items-center justify-between p-3 rounded-xl border transition-all text-xs ${
                                  isOverdue
                                    ? 'border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 hover:border-red-300 dark:hover:border-red-800'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                                }`}
                              >
                                <div className="space-y-0.5 min-w-0 pr-2">
                                  <div className="flex items-center gap-1.5 truncate">
                                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{task.title}</span>
                                    {isOverdue && (
                                      <span className="text-[9px] font-bold text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-500/20 px-1 rounded">
                                        OVERDUE
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xxs text-slate-500">
                                    Assigned: {task.assignedTo?.name || 'Unassigned'} • Due {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'No due date'}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <PriorityBadge priority={task.priority} />
                                  <StatusBadge status={task.status} />
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
