'use client';

import React, { useState, useEffect, useMemo } from 'react';
import TaskFilters, { FilterState } from '@/components/tasks/TaskFilters';
import FloatingBatchBar from '@/components/tasks/FloatingBatchBar';
import TaskCard from '@/components/tasks/TaskCard';
import TaskDrawer from '@/components/tasks/TaskDrawer';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import TaskQuickStatusMenu from '@/components/tasks/TaskQuickStatusMenu';
import TaskDependencyIndicator from '@/components/tasks/TaskDependencyIndicator';
import TaskCollaboratorIndicator from '@/components/tasks/TaskCollaboratorIndicator';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import EmptyState from '@/components/ui/EmptyState';
import Pagination from '@/components/ui/Pagination';
import Toast from '@/components/ui/Toast';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Plus, LayoutGrid, List as ListIcon, Calendar, Clock, CheckSquare, Eye, EyeOff, Pencil } from 'lucide-react';
import { formatDuration } from '@/lib/duration';
import { isDueInRange } from '@/lib/date-filters';
import { useIsMobile } from '@/lib/useIsMobile';
import { resolveTaskTargetId } from '@/lib/recurrence';

function useSafeRouter() {
  try {
    return useRouter();
  } catch {
    return { push: () => {} };
  }
}

function useSafeSearchParams() {
  try {
    const sp = useSearchParams();
    return sp || new URLSearchParams();
  } catch {
    return new URLSearchParams();
  }
}

export default function TasksPage() {
  const router = useSafeRouter();
  const searchParams = useSafeSearchParams();
  const initialTab = searchParams?.get('tab') === 'tracked' ? 'tracked' : 'assigned';
  const [activeTab, setActiveTab] = useState<'assigned' | 'tracked'>(initialTab);
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const isMobile = useIsMobile();

  // Load persisted viewMode from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('team_manager_tasks_view_mode') || localStorage.getItem('team_manager_view_mode');
      if (saved === 'list' || saved === 'board') {
        setViewMode(saved);
      }
    }
  }, []);

  const handleViewModeChange = (mode: 'list' | 'board') => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('team_manager_tasks_view_mode', mode);
      localStorage.setItem('team_manager_view_mode', mode);
    }
  };

  const [tasks, setTasks] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<any | null>(null);

  // Multi-select & Batch Update State
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [batchStatus, setBatchStatus] = useState<string>('');
  const [isBatchUpdating, setIsBatchUpdating] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; variant: 'success' | 'error' | 'info' } | null>(null);
  const [boardColumnLimits, setBoardColumnLimits] = useState<Record<string, number>>({});

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'all'>(20);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    statuses: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'],
    status: '',
    priority: '',
    categoryId: '',
    teamId: '',
    assignedTo: initialTab === 'tracked' ? '' : 'me',
    timeframe: 'ALL',
    dueDateFrom: '',
    dueDateTo: '',
  });

  // Sync tab with URL search parameter if changed externally
  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam === 'tracked' && activeTab !== 'tracked') {
      setActiveTab('tracked');
    } else if (tabParam !== 'tracked' && activeTab === 'tracked' && !tabParam) {
      setActiveTab('assigned');
    }
  }, [searchParams]);

  const handleTabChange = (newTab: 'assigned' | 'tracked') => {
    setActiveTab(newTab);
    const params = new URLSearchParams(searchParams ? searchParams.toString() : '');
    if (newTab === 'tracked') {
      params.set('tab', 'tracked');
      setFilters((prev) => ({ ...prev, assignedTo: '' }));
    } else {
      params.delete('tab');
      setFilters((prev) => ({ ...prev, assignedTo: 'me' }));
    }
    const query = params.toString();
    if (router?.push) {
      router.push(query ? `/tasks?${query}` : '/tasks');
    }
  };

  // Load current user profile
  useEffect(() => {
    const loadCurrentUser = async () => {
      try {
        const me = await api.get('/api/users/me');
        setCurrentUser(me);
      } catch (err) {
        console.error(err);
      }
    };
    loadCurrentUser();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (activeTab === 'tracked') {
        queryParams.set('trackedOnly', 'true');
        if (filters.assignedTo && filters.assignedTo !== 'me') {
          queryParams.set('assignedTo', filters.assignedTo);
        }
      } else {
        if (filters.assignedTo) queryParams.set('assignedTo', filters.assignedTo);
      }
      if (filters.status) queryParams.set('status', filters.status);
      if (filters.priority) queryParams.set('priority', filters.priority);
      if (filters.categoryId) queryParams.set('categoryId', filters.categoryId);
      if (filters.teamId) queryParams.set('teamId', filters.teamId);

      const url = `/api/tasks?${queryParams.toString()}`;
      const [tList, cList, tmList, uList] = await Promise.all([
        api.get(url),
        api.get('/api/categories'),
        api.get('/api/teams?hierarchical=true'),
        api.get('/api/users').catch(() => []),
      ]);

      setTasks(tList || []);
      setCategories(cList || []);
      setTeams(tmList || []);
      setUsers(uList || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStopTracking = async (taskId: string, taskTitle?: string) => {
    try {
      await api.patch(`/api/tasks/${taskId}`, { notifyUserId: null });
      setToastMessage({
        text: `Stopped tracking task${taskTitle ? `: ${taskTitle}` : ''}`,
        variant: 'success',
      });
      await loadData();
    } catch (err: any) {
      console.error('Failed to stop tracking task:', err);
      setToastMessage({
        text: 'Failed to stop tracking task. Please try again.',
        variant: 'error',
      });
    }
  };

  const handleToggleSelectTask = (taskId: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (paginatedTasks.length === 0) return;
    const allSelected = paginatedTasks.every((t) => selectedTaskIds.has(t.id));
    if (allSelected) {
      setSelectedTaskIds((prev) => {
        const next = new Set(prev);
        paginatedTasks.forEach((t) => next.delete(t.id));
        return next;
      });
    } else {
      setSelectedTaskIds((prev) => {
        const next = new Set(prev);
        paginatedTasks.forEach((t) => next.add(t.id));
        return next;
      });
    }
  };

  const handleApplyBatchStatus = async () => {
    if (!batchStatus || selectedTaskIds.size === 0 || isBatchUpdating) return;
    setIsBatchUpdating(true);
    const count = selectedTaskIds.size;
    const appliedStatus = batchStatus;
    try {
      await api.patch('/api/tasks/bulk-status', {
        taskIds: Array.from(selectedTaskIds),
        status: appliedStatus,
      });
      setSelectedTaskIds(new Set());
      setBatchStatus('');
      await loadData();
      setToastMessage({
        text: `Successfully updated ${count} task${count === 1 ? '' : 's'} to ${appliedStatus.replace(/_/g, ' ')}!`,
        variant: 'success',
      });
    } catch (err: any) {
      console.error('Failed to update tasks in bulk:', err);
      setToastMessage({
        text: 'Failed to update tasks in bulk. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsBatchUpdating(false);
    }
  };

  useEffect(() => {
    setCurrentPage(1);
    loadData();
  }, [activeTab, filters.status, filters.priority, filters.categoryId, filters.teamId, filters.assignedTo]);

  // Client-side search, status filter, and due date range filter
  const filteredTasks = tasks.filter((t) => {
    // Tasks where the current user is merely a status tracking notifier (notifyUserId)
    // belong strictly under "Tracked Tasks", never under "Assigned to Me" or self-assignee filters.
    const myId = currentUser?.id;
    if (myId && t.notifyUserId === myId && t.assignedToId !== myId && t.assignedTo?.id !== myId) {
      if (activeTab === 'assigned' || filters.assignedTo === 'me' || filters.assignedTo === myId) {
        return false;
      }
    }

    if (activeTab === 'tracked') {
      if (myId && t.notifyUserId !== myId) {
        return false;
      }
    }

    if (filters.statuses) {
      if (!filters.statuses.includes(t.status)) return false;
    } else if (filters.status) {
      if (t.status !== filters.status) return false;
    }

    if (!isDueInRange(t.dueDate, filters.timeframe || 'TODAY', filters.dueDateFrom, filters.dueDateTo, t.status)) {
      return false;
    }

    if (!filters.search) return true;
    const term = filters.search.toLowerCase();
    return (
      t.title.toLowerCase().includes(term) ||
      (t.description && t.description.toLowerCase().includes(term)) ||
      (t.team?.name && t.team.name.toLowerCase().includes(term)) ||
      (t.category?.name && t.category.name.toLowerCase().includes(term)) ||
      (t.assignedTo?.name && t.assignedTo.name.toLowerCase().includes(term)) ||
      t.collaborators?.some((c: any) => c.user?.name?.toLowerCase().includes(term))
    );
  });

  const paginatedTasks = pageSize === 'all'
    ? filteredTasks
    : filteredTasks.slice((currentPage - 1) * (pageSize as number), (currentPage - 1) * (pageSize as number) + (pageSize as number));

  const statuses = [
    { key: 'NOT_STARTED', title: 'Not Started', color: 'border-slate-800' },
    { key: 'IN_PROGRESS', title: 'In Progress', color: 'border-indigo-500/30' },
    { key: 'SUPPORT_REQUIRED', title: 'Support Required', color: 'border-amber-500/30' },
    { key: 'COMPLETE', title: 'Complete', color: 'border-emerald-500/30' },
  ];

  const visibleStatuses = statuses.filter((s) => {
    if (filters.statuses) {
      return filters.statuses.includes(s.key);
    }
    if (filters.status) {
      return s.key === filters.status;
    }
    return true;
  });

  const getGridColsClass = (count: number) => {
    switch (count) {
      case 1:
        return 'md:grid-cols-1';
      case 2:
        return 'md:grid-cols-2';
      case 3:
        return 'md:grid-cols-3';
      case 4:
      default:
        return 'md:grid-cols-2 lg:grid-cols-4';
    }
  };

  // Dynamically scope employee dropdown based on accessible teams and selected team
  const scopedUsers = useMemo(() => {
    const userMap = new Map<string, any>();

    // Determine relevant teams: if a team is selected, only that team; otherwise all accessible teams
    const relevantTeams = filters.teamId
      ? teams.filter((t) => t.id === filters.teamId)
      : teams;

    relevantTeams.forEach((t) => {
      if (Array.isArray(t.leaders)) {
        t.leaders.forEach((l: any) => userMap.set(l.id, l));
      } else if (t.manager) {
        userMap.set(t.manager.id, t.manager);
      }
      if (Array.isArray(t.members)) {
        t.members.forEach((m: any) => {
          if (m?.user) {
            userMap.set(m.user.id, m.user);
          }
        });
      }
    });

    // Also include currentUser if not already present
    if (currentUser && !userMap.has(currentUser.id)) {
      userMap.set(currentUser.id, currentUser);
    }

    return Array.from(userMap.values());
  }, [teams, filters.teamId, currentUser]);

  const handleFilterChange = (newFilters: FilterState) => {
    let updatedFilters = { ...newFilters };

    // Auto-reset assignee to All Assignees if team changes and selected assignee is not in new team
    if (newFilters.teamId !== filters.teamId && newFilters.assignedTo && newFilters.assignedTo !== 'me') {
      if (newFilters.teamId) {
        const targetTeam = teams.find((t) => t.id === newFilters.teamId);
        const isMember =
          targetTeam &&
          (targetTeam.leaders?.some((l: any) => l.id === newFilters.assignedTo) ||
            targetTeam.manager?.id === newFilters.assignedTo ||
            (Array.isArray(targetTeam.members) &&
              targetTeam.members.some(
                (m: any) => m.user?.id === newFilters.assignedTo || m.userId === newFilters.assignedTo
              )));
        if (!isMember) {
          updatedFilters.assignedTo = '';
        }
      }
    }

    setFilters(updatedFilters);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            {activeTab === 'tracked' ? (
              <>
                <Eye className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                Tracked Tasks
              </>
            ) : (
              <>
                <CheckSquare className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                {filters.assignedTo === 'me'
                  ? 'My Tasks'
                  : filters.assignedTo
                  ? 'Employee Tasks'
                  : 'All Tasks'}
              </>
            )}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {activeTab === 'tracked'
              ? 'Tasks you are monitoring for status updates'
              : filters.assignedTo === 'me'
              ? 'Tasks assigned directly to you'
              : filters.assignedTo
              ? 'Tasks assigned to the selected team member'
              : 'All tasks across your organisation'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Tab: Assigned to Me vs Tracked Tasks */}
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-xs">
            <button
              type="button"
              onClick={() => handleTabChange('assigned')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                activeTab === 'assigned'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <CheckSquare className="h-4 w-4" />
              Assigned to Me
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('tracked')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                activeTab === 'tracked'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Eye className="h-4 w-4" />
              Tracked Tasks
            </button>
          </div>

          {/* Toggle List / Board */}
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-xs">
            <button
              onClick={() => handleViewModeChange('list')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'list'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ListIcon className="h-4 w-4" />
              List
            </button>
            <button
              onClick={() => handleViewModeChange('board')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                viewMode === 'board'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
              Board
            </button>
          </div>

          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="h-4 w-4 mr-1.5" />
            New Task
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <TaskFilters
        filters={filters}
        onChange={handleFilterChange}
        categories={categories}
        teams={teams}
        users={scopedUsers}
        currentUserId={currentUser?.id}
        showAssignee={true}
        showTeam={true}
      />

      {/* Content View */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner size="lg" />
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="No tasks found"
          description="No tasks match the active filters. Create a new task or adjust your filters."
          actionLabel="Create Task"
          onAction={() => setIsModalOpen(true)}
        />
      ) : viewMode === 'list' ? (
        /* List View (Table) */
        <div className={`space-y-4 ${selectedTaskIds.size > 0 ? 'pb-28 sm:pb-24' : ''}`}>
          {/* Floating bulk-action dock (fixed to viewport, no layout shift) */}
          <FloatingBatchBar
            count={selectedTaskIds.size}
            status={batchStatus}
            onStatusChange={setBatchStatus}
            onApply={handleApplyBatchStatus}
            onClear={() => {
              setSelectedTaskIds(new Set());
              setBatchStatus('');
            }}
            isApplying={isBatchUpdating}
          />

          {/* Mobile-First Card List View (< 640px) vs Desktop Tabular View (>= 640px) */}
          {isMobile ? (
            <div data-testid="mobile-task-card-list" className="space-y-3">
              {/* Mobile Select All Header */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 shadow-2xs">
                <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    data-testid="mobile-select-all-checkbox"
                    checked={paginatedTasks.length > 0 && paginatedTasks.every((t) => selectedTaskIds.has(t.id))}
                    onChange={handleToggleSelectAll}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <span>Select all ({paginatedTasks.length})</span>
                </label>
                <span className="text-xxs text-slate-400">
                  {selectedTaskIds.size} selected
                </span>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3">
                {paginatedTasks.map((t) => {
                  const isOverdue = new Date(t.dueDate) < new Date() && t.status !== 'COMPLETE';
                  return (
                    <div
                      key={t.id}
                      data-testid="mobile-task-card"
                      className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                        selectedTaskIds.has(t.id)
                          ? 'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/20 shadow-xs'
                          : isOverdue
                          ? 'border-red-200 dark:border-red-900/50 bg-red-50/30 dark:bg-red-950/10'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 shadow-xs'
                      }`}
                    >
                      {/* Row 1: Checkbox + Title + Status & Priority Badges */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            aria-label={`Select ${t.title}`}
                            data-testid={`mobile-task-checkbox-${t.id}`}
                            checked={selectedTaskIds.has(t.id)}
                            onChange={() => handleToggleSelectTask(t.id)}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer mt-0.5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/tasks/${resolveTaskTargetId(t)}`}
                              className="font-semibold text-sm text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors inline-flex items-center flex-wrap gap-1.5 leading-snug break-words"
                            >
                              <span>{t.title}</span>
                              {(t as any).isRollover && (
                                <span
                                  className="rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 text-xxs font-bold text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0 shadow-2xs"
                                  title={(t as any).originalDueDate ? `Rolled over from original deadline: ${new Date((t as any).originalDueDate).toLocaleDateString()}` : 'Rolled over from earlier date'}
                                >
                                  ROLLOVER{(t as any).originalDueDate ? ` • Orig: ${new Date((t as any).originalDueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
                                </span>
                              )}
                              {isOverdue && !(t as any).isRollover && (
                                <span className="rounded bg-red-100 dark:bg-red-500/20 px-1.5 py-0.5 text-xxs font-bold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 shrink-0">
                                  OVERDUE
                                </span>
                              )}
                            </Link>
                            <div className="flex items-center gap-2 mt-1">
                              <TaskDependencyIndicator
                                taskId={resolveTaskTargetId(t)}
                                taskStatus={t.status}
                                blockedBy={t.blockedBy}
                                blocking={t.blocking}
                              />
                              <TaskCollaboratorIndicator
                                taskId={resolveTaskTargetId(t)}
                                collaborators={t.collaborators}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <StatusBadge status={t.status} />
                          <PriorityBadge priority={t.priority} />
                        </div>
                      </div>

                      {/* Row 2: Assignee Avatar + Team / Category + Due Date + Duration */}
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          {t.assignedTo ? (
                            <div className="flex items-center gap-1.5 truncate">
                              <Avatar name={t.assignedTo.name || 'User'} src={t.assignedTo.profileImage} size="xs" />
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-[100px]">
                                {t.assignedTo.name || 'User'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500 italic">Unassigned</span>
                          )}
                          {t.team?.name && (
                            <span className="hidden xs:inline-flex items-center rounded bg-purple-50 dark:bg-purple-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20 truncate max-w-[80px]">
                              {t.team.name}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0 text-slate-500 dark:text-slate-400">
                          <span className={`text-xs ${isOverdue ? 'text-red-600 dark:text-red-400 font-bold' : ''}`}>
                            {new Date(t.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </span>
                          <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {formatDuration(t.estimatedHours)}
                          </span>
                        </div>
                      </div>

                      {/* Row 3: Quick action menu button + tracking toggle */}
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                        {(activeTab === 'tracked' || (currentUser && t.notifyUserId === currentUser.id)) && (
                          <button
                            type="button"
                            onClick={() => handleStopTracking(t.id, t.title)}
                            title="Stop tracking task"
                            aria-label={`Stop tracking task ${t.title}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Stop Tracking</span>
                          </button>
                        )}
                        {!(t as any).isProjectedRecurring && (
                          <button
                            type="button"
                            onClick={() => setEditingTask(t)}
                            title="Quick edit task"
                            aria-label={`Edit task ${t.title}`}
                            data-testid={`quick-edit-task-${t.id}`}
                            className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <TaskQuickStatusMenu task={t} onStatusChange={loadData} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Desktop Tabular View (>= 640px) */
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 backdrop-blur-xs overflow-hidden shadow-xs dark:shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
                <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="w-10 px-3.5 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label="Select all tasks"
                        checked={paginatedTasks.length > 0 && paginatedTasks.every((t) => selectedTaskIds.has(t.id))}
                        onChange={handleToggleSelectAll}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </th>
                    <th className="px-3.5 py-3">Task Title</th>
                    <th className="px-3.5 py-3">Status</th>
                    <th className="px-3.5 py-3">Priority</th>
                    <th className="px-3.5 py-3">Assignee</th>
                    <th className="px-3.5 py-3">Team</th>
                    <th className="px-3.5 py-3">Category</th>
                    <th className="px-3.5 py-3">Due Date</th>
                    <th className="px-3.5 py-3">Est. Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {paginatedTasks.map((t) => {
                    const isOverdue = new Date(t.dueDate) < new Date() && t.status !== 'COMPLETE';
                    return (
                      <tr
                        key={t.id}
                        className={`group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          isOverdue ? 'bg-red-50/50 dark:bg-red-950/10' : ''
                        } ${selectedTaskIds.has(t.id) ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : ''}`}
                      >
                        <td className="w-10 px-3.5 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Select task ${t.title}`}
                            checked={selectedTaskIds.has(t.id)}
                            onChange={() => handleToggleSelectTask(t.id)}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-3.5 py-3 font-semibold text-slate-900 dark:text-slate-100 min-w-[200px]">
                          <div className="flex items-start gap-2">
                            <Link
                              href={`/tasks/${resolveTaskTargetId(t)}`}
                              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors inline-flex items-center flex-wrap gap-2 break-words whitespace-normal font-semibold leading-snug"
                            >
                              <span>{t.title}</span>
                              {(t as any).isRollover && (
                                <span
                                  className="rounded bg-amber-100 dark:bg-amber-950/80 px-1.5 py-0.5 text-xxs font-bold text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0 shadow-2xs"
                                  title={(t as any).originalDueDate ? `Rolled over from original deadline: ${new Date((t as any).originalDueDate).toLocaleDateString()}` : 'Rolled over from earlier date'}
                                >
                                  ROLLOVER{(t as any).originalDueDate ? ` • Orig: ${new Date((t as any).originalDueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
                                </span>
                              )}
                              {isOverdue && !(t as any).isRollover && (
                                <span className="rounded bg-red-100 dark:bg-red-500/20 px-1.5 py-0.5 text-xxs font-bold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 shrink-0">
                                  OVERDUE
                                </span>
                              )}
                            </Link>
                            <TaskDependencyIndicator
                              taskId={resolveTaskTargetId(t)}
                              taskStatus={t.status}
                              blockedBy={t.blockedBy}
                              blocking={t.blocking}
                            />
                            <TaskCollaboratorIndicator
                              taskId={resolveTaskTargetId(t)}
                              collaborators={t.collaborators}
                            />
                          </div>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {t.assignedTo ? (
                            <div className="flex items-center gap-2">
                              <Avatar name={t.assignedTo.name || 'User'} src={t.assignedTo.profileImage} size="xs" />
                              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                                {t.assignedTo.name || 'User'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500 italic">—</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {t.team?.name ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 dark:bg-purple-500/10 px-2 py-0.5 text-xs font-semibold text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20">
                              {t.team.name}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {t.category?.name ? (
                            <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {t.category.name}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 text-xs whitespace-nowrap">
                          <span className={isOverdue ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-500 dark:text-slate-400'}>
                            {new Date(t.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <div className="flex items-center justify-between gap-2">
                            <span>{formatDuration(t.estimatedHours)}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              {(activeTab === 'tracked' || (currentUser && t.notifyUserId === currentUser.id)) && (
                                <button
                                  type="button"
                                  onClick={() => handleStopTracking(t.id, t.title)}
                                  title="Stop tracking task"
                                  aria-label={`Stop tracking task ${t.title}`}
                                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <EyeOff className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {!(t as any).isProjectedRecurring && (
                                <button
                                  type="button"
                                  onClick={() => setEditingTask(t)}
                                  title="Quick edit task"
                                  aria-label={`Edit task ${t.title}`}
                                  data-testid={`quick-edit-task-${t.id}`}
                                  className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <TaskQuickStatusMenu task={t} onStatusChange={loadData} />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Pagination Controls */}
          <Pagination
            currentPage={currentPage}
            totalItems={filteredTasks.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      ) : (
        /* Kanban Board View - Touch horizontal swipeable on mobile, responsive grid on desktop */
        visibleStatuses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-12 text-center">
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
              No status columns selected. Select at least one status checkbox above to view the Kanban board.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className={`flex md:grid gap-4 md:gap-6 ${getGridColsClass(visibleStatuses.length)} items-start overflow-x-auto pb-4 snap-x`}>
              {visibleStatuses.map((s) => {
                const columnTasks = filteredTasks.filter((t) => t.status === s.key);
                const limit = boardColumnLimits[s.key] || 10;
                const visibleTasks = columnTasks.slice(0, limit);
                const hasMore = columnTasks.length > limit;

                return (
                  <div
                    key={s.key}
                    className="w-72 sm:w-80 md:w-auto shrink-0 snap-start rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 space-y-4 min-h-[500px]"
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-3">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-200">{s.title}</h3>
                      <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-400">
                        {columnTasks.length}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {visibleTasks.length === 0 ? (
                        <p className="text-xs text-slate-400 dark:text-slate-500 italic text-center py-6">No tasks</p>
                      ) : (
                        visibleTasks.map((t) => (
                          <TaskCard
                            key={t.id}
                            task={t}
                            onStatusChange={loadData}
                            onStopTracking={activeTab === 'tracked' || (currentUser && t.notifyUserId === currentUser.id) ? handleStopTracking : undefined}
                            onEdit={(taskToEdit) => setEditingTask(taskToEdit)}
                          />
                        ))
                      )}
                    </div>

                    {hasMore && (
                      <div className="pt-2 flex flex-col gap-1.5 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            setBoardColumnLimits((prev) => ({
                              ...prev,
                              [s.key]: (prev[s.key] || 10) + 10,
                            }))
                          }
                          className="w-full py-1.5 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition-colors"
                        >
                          Display next 10 tasks
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setBoardColumnLimits((prev) => ({
                              ...prev,
                              [s.key]: columnTasks.length,
                            }))
                          }
                          className="w-full py-1 text-xxs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors"
                        >
                          Display all tasks ({columnTasks.length})
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )
      )}

      {/* Slide-Over Task Drawer (Create & Quick Edit) */}
      <TaskDrawer
        isOpen={isModalOpen || Boolean(editingTask)}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTask(null);
        }}
        onSuccess={loadData}
        mode={editingTask ? 'edit' : 'create'}
        initialTask={editingTask}
        currentUser={currentUser}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <Toast
          message={toastMessage.text}
          variant={toastMessage.variant}
          onClose={() => setToastMessage(null)}
        />
      )}
    </div>
  );
}
