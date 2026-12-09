'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Select from '@/components/ui/Select';
import FilterPill from '@/components/ui/FilterPill';
import Input from '@/components/ui/Input';
import Avatar from '@/components/ui/Avatar';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  BarChart3,
  Calendar,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Users,
  Search,
  Filter,
  ArrowUpRight,
  Lock,
  UserCheck,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { formatDuration, formatHours, formatDurationDetailed } from '@/lib/duration';
import { TaskReportItem, PersonSummaryItem, ProductivityReportData } from '@/lib/reports';
import { useIsMobile } from '@/lib/useIsMobile';

type DatePreset = 'today' | 'week' | 'month' | 'last30' | 'lastMonth' | 'custom';

function getPresetDates(preset: DatePreset): { start: string; end: string } {
  const now = new Date();
  const end = now.toISOString().split('T')[0];

  if (preset === 'today') {
    return { start: end, end };
  }
  if (preset === 'week') {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const monday = new Date(d.setDate(diff));
    return { start: monday.toISOString().split('T')[0], end };
  }
  if (preset === 'month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: firstDay.toISOString().split('T')[0], end };
  }
  if (preset === 'lastMonth') {
    const firstDayPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastDayPrev = new Date(now.getFullYear(), now.getMonth(), 0);
    return {
      start: firstDayPrev.toISOString().split('T')[0],
      end: lastDayPrev.toISOString().split('T')[0],
    };
  }
  if (preset === 'last30') {
    const past = new Date(Date.now() - 30 * 86400000);
    return { start: past.toISOString().split('T')[0], end };
  }
  return { start: end, end };
}

export default function ReportsPage() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [teams, setTeams] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'tasks' | 'persons'>('tasks');
  const [preset, setPreset] = useState<DatePreset>('month');
  const isMobile = useIsMobile();

  const [startDate, setStartDate] = useState(() => getPresetDates('month').start);
  const [endDate, setEndDate] = useState(() => getPresetDates('month').end);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [reportData, setReportData] = useState<ProductivityReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Load initial user and team filters
  useEffect(() => {
    const loadInitialMeta = async () => {
      try {
        const [me, teamList] = await Promise.all([
          api.get('/api/users/me'),
          api.get('/api/teams'),
        ]);
        setCurrentUser(me);
        setTeams(teamList || []);
      } catch (err: any) {
        console.error('Failed to load user info:', err);
      }
    };
    loadInitialMeta();
  }, []);

  // 2. Fetch report data whenever filters change
  const fetchReport = async () => {
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (selectedTeamId) params.set('teamId', selectedTeamId);
      if (selectedUserId) params.set('userId', selectedUserId);

      const data = await api.get(`/api/reports/productivity?${params.toString()}`);
      setReportData(data);
    } catch (err: any) {
      console.error('Failed to fetch productivity report:', err);
      setError(err.message || 'Failed to load report data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchReport();
    }
  }, [startDate, endDate, selectedTeamId, selectedUserId, currentUser]);

  const handlePresetChange = (newPreset: DatePreset) => {
    setPreset(newPreset);
    if (newPreset !== 'custom') {
      const dates = getPresetDates(newPreset);
      setStartDate(dates.start);
      setEndDate(dates.end);
    }
  };

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (selectedTeamId) params.set('teamId', selectedTeamId);
      if (selectedUserId) params.set('userId', selectedUserId);
      params.set('format', 'xlsx');

      // Trigger file download
      window.location.href = `/api/reports/productivity?${params.toString()}`;
    } catch (err: any) {
      console.error('Export failed:', err);
      alert('Failed to download Excel report');
    } finally {
      setTimeout(() => setIsExporting(false), 1500);
    }
  };

  // Filter tasks locally by search query
  const filteredTasks = useMemo(() => {
    if (!reportData?.tasks) return [];
    if (!searchQuery.trim()) return reportData.tasks;
    const q = searchQuery.toLowerCase();
    return reportData.tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.assignedTo.toLowerCase().includes(q) ||
        t.team.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
    );
  }, [reportData?.tasks, searchQuery]);

  const isManagerOrAdmin =
    currentUser &&
    ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'MANAGER'].includes(currentUser.role);
  const isTeamLeader = Boolean(currentUser?.isTeamLeader && currentUser?.ledTeamIds?.length > 0);
  const showTeamFilter = Boolean(isManagerOrAdmin || isTeamLeader);

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 bg-linear-to-tr from-white via-slate-50 to-indigo-50/50 dark:from-slate-900 dark:via-slate-900/90 dark:to-indigo-950/30 p-6 sm:p-8 shadow-xs dark:shadow-xl transition-colors duration-150">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-xs font-bold">
            <BarChart3 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            {isManagerOrAdmin ? 'Team & Company Analytics' : isTeamLeader ? 'Team Analytics' : 'Personal Analytics'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isManagerOrAdmin || isTeamLeader ? 'Productivity Reporting Suite' : 'My Productivity Report'}
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm">
            {isManagerOrAdmin || isTeamLeader
              ? 'Analyse task execution timelines, on-time delivery rates, and team bandwidth with downloadable 2-tab Excel reports.'
              : 'Review your personal task completion metrics, on-time delivery percentages, and logged hours.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Button
            onClick={handleExportExcel}
            isLoading={isExporting}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md"
          >
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Download Excel (.xlsx)
          </Button>
        </div>
      </div>

      {/* Date Range & Scope Controls */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
              { id: 'last30', label: 'Last 30 Days' },
              { id: 'lastMonth', label: 'Last Month' },
              { id: 'custom', label: 'Custom' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => handlePresetChange(p.id as DatePreset)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  preset === p.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Calendar className="w-4 h-4 text-indigo-500" />
            <span suppressHydrationWarning>
              {mounted ? `${new Date(startDate).toLocaleDateString()} — ${new Date(endDate).toLocaleDateString()}` : `${startDate} — ${endDate}`}
            </span>
          </div>
        </div>

        {/* Filters Row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
          {preset === 'custom' && (
            <>
              <Input
                label="From Date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <Input
                label="To Date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </>
          )}

          {showTeamFilter && (
            <div className="flex flex-wrap items-center gap-2.5 sm:col-span-2 lg:col-span-4">
              <FilterPill
                label="Team"
                value={selectedTeamId}
                onChange={setSelectedTeamId}
                options={[
                  { label: isTeamLeader && !isManagerOrAdmin ? 'All My Led Teams' : 'All Company Teams', value: '' },
                  ...teams
                    .filter((t) => isManagerOrAdmin || (isTeamLeader && currentUser?.ledTeamIds?.includes(t.id)))
                    .map((t) => ({ label: t.name, value: t.id })),
                ]}
                icon={<Users className="h-3.5 w-3.5" />}
              />

              <FilterPill
                label="Employee"
                value={selectedUserId}
                onChange={setSelectedUserId}
                options={[
                  { label: 'All Team Members', value: '' },
                  ...(reportData?.persons || []).map((p) => ({
                    label: p.name,
                    value: p.userId,
                  })),
                ]}
                icon={<Users className="h-3.5 w-3.5" />}
              />

              {(selectedTeamId || selectedUserId) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTeamId('');
                    setSelectedUserId('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors px-2 py-1"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Top KPI Cards Grid */}
      {reportData && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5 space-y-2 border-l-4 border-l-indigo-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Total Tasks Assigned
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                {reportData.overview.totalTasks}
              </span>
              <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                {reportData.overview.completedTasks} completed
              </span>
            </div>
          </Card>

          <Card className="p-5 space-y-2 border-l-4 border-l-emerald-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              On-Time Delivery Rate
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                {reportData.overview.onTimeRate}%
              </span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {reportData.overview.completedOnTime} on-time
              </span>
            </div>
          </Card>

          <Card className="p-5 space-y-2 border-l-4 border-l-red-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Completed Late
            </span>
            <div className="flex items-baseline justify-between">
              <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                {reportData.overview.completedLate}
              </span>
              <span className="text-xs font-semibold text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                {reportData.overview.totalTasks > 0
                  ? Math.round((reportData.overview.completedLate / reportData.overview.totalTasks) * 100)
                  : 0}
                % of total
              </span>
            </div>
          </Card>

          <Card className="p-5 space-y-2 border-l-4 border-l-purple-500">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Allocated vs. Actual Time
            </span>
            <div className="flex items-baseline justify-between">
              <span
                className="text-2xl font-extrabold text-slate-900 dark:text-slate-100"
                title={formatDurationDetailed(reportData.overview.totalActualHours)}
              >
                {formatHours(reportData.overview.totalActualHours)}
              </span>
              <span
                className="text-xs font-semibold text-slate-500 dark:text-slate-400"
                title={formatDurationDetailed(reportData.overview.totalEstimatedHours)}
              >
                / {formatHours(reportData.overview.totalEstimatedHours)} estimated
              </span>
            </div>
          </Card>
        </div>
      )}

      {/* Dual Tab Switcher & Search Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <button
              onClick={() => setActiveTab('tasks')}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'tasks'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Tab 1: Task Led Productivity ({reportData?.tasks.length || 0})
            </button>

            <button
              onClick={() => setActiveTab('persons')}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                activeTab === 'persons'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Tab 2: Person Summary ({reportData?.persons.length || 0})
            </button>
          </div>

          {activeTab === 'tasks' && (
            <div className="relative max-w-xs w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search tasks in report..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}
        </div>

        {/* Loading Spinner */}
        {isLoading && (
          <div className="flex justify-center py-20">
            <LoadingSpinner size="lg" />
          </div>
        )}

        {/* Error State */}
        {!isLoading && error && (
          <div className="p-4 rounded-xl border border-red-300 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* TAB 1: TASK LED PRODUCTIVITY TABLE */}
        {!isLoading && !error && activeTab === 'tasks' && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
            {isMobile ? (
              /* Mobile Card List View (< 640px) */
              <div data-testid="mobile-reports-task-cards" className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredTasks.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  No tasks found matching the selected date range and filters.
                </div>
              ) : (
                filteredTasks.map((t) => (
                  <div
                    key={t.id}
                    className={`p-4 space-y-3 ${
                      t.isCompletedLate ? 'bg-red-50/30 dark:bg-red-950/10' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/tasks/${t.id}`}
                          className="hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5 leading-snug break-words"
                        >
                          {t.isConfidential && (
                            <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          )}
                          <span>{t.title}</span>
                        </Link>
                        <span className="text-xxs text-slate-400 block mt-0.5">
                          {t.team} • {t.category}
                        </span>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800/60">
                      <div className="flex items-center gap-2">
                        <Avatar name={t.assignedTo} size="xs" />
                        <span className="font-medium text-slate-700 dark:text-slate-300">{t.assignedTo}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold block">{new Date(t.dueDate).toLocaleDateString()}</span>
                        <span className="text-xxs text-slate-400 block">at {t.dueTime}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800/60">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400">Est: </span>
                        <span className="font-semibold">{formatDuration(t.estimatedHours)}</span>
                        <span className="text-slate-400 text-xxs ml-2">
                          Act: {t.actualHours !== null ? formatDuration(t.actualHours) : '—'}
                        </span>
                      </div>
                      <div>
                        {t.status === 'COMPLETE' ? (
                          t.isCompletedLate ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-300 dark:border-red-800">
                              <AlertTriangle className="w-3 h-3" />
                              LATE (+{t.durationVarianceMinutes}m)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              On Time
                            </span>
                          )
                        ) : t.isCompletedLate ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-300 dark:border-red-800">
                            OVERDUE
                          </span>
                        ) : (
                          <span className="text-xxs text-slate-400 italic">In Progress</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            ) : (
              /* Desktop Table View (>= 640px) */
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-3.5 px-4">Task Name</th>
                      <th className="py-3.5 px-4">Team / Category</th>
                      <th className="py-3.5 px-4">Assignee</th>
                      <th className="py-3.5 px-4">Status & Priority</th>
                      <th className="py-3.5 px-4">Due Date & Time</th>
                      <th className="py-3.5 px-4">Timeline (Start / Finish)</th>
                      <th className="py-3.5 px-4">Est / Actual</th>
                      <th className="py-3.5 px-4">Performance Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-600 dark:text-slate-300">
                    {filteredTasks.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          No tasks found matching the selected date range and filters.
                        </td>
                      </tr>
                    ) : (
                      filteredTasks.map((t) => (
                        <tr
                          key={t.id}
                          className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors ${
                            t.isCompletedLate ? 'bg-red-50/30 dark:bg-red-950/10' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100 max-w-[200px]">
                            <Link
                              href={`/tasks/${t.id}`}
                              className="hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1.5 truncate"
                            >
                              {t.isConfidential && (
                                <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              )}
                              <span className="truncate">{t.title}</span>
                            </Link>
                            <span className="text-xxs text-slate-400 font-normal block mt-0.5">
                              By {t.assignedBy} on {new Date(t.createdAt).toLocaleDateString()}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-semibold block text-slate-800 dark:text-slate-200">
                              {t.team}
                            </span>
                            <span className="text-xxs text-slate-400 block">{t.category}</span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <Avatar name={t.assignedTo} size="xs" />
                              <span className="font-medium truncate max-w-[120px]">
                                {t.assignedTo}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 space-y-1">
                            <StatusBadge status={t.status} />
                            <div>
                              <PriorityBadge priority={t.priority} />
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-semibold block">
                              {new Date(t.dueDate).toLocaleDateString()}
                            </span>
                            <span className="text-xxs text-slate-400 block">at {t.dueTime}</span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-xxs space-y-0.5">
                            <div>
                              <span className="text-slate-400">Start: </span>
                              {t.startedAt ? new Date(t.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                            </div>
                            <div>
                              <span className="text-slate-400">Done: </span>
                              {t.completedAt ? new Date(t.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Open'}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-semibold block">{formatDuration(t.estimatedHours)}</span>
                            <span className="text-xxs text-slate-400 block">
                              Act: {t.actualHours !== null ? formatDuration(t.actualHours) : '—'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {t.status === 'COMPLETE' ? (
                              t.isCompletedLate ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-300 dark:border-red-800">
                                  <AlertTriangle className="w-3 h-3" />
                                  LATE (+{t.durationVarianceMinutes}m)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" />
                                  On Time
                                </span>
                              )
                            ) : t.isCompletedLate ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border border-red-300 dark:border-red-800">
                                OVERDUE
                              </span>
                            ) : (
                              <span className="text-xxs text-slate-400 italic">In Progress</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PERSON SUMMARY TABLE */}
        {!isLoading && !error && activeTab === 'persons' && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
            {isMobile ? (
              /* Mobile Card List View (< 640px) */
              <div data-testid="mobile-reports-person-cards" className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {(reportData?.persons || []).length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  No employee summary records for this period.
                </div>
              ) : (
                (reportData?.persons || []).map((p) => (
                  <div key={p.userId} className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={p.name} size="sm" />
                        <div>
                          <span className="block font-bold text-sm text-slate-900 dark:text-slate-100">{p.name}</span>
                          <span className="text-xxs text-slate-400 block">{p.email}</span>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {p.totalTasks} Tasks
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs py-2 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="block text-xxs text-slate-400 uppercase font-semibold">On Time</span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400">{p.completedOnTime}</span>
                      </div>
                      <div>
                        <span className="block text-xxs text-slate-400 uppercase font-semibold">Late</span>
                        <span className={`font-extrabold ${p.completedLate > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'}`}>{p.completedLate}</span>
                      </div>
                      <div>
                        <span className="block text-xxs text-slate-400 uppercase font-semibold">Open</span>
                        <span className="font-extrabold text-amber-600 dark:text-amber-400">{p.openTasks}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-500 dark:text-slate-400">On-Time Rate</span>
                        <span className="font-bold">{p.onTimePercentage}%</span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            p.onTimePercentage >= 80 ? 'bg-emerald-500' : p.onTimePercentage >= 50 ? 'bg-amber-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(100, p.onTimePercentage)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xxs text-slate-400 pt-1">
                        <span>Est: {formatDuration(p.totalEstimatedHours)}</span>
                        <span>Act: {formatDuration(p.totalActualHours)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            ) : (
              /* Desktop Table View (>= 640px) */
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4">Employee</th>
                    <th className="py-3.5 px-4 text-center">Total Assigned</th>
                    <th className="py-3.5 px-4 text-center">Completed On Time</th>
                    <th className="py-3.5 px-4 text-center">Completed Late</th>
                    <th className="py-3.5 px-4 text-center">Still Open</th>
                    <th className="py-3.5 px-4">On-Time Delivery %</th>
                    <th className="py-3.5 px-4 text-right">Allocated vs Actual Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-600 dark:text-slate-300">
                  {(reportData?.persons || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        No employee summary records for this period.
                      </td>
                    </tr>
                  ) : (
                    (reportData?.persons || []).map((p) => (
                      <tr
                        key={p.userId}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={p.name} size="sm" />
                            <div>
                              <span className="block font-bold">{p.name}</span>
                              <span className="text-xxs text-slate-400 block">{p.email}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center font-bold text-slate-900 dark:text-slate-100">
                          {p.totalTasks}
                        </td>

                        <td className="py-3.5 px-4 text-center font-semibold text-emerald-600 dark:text-emerald-400">
                          {p.completedOnTime}
                        </td>

                        <td className="py-3.5 px-4 text-center font-semibold text-red-600 dark:text-red-400">
                          {p.completedLate}
                        </td>

                        <td className="py-3.5 px-4 text-center text-slate-500 dark:text-slate-400">
                          {p.openTasks}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="space-y-1 max-w-[140px]">
                            <div className="flex justify-between text-xxs font-bold">
                              <span>{p.onTimePercentage}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  p.onTimePercentage >= 80
                                    ? 'bg-emerald-500'
                                    : p.onTimePercentage >= 60
                                    ? 'bg-amber-500'
                                    : 'bg-red-500'
                                }`}
                                style={{ width: `${Math.min(100, p.onTimePercentage)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span
                            className="font-bold text-slate-900 dark:text-slate-100 block"
                            title={formatDurationDetailed(p.totalActualHours)}
                          >
                            {formatHours(p.totalActualHours)} actual
                          </span>
                          <span
                            className="text-xxs text-slate-400 block"
                            title={formatDurationDetailed(p.totalEstimatedHours)}
                          >
                            {formatHours(p.totalEstimatedHours)} estimated
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
