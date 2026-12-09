'use client';

import React, { useState, useEffect } from 'react';
import Select from '@/components/ui/Select';
import Avatar from '@/components/ui/Avatar';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import ShiftEditorModal from '@/components/users/ShiftEditorModal';
import MemberSkillsModal from '@/components/team/MemberSkillsModal';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import { api } from '@/lib/api';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { formatDuration, formatHours, formatDurationDetailed } from '@/lib/duration';
import { isDueInRange, isUserOnLeaveOnDate } from '@/lib/date-filters';
import { calculateShiftRunway } from '@/lib/workload';
import { resolveTaskTargetId } from '@/lib/recurrence';
import TaskFilters, { FilterState } from '@/components/tasks/TaskFilters';
import TaskCard from '@/components/tasks/TaskCard';
import TaskDrawer from '@/components/tasks/TaskDrawer';
import TaskQuickStatusMenu from '@/components/tasks/TaskQuickStatusMenu';
import TaskDependencyIndicator from '@/components/tasks/TaskDependencyIndicator';
import TaskCollaboratorIndicator from '@/components/tasks/TaskCollaboratorIndicator';
import CapacityBarMeter from '@/components/dashboard/CapacityBarMeter';
import {
  Users,
  Activity,
  CheckSquare,
  Clock,
  AlertTriangle,
  ArrowRight,
  Shield,
  Calendar,
  AlertCircle,
  CheckCircle2,
  LayoutGrid,
  List as ListIcon,
  Sun,
  ChevronDown,
  ChevronUp,
  Search,
  Lock,
  Award,
  Edit2,
  Pencil,
  Wand2,
  ArrowRightLeft,
} from 'lucide-react';
import SmartRebalanceModal from '@/components/workload/SmartRebalanceModal';
import ReassignDayDrawer from '@/components/workload/ReassignDayDrawer';
import Toast from '@/components/ui/Toast';
import TeamIcon from '@/components/ui/TeamIcon';
import SkillIcon from '@/components/ui/SkillIcon';
import IconPicker from '@/components/ui/IconPicker';
import { TEAM_ICONS } from '@/lib/avatar-and-icon-library';

function useSafeSearchParams() {
  try {
    const sp = useSearchParams();
    return sp || new URLSearchParams();
  } catch {
    return new URLSearchParams();
  }
}

function getRollingDays(now = new Date()) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const FULL_DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  const days: any[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() + i);
    const dayIndex = d.getDay();
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dayKey = DAY_KEYS[dayIndex];
    const shortName = DAY_LABELS[dayIndex];
    const dateNum = d.getDate();
    const isToday = i === 0;

    days.push({
      index: i,
      key: dateKey,
      dateKey,
      dayKey,
      dayIndex,
      isToday,
      label: isToday ? `${shortName.toUpperCase()} ${dateNum} • Today` : `${shortName.toUpperCase()} ${dateNum}`,
      shortLabel: shortName,
      fullLabel: isToday ? `${FULL_DAY_LABELS[dayIndex]}, ${dateNum} (Today)` : `${FULL_DAY_LABELS[dayIndex]}, ${dateNum}`,
      dayName: FULL_DAY_LABELS[dayIndex],
    });
  }
  return days;
}

export default function TeamPage() {
  const searchParams = useSafeSearchParams();
  const [teams, setTeams] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [workloadData, setWorkloadData] = useState<any>(null);
  const defaultRollingDays = React.useMemo(() => getRollingDays(), []);
  const rollingDays = workloadData?.rollingDays && workloadData.rollingDays.length === 7
    ? workloadData.rollingDays
    : defaultRollingDays;
  const [allTeamsData, setAllTeamsData] = useState<any>(null);
  const [rollupSearchQuery, setRollupSearchQuery] = useState('');
  const [rollupStatusFilter, setRollupStatusFilter] = useState<'ALL' | 'OVERDUE' | 'SUPPORT_REQUIRED'>('ALL');
  const [expandedRollupTeams, setExpandedRollupTeams] = useState<Record<string, boolean>>({});
  const [currentUser, setCurrentUser] = useState<any>(null);
  const isManagerOrAdmin = Boolean(
    currentUser &&
    ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'MANAGER'].includes(currentUser.role)
  );
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [toastMessage, setToastMessage] = useState<{ text: string; variant?: 'success' | 'error' | 'info' } | null>(null);

  // Load persisted viewMode from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('team_manager_team_view_mode') || localStorage.getItem('team_manager_view_mode');
      if (saved === 'board' || saved === 'list') {
        setViewMode(saved);
      }
    }
  }, []);

  const handleViewModeChange = (mode: 'board' | 'list') => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('team_manager_team_view_mode', mode);
      localStorage.setItem('team_manager_view_mode', mode);
    }
  };

  const [selectedDay, setSelectedDay] = useState<string>('TODAY');
  const [columnLimits, setColumnLimits] = useState<Record<string, number>>({});

  // Shift Edit Modal State
  const [userToEditShift, setUserToEditShift] = useState<any | null>(null);

  // Skills Edit Modal State (For Managers / Admins)
  const [userToEditSkills, setUserToEditSkills] = useState<any | null>(null);
  const [availableSkills, setAvailableSkills] = useState<any[]>([]);

  // Edit Team Icon & Details State
  const [isEditTeamModalOpen, setIsEditTeamModalOpen] = useState(false);
  const [editTeamName, setEditTeamName] = useState('');
  const [editTeamIcon, setEditTeamIcon] = useState('users');
  const [isSavingTeam, setIsSavingTeam] = useState(false);

  // Unallocated Task Allocation Modal State
  const [allocatingTask, setAllocatingTask] = useState<any | null>(null);
  const [selectedAssigneeForAllocate, setSelectedAssigneeForAllocate] = useState('');
  const [isAllocating, setIsAllocating] = useState(false);
  const [editingTask, setEditingTask] = useState<any | null>(null);

  // Smart Workload Rebalance State
  const [isRebalanceModalOpen, setIsRebalanceModalOpen] = useState(false);
  const [rebalancePlan, setRebalancePlan] = useState<any>(null);
  const [isLoadingRebalancePlan, setIsLoadingRebalancePlan] = useState(false);
  const [isApplyingRebalance, setIsApplyingRebalance] = useState(false);
  const [reassignDayMember, setReassignDayMember] = useState<{ id: string; name: string } | null>(null);

  const [accessError, setAccessError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    statuses: ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'],
    status: '',
    priority: '',
    categoryId: '',
    teamId: '',
    assignedTo: '',
    timeframe: 'TODAY',
    dueDateFrom: '',
    dueDateTo: '',
  });

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [tList, cList, me, sList] = await Promise.all([
          api.get('/api/teams?hierarchical=true'),
          api.get('/api/categories'),
          api.get('/api/users/me').catch(() => null),
          api.get('/api/skills').catch(() => []),
        ]);
        setTeams(tList || []);
        setCategories(cList || []);
        if (me) setCurrentUser(me);
        setAvailableSkills(sList || []);

        const queryTeam = searchParams?.get('team');
        const canViewAllRollup = me && ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'MANAGER'].includes(me.role);
        if ((searchParams?.get('all') === 'true' || queryTeam === 'ALL') && canViewAllRollup) {
          setSelectedTeamId('ALL');
        } else if (queryTeam) {
          if (tList && tList.some((t: any) => t.id === queryTeam)) {
            setSelectedTeamId(queryTeam);
          } else {
            setAccessError("You do not have permission to view that team's board.");
            setSelectedTeamId(canViewAllRollup ? 'ALL' : (tList?.[0]?.id || ''));
          }
        } else if (tList && tList.length > 0) {
          let initialId = tList[0].id;
          try {
            const savedTeamId = typeof window !== 'undefined' ? localStorage.getItem('team_manager_default_team_id') : null;
            if (savedTeamId && tList.some((t: any) => t.id === savedTeamId)) {
              initialId = savedTeamId;
            }
          } catch (e) {
            // ignore
          }
          setSelectedTeamId(initialId);
        } else {
          setIsLoading(false);
        }
      } catch (err) {
        console.error(err);
        setIsLoading(false);
      }
    };
    loadInitial();
  }, []);

  const handleTeamChange = (newTeamId: string) => {
    if (newTeamId !== 'ALL' && teams.length > 0 && !teams.some((t: any) => t.id === newTeamId)) {
      setAccessError("You do not have permission to view that team's board.");
      setSelectedTeamId('ALL');
      return;
    }
    setAccessError(null);
    setSelectedTeamId(newTeamId);
    try {
      if (typeof window !== 'undefined' && newTeamId !== 'ALL') {
        localStorage.setItem('team_manager_default_team_id', newTeamId);
      }
    } catch (e) {
      // ignore
    }
  };

  useEffect(() => {
    if (!selectedTeamId) return;

    if (selectedTeamId === 'ALL') {
      if (currentUser && !isManagerOrAdmin) {
        setSelectedTeamId(teams[0]?.id || '');
        return;
      }
      const loadAllTeams = async () => {
        setIsLoading(true);
        try {
          const data = await api.get('/api/operations/teams');
          setAllTeamsData(data);
          if (data?.teams) {
            const initialExpand: Record<string, boolean> = {};
            data.teams.forEach((t: any) => {
              initialExpand[t.id] = true;
            });
            setExpandedRollupTeams(initialExpand);
          }
        } catch (err) {
          console.error(err);
        } finally {
          setIsLoading(false);
        }
      };
      loadAllTeams();
      return;
    }

    const loadWorkload = async () => {
      setIsLoading(true);
      try {
        const data = await api.get(`/api/workload/team/${selectedTeamId}`);
        setWorkloadData(data);
        setAccessError(null);
      } catch (err) {
        console.error(err);
        setAccessError("You do not have permission to view that team's board.");
        setSelectedTeamId(isManagerOrAdmin ? 'ALL' : (teams?.[0]?.id || ''));
      } finally {
        setIsLoading(false);
      }
    };
    loadWorkload();
  }, [selectedTeamId]);

  const handleTaskStatusChange = (taskId: string, newStatus: string) => {
    setWorkloadData((prev: any) => {
      if (!prev) return prev;
      return {
        ...prev,
        teamTasks: (prev.teamTasks || []).map((t: any) =>
          t.id === taskId ? { ...t, status: newStatus } : t
        ),
      };
    });
    if (selectedTeamId) {
      api.get(`/api/workload/team/${selectedTeamId}`)
        .then((data) => setWorkloadData(data))
        .catch(console.error);
    }
  };

  const membersWorkload = workloadData?.membersWorkload || [];
  const teamTasks: any[] = workloadData?.teamTasks || [];
  const teamInfo = workloadData?.team;
  const unallocatedCount: number = workloadData?.unallocatedCount || 0;
  const unallocatedTasks: any[] = workloadData?.unallocatedTasks || [];

  const activeDayObj =
    rollingDays.find((d: any) => d.dateKey === selectedDay || d.dayKey === selectedDay) ||
    rollingDays[0];

  const totalAllocated = membersWorkload.reduce((sum: number, m: any) => {
    const cap = m.dailyCapacity?.[activeDayObj.dateKey] || m.dailyCapacity?.[activeDayObj.dayKey];
    return sum + (cap?.allocatedHours ?? m.allocatedHours ?? 0);
  }, 0);
  const totalAvailable = membersWorkload.reduce((sum: number, m: any) => {
    const cap = m.dailyCapacity?.[activeDayObj.dateKey] || m.dailyCapacity?.[activeDayObj.dayKey];
    return sum + (cap?.availableHours ?? m.availableHours ?? 0);
  }, 0);
  const overdueTasks = teamTasks.filter((t) => (t as any).isRollover || new Date(t.dueDate) < new Date());
  const overallUtilisation = totalAvailable > 0 ? Math.round((totalAllocated / totalAvailable) * 100) : 0;

  // When a specific rolling day tab is selected, gather all concrete tasks due on that day
  // When a specific day of week tab is selected, gather all concrete tasks due on that day
  // PLUS all projected recurring tasks for that day across the team's members.
  const activeDayTasks = React.useMemo(() => {
    if (selectedDay === 'ALL') {
      return teamTasks;
    }

    const taskMap = new Map<string, any>();
    const targetDateKey = activeDayObj.dateKey;
    const isToday = activeDayObj.isToday;
    const nowTime = new Date().getTime();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTodayTime = startOfToday.getTime();
    const seenSeriesKeys = new Set<string>();

    // 1. Concrete team tasks due on selected day
    teamTasks.forEach((t) => {
      if (t.dueDate) {
        const d = new Date(t.dueDate);
        if (!isNaN(d.getTime())) {
          const taskDateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const isPastOverdue = d.getTime() < startOfTodayTime && t.status !== 'COMPLETE';
          const matchesDate = taskDateKey === targetDateKey;
          const isRecurring = Boolean(t.isRecurring || t.recurringTemplateId || (t.recurrencePattern && t.recurrencePattern !== 'NONE'));

          // Non-recurring incomplete tasks can roll over into Today. Recurring tasks are tied to their scheduled dates.
          const matchesCondition = matchesDate || (isToday && !isRecurring && ((t as any).isRollover || isPastOverdue));

          if (matchesCondition) {
            // Deduplicate recurring series for the same assignee so duplicates never appear on the same day
            if (isRecurring) {
              const assigneeId = t.assignedToId || t.assignedTo?.id || 'unassigned';
              const seriesId = t.recurringTemplateId || (t.title || '').trim().toLowerCase();
              const seriesKey = `${assigneeId}:${seriesId}`;
              if (seenSeriesKeys.has(seriesKey)) {
                return;
              }
              seenSeriesKeys.add(seriesKey);
            }
            taskMap.set(t.id, t);
          }
        }
      }
    });

    // 2. Projected recurring tasks for that day across members
    const seenProjectedKeys = new Set<string>();
    for (const existing of taskMap.values()) {
      const assigneeId = existing.assignedToId || existing.assignedTo?.id || 'unassigned';
      seenProjectedKeys.add(`${assigneeId}:${String(existing.title || '').trim().toLowerCase()}`);
    }

    membersWorkload.forEach((m: any) => {
      const dayTasks =
        m.dailyCapacity?.[activeDayObj.dateKey]?.tasks ||
        m.dailyCapacity?.[activeDayObj.dayKey]?.tasks ||
        [];
      dayTasks.forEach((dt: any) => {
        if (dt.isProjectedRecurring) {
          const realId = dt.realTaskId || dt.recurringTemplateId;
          if (realId && taskMap.has(realId)) return;
          const assigneeId = dt.assignedToId || dt.assignedTo?.id || m.id || 'unassigned';
          const titleKey = `${assigneeId}:${String(dt.title || '').trim().toLowerCase()}`;
          if (seenProjectedKeys.has(titleKey)) return;
          seenProjectedKeys.add(titleKey);
        }
        if (!taskMap.has(dt.id)) {
          taskMap.set(dt.id, dt);
        }
      });
    });

    return Array.from(taskMap.values());
  }, [selectedDay, activeDayObj, teamTasks, membersWorkload]);

  const filteredTasks = activeDayTasks.filter((task) => {
    // Status filter (by default excludes COMPLETE unless checked)
    if (filters.statuses) {
      if (!filters.statuses.includes(task.status)) return false;
    } else if (filters.status) {
      if (task.status !== filters.status) return false;
    }

    // Priority filter
    if (filters.priority && task.priority !== filters.priority) return false;

    // Category filter
    if (filters.categoryId && task.categoryId !== filters.categoryId && task.category?.id !== filters.categoryId) return false;

    // Assignee filter (supports 'me' alias resolved to logged-in user ID)
    const resolvedAssignee = filters.assignedTo === 'me' ? currentUser?.id : filters.assignedTo;
    if (
      resolvedAssignee &&
      task.assignedToId !== resolvedAssignee &&
      task.assignedTo?.id !== resolvedAssignee
    ) {
      return false;
    }

    // Search filter
    if (!filters.search) return true;
    const term = filters.search.toLowerCase();
    return (
      task.title.toLowerCase().includes(term) ||
      (task.description && task.description.toLowerCase().includes(term)) ||
      (task.assignedTo?.name && task.assignedTo.name.toLowerCase().includes(term)) ||
      (task.category?.name && task.category.name.toLowerCase().includes(term))
    );
  });

  const totalFilteredDuration = React.useMemo(() => {
    return filteredTasks.reduce((sum, task) => sum + (Number(task.estimatedHours) || 0), 0);
  }, [filteredTasks]);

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

  const activeStatuses = [
    { key: 'NOT_STARTED', title: 'Not Started' },
    { key: 'IN_PROGRESS', title: 'In Progress' },
    { key: 'SUPPORT_REQUIRED', title: 'Support Required' },
    { key: 'COMPLETE', title: 'Complete' },
  ].filter((s) => (filters.statuses ? filters.statuses.includes(s.key) : filters.status ? s.key === filters.status : true));

  const isManagement =
    currentUser?.role === 'SUPER_ADMIN' ||
    currentUser?.role === 'COMPANY_ADMIN' ||
    currentUser?.role === 'ADMIN' ||
    currentUser?.role === 'MANAGER';
  const skillsModuleEnabled = currentUser?.skillsEnabled !== false;

  const isSelectedTeamLeader =
    Boolean(currentUser?.ledTeamIds?.includes(selectedTeamId)) ||
    workloadData?.team?.leaderIds?.includes(currentUser?.id) ||
    workloadData?.team?.managerId === currentUser?.id ||
    teams.find((t: any) => t.id === selectedTeamId)?.leaderIds?.includes(currentUser?.id) ||
    teams.find((t: any) => t.id === selectedTeamId)?.managerId === currentUser?.id;

  const canUseRebalance =
    Boolean(selectedTeamId && selectedTeamId !== 'ALL') &&
    Boolean(
      isManagement ||
      currentUser?.canReallocateTasks ||
      isSelectedTeamLeader
    );

  const isAnyMemberOverloadedOnActiveDay = membersWorkload.some((m: any) => {
    const dayData = m.dailyCapacity?.[activeDayObj.dateKey] || m.dailyCapacity?.[activeDayObj.dayKey];
    const displayAllocated = dayData?.allocatedHours ?? m.allocatedHours ?? 0;
    const displayAvailable = dayData?.availableHours ?? m.availableHours ?? 0;
    const util = displayAvailable > 0 ? Math.round((displayAllocated / displayAvailable) * 100) : 0;
    return util > 95;
  });

  const handleOpenSmartRebalance = async () => {
    if (!selectedTeamId || selectedTeamId === 'ALL') return;
    setIsRebalanceModalOpen(true);
    setIsLoadingRebalancePlan(true);
    try {
      const plan = await api.post('/api/workload/rebalance/preview', {
        teamId: selectedTeamId,
        date: activeDayObj.dateKey,
      });
      setRebalancePlan(plan);
    } catch (err: any) {
      console.error('Failed to preview rebalance plan:', err);
    } finally {
      setIsLoadingRebalancePlan(false);
    }
  };

  const handleApplyRebalance = async (approvedMoves: Array<{ taskId: string; toUserId: string | null; toTeamId?: string }>) => {
    if (!selectedTeamId || approvedMoves.length === 0) return;
    setIsApplyingRebalance(true);
    try {
      await api.post('/api/workload/rebalance/apply', {
        teamId: selectedTeamId,
        moves: approvedMoves,
      });
      // Reload team workload and tasks
      const updated = await api.get(`/api/workload/team/${selectedTeamId}`);
      setWorkloadData(updated);
      setToastMessage({
        text: `Successfully rebalanced ${approvedMoves.length} ${approvedMoves.length === 1 ? 'task' : 'tasks'}! Team workload has been updated.`,
        variant: 'success',
      });
    } catch (err: any) {
      console.error('Failed to apply rebalance:', err);
      setToastMessage({
        text: err.message || 'Failed to apply rebalance. Please try again.',
        variant: 'error',
      });
      throw err;
    } finally {
      setIsApplyingRebalance(false);
    }
  };

  const handleOpenShiftModal = (user: any) => {
    setUserToEditShift(user);
  };

  const handleToggleMemberFilter = (userId: string) => {
    setFilters((prev) => {
      const isCurrentlySelected = prev.assignedTo === userId;
      const nextAssignedTo = isCurrentlySelected ? '' : userId;

      if (!isCurrentlySelected && typeof document !== 'undefined') {
        document.getElementById('team-tasks-section')?.scrollIntoView?.({ behavior: 'smooth' });
      }

      return { ...prev, assignedTo: nextAssignedTo };
    });
  };

  const handleOpenEditTeamModal = (team: any) => {
    if (!team) return;
    setEditTeamName(team.name || '');
    setEditTeamIcon(team.icon || 'users');
    setIsEditTeamModalOpen(true);
  };

  const handleSaveEditTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeamId || selectedTeamId === 'ALL' || !editTeamName.trim()) return;
    setIsSavingTeam(true);
    try {
      const updated = await api.patch(`/api/teams/${selectedTeamId}`, {
        name: editTeamName.trim(),
        icon: editTeamIcon || 'users',
      });
      setTeams((prev) =>
        prev.map((t) =>
          t.id === selectedTeamId ? { ...t, name: updated.name, icon: updated.icon } : t
        )
      );
      if (workloadData) {
        setWorkloadData((prev: any) =>
          prev ? { ...prev, team: { ...prev.team, name: updated.name, icon: updated.icon } } : prev
        );
      }
      setIsEditTeamModalOpen(false);
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to update team');
    } finally {
      setIsSavingTeam(false);
    }
  };

  const currentTeam = teams.find((t) => t.id === selectedTeamId);

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Team Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Monitor team member hours, daily capacity, and task allocations</p>
        </div>
        <div className="w-full sm:w-64">
          <Select
            id="team-selector"
            aria-label="Select Team"
            value={selectedTeamId}
            onChange={(e) => handleTeamChange(e.target.value)}
            options={[
              ...(isManagement
                ? [
                    {
                      label: '★ All Teams (Company Rollup)',
                      value: 'ALL',
                      icon: <Activity className="w-4 h-4 text-amber-500" />,
                    },
                  ]
                : []),
              ...teams.map((t) => ({
                label: t.name,
                value: t.id,
                icon: <TeamIcon icon={t.icon} size="sm" />,
              })),
            ]}
            placeholder="Select a Team..."
          />
        </div>
      </div>

      {accessError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300 shadow-xs"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <span>{accessError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAccessError(null)}
            className="text-xs font-semibold hover:underline px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex min-h-[400px] items-center justify-center"><LoadingSpinner size="lg" /></div>
      ) : !selectedTeamId ? (
        <EmptyState icon={Users} title="No Teams Found" description="You are not currently assigned to any teams." />
      ) : selectedTeamId === 'ALL' ? (
        <div className="space-y-8">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <Activity className="h-5 w-5 text-amber-500" />
              Company Operations Rollup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Top-level overview of team member capacities, active workloads, and task progress across all company teams
            </p>
          </div>

          {/* Rollup Summary KPIs */}
          {(() => {
            const summary = allTeamsData?.summary || {
              totalTeams: teams.length,
              totalMembers: 0,
              totalTasks: 0,
              activeTasks: 0,
              overdueTasks: 0,
              supportRequiredTasks: 0,
              completedTasks: 0,
              totalAllocatedHours: 0,
              totalAvailableHours: 0,
            };
            const rollupTeams = allTeamsData?.teams || [];
            const capacityRate = summary.totalAvailableHours > 0
              ? Math.round((summary.totalAllocatedHours / summary.totalAvailableHours) * 100)
              : 0;

            const filteredRollupTeams = rollupTeams.filter((t: any) => {
              const matchesSearch =
                (t.name || '').toLowerCase().includes(rollupSearchQuery.toLowerCase()) ||
                (t.manager?.name && t.manager.name.toLowerCase().includes(rollupSearchQuery.toLowerCase()));
              if (!matchesSearch) return false;
              if (rollupStatusFilter === 'OVERDUE') return (t.stats?.overdueCount || 0) > 0;
              if (rollupStatusFilter === 'SUPPORT_REQUIRED') return (t.stats?.supportRequired || 0) > 0;
              return true;
            });

            return (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 shadow-xs">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Teams</p>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {summary.totalTeams} <span className="text-xs text-slate-400 font-normal">({summary.totalMembers} members)</span>
                    </h3>
                  </div>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 shadow-xs">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Tasks</p>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {summary.activeTasks} <span className="text-xs text-slate-400 font-normal">/ {summary.totalTasks} total</span>
                    </h3>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs ${summary.overdueTasks > 0 ? 'border-red-200 dark:border-red-500/30 bg-red-50/50 dark:bg-red-950/20' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'}`}>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Overdue Tasks</p>
                    <h3 className={`text-xl font-bold mt-1 ${summary.overdueTasks > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                      {summary.overdueTasks}
                    </h3>
                  </div>
                  <div className={`rounded-2xl border p-4 shadow-xs ${summary.supportRequiredTasks > 0 ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'}`}>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Support Required</p>
                    <h3 className={`text-xl font-bold mt-1 ${summary.supportRequiredTasks > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
                      {summary.supportRequiredTasks}
                    </h3>
                  </div>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-4 shadow-xs">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Company Utilisation</p>
                    <h3
                      className="text-xl font-bold text-slate-900 dark:text-white mt-1"
                      title={`Allocated: ${formatDurationDetailed(summary.totalAllocatedHours)} of ${formatDurationDetailed(summary.totalAvailableHours)}`}
                    >
                      {capacityRate}% <span className="text-xs text-slate-400 font-normal">({formatHours(summary.totalAllocatedHours)} / {formatHours(summary.totalAvailableHours)})</span>
                    </h3>
                  </div>
                </div>

                {/* Search & Filter Controls */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search team or manager..."
                      value={rollupSearchQuery}
                      onChange={(e) => setRollupSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRollupStatusFilter('ALL')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${rollupStatusFilter === 'ALL' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                    >
                      All Teams
                    </button>
                    <button
                      type="button"
                      onClick={() => setRollupStatusFilter('OVERDUE')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${rollupStatusFilter === 'OVERDUE' ? 'bg-red-600 text-white' : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 hover:bg-red-100'}`}
                    >
                      Has Overdue
                    </button>
                    <button
                      type="button"
                      onClick={() => setRollupStatusFilter('SUPPORT_REQUIRED')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${rollupStatusFilter === 'SUPPORT_REQUIRED' ? 'bg-amber-600 text-white' : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 hover:bg-amber-100'}`}
                    >
                      Needs Support
                    </button>
                  </div>
                </div>

                {/* Team Rollup Cards */}
                {filteredRollupTeams.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-slate-500 text-xs">
                    No teams match the active filters.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredRollupTeams.map((t: any) => {
                      const isExpanded = expandedRollupTeams[t.id] ?? true;
                      const stats = t.stats || {};
                      const utilRate = stats.teamUtilisation ?? 0;
                      const canAccessThisBoard = Boolean(
                        (t.canViewBoard !== undefined ? t.canViewBoard : true) &&
                        teams.some((team: any) => team.id === t.id)
                      );
                      return (
                        <div key={t.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-5 shadow-xs space-y-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setExpandedRollupTeams((prev) => ({ ...prev, [t.id]: !isExpanded }))}
                                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
                              >
                                {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </button>
                              <div>
                                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                                  <span className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-600 dark:text-purple-300">
                                    <TeamIcon icon={t.icon} size="sm" />
                                  </span>
                                  <span>{t.name}</span>
                                  <span className="text-xs font-normal text-slate-400">({t.memberCount || t.members?.length || 0} members)</span>
                                  {!canAccessThisBoard && (
                                    <span
                                      className="px-2 py-0.5 rounded-md text-xxs font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                                      title="Restricted: You do not have access to view this team's board"
                                    >
                                      <Lock className="h-3 w-3" />
                                      Rollup Only
                                    </span>
                                  )}
                                </h3>
                                {t.manager?.name && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Manager: <span className="font-medium text-slate-700 dark:text-slate-300">{t.manager.name}</span>
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              {(stats.overdueCount || 0) > 0 && (
                                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400 border border-red-200 dark:border-red-800">
                                  {stats.overdueCount} Overdue
                                </span>
                              )}
                              {(stats.supportRequired || 0) > 0 && (
                                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                                  {stats.supportRequired} Support
                                </span>
                              )}
                              {canAccessThisBoard ? (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleTeamChange(t.id)}
                                >
                                  View Team Board
                                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled
                                  className="opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-800 shadow-none hover:bg-slate-100 dark:hover:bg-slate-800/60"
                                  title="Restricted: You do not have access to view this team's board"
                                  aria-label={`Restricted: You do not have access to view ${t.name} board`}
                                >
                                  <Lock className="h-3.5 w-3.5 mr-1 text-slate-400 dark:text-slate-500" />
                                  View Team Board
                                </Button>
                              )}
                            </div>
                          </div>

                          {/* Utilisation Bar */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                              <span title={`Allocated: ${formatDurationDetailed(stats.activeEstimatedHours ?? 0)} of ${formatDurationDetailed(stats.totalAvailableHours ?? 0)}`}>
                                Team Capacity: {formatHours(stats.activeEstimatedHours ?? 0)} allocated of {formatHours(stats.totalAvailableHours ?? 0)} available
                              </span>
                              <span className="font-semibold">{utilRate}%</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${utilRate > 100 ? 'bg-red-500' : utilRate > 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                                style={{ width: `${Math.min(utilRate, 100)}%` }}
                              />
                            </div>
                          </div>

                          {/* Members List */}
                          {isExpanded && t.members && t.members.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                              {t.members.map((m: any) => {
                                const mUtil = m.hoursPerWeek > 0 ? Math.round((m.allocatedHours / m.hoursPerWeek) * 100) : 0;
                                return (
                                  <div key={m.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/20 space-y-2">
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <Avatar name={m.name} src={m.profileImage} size="xs" />
                                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[120px]">{m.name}</span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        {isManagement && skillsModuleEnabled && (
                                          <button
                                            type="button"
                                            onClick={() => setUserToEditSkills(m)}
                                            className="inline-flex items-center gap-0.5 text-xxs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                                            title={`Edit skills for ${m.name}`}
                                          >
                                            <Award className="w-3 h-3" />
                                            Skills
                                          </button>
                                        )}
                                        <Link
                                          href={`/dashboard/member/${m.id}`}
                                          className="text-xxs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                        >
                                          Schedule
                                        </Link>
                                      </div>
                                    </div>
                                    {skillsModuleEnabled && m.skills && m.skills.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                        {m.skills.slice(0, 4).map((sk: any) => (
                                          <SkillIcon
                                            key={sk.id}
                                            icon={sk.icon}
                                            name={sk.name}
                                            description={sk.description}
                                            size="xs"
                                            showBadge
                                          />
                                        ))}
                                        {m.skills.length > 4 && (
                                          <span
                                            title={m.skills.slice(4).map((sk: any) => sk.name).join(', ')}
                                            className="px-1 py-0.5 rounded text-xxs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 cursor-help"
                                          >
                                            +{m.skills.length - 4}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                    <div className="flex items-center justify-between text-xxs text-slate-500">
                                      <span>{m.activeTaskCount || 0} active tasks</span>
                                      <span title={`Allocated: ${formatDurationDetailed(m.allocatedHours || 0)} of ${formatDurationDetailed(m.hoursPerWeek || 40)}`}>
                                        {formatHours(m.allocatedHours || 0)} / {formatHours(m.hoursPerWeek || 40)} ({mUtil}%)
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${mUtil > 100 ? 'bg-red-500' : mUtil > 80 ? 'bg-amber-500' : 'bg-indigo-500'}`}
                                        style={{ width: `${Math.min(mUtil, 100)}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Active Team Identity Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center gap-3.5">
              <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-600 dark:text-purple-300 shrink-0">
                <TeamIcon icon={currentTeam?.icon} size="lg" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{currentTeam?.name || 'Team Board'}</span>
                  <span className="text-xs font-normal text-slate-400">({membersWorkload.length} members)</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {currentTeam?.manager?.name
                    ? `Managed by ${currentTeam.manager.name}`
                    : 'Active Operations Team'}
                </p>
              </div>
            </div>
            {isManagement && currentTeam && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleOpenEditTeamModal(currentTeam)}
              >
                <Edit2 className="w-3.5 h-3.5 mr-1.5" />
                Edit Team Icon & Name
              </Button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card><p className="text-xs font-medium text-slate-500">Team Size</p><p className="text-xl font-bold mt-0.5">{membersWorkload.length}</p></Card>
            <Card><p className="text-xs font-medium text-slate-500">Allocated Hours</p><p className="text-xl font-bold mt-0.5" title={formatDurationDetailed(totalAllocated)}>{formatHours(totalAllocated)}</p></Card>
            <Card><p className="text-xs font-medium text-slate-500">Available Hours</p><p className="text-xl font-bold mt-0.5" title={formatDurationDetailed(totalAvailable)}>{formatHours(totalAvailable)}</p></Card>
            <Card><p className="text-xs font-medium text-slate-500">Overdue Tasks</p><p className="text-xl font-bold mt-0.5 text-red-600">{overdueTasks.length}</p></Card>
            <Card><p className="text-xs font-medium text-slate-500">Utilisation Rate</p><p className="text-xl font-bold mt-0.5">{overallUtilisation}%</p></Card>
          </div>

          {/* Unallocated Tasks Alert / Queue Banner */}
          {unallocatedCount > 0 && (
            <div className="p-5 rounded-2xl border border-amber-300 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 space-y-3 shadow-xs animate-in fade-in">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    ⚠️ {unallocatedCount} unallocated task{unallocatedCount > 1 ? 's' : ''} awaiting member assignment.
                  </span>
                </div>
                <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                  Team Manager Triage Queue
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 pt-1">
                {unallocatedTasks.map((t: any) => (
                  <div
                    key={t.id}
                    className="p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-900/60 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                        {t.title}
                      </p>
                      <p className="text-xxs text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatDuration(t.estimatedHours)} • Due {new Date(t.dueDate).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => {
                        setAllocatingTask(t);
                        setSelectedAssigneeForAllocate('');
                      }}
                    >
                      Allocate
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Member Workload & Daily Capacity Section (Top Overview) */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Member Workload & Daily Capacity</h2>
                <p className="text-xs text-slate-500">Showing {activeDayObj?.dayName} capacity • Click a member name to filter tasks</p>
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                {canUseRebalance && (
                  <Button
                    type="button"
                    size="sm"
                    variant={isAnyMemberOverloadedOnActiveDay ? 'primary' : 'secondary'}
                    onClick={handleOpenSmartRebalance}
                    className={`gap-1.5 font-bold shadow-xs transition-all ${
                      isAnyMemberOverloadedOnActiveDay
                        ? 'bg-amber-600 hover:bg-amber-700 text-white dark:bg-amber-600 dark:hover:bg-amber-500 ring-2 ring-amber-400/40 animate-pulse'
                        : ''
                    }`}
                    title={
                      isAnyMemberOverloadedOnActiveDay
                        ? 'Overloaded members detected! Click to optimise workload.'
                        : 'Rebalance workload across team members for this date'
                    }
                  >
                    <Wand2 className="h-4 w-4" />
                    <span>Smart Rebalance</span>
                    {isAnyMemberOverloadedOnActiveDay && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-red-700 text-white font-extrabold ml-0.5">
                        Overloaded
                      </span>
                    )}
                  </Button>
                )}

                <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-1">
                  {rollingDays.map((day: any) => {
                    const isSelected = selectedDay !== 'ALL' && activeDayObj.dateKey === day.dateKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        onClick={() => setSelectedDay(day.dateKey)}
                        aria-label={day.shortLabel}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedDay('ALL')}
                    aria-label="All Dates"
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-all ${
                      selectedDay === 'ALL'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    All Dates
                  </button>
                </div>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2 2xl:grid-cols-3">
              {membersWorkload.map((m: any) => {
                const dayData = m.dailyCapacity?.[activeDayObj.dateKey] || m.dailyCapacity?.[activeDayObj.dayKey];
                const displayAllocated = dayData?.allocatedHours ?? m.allocatedHours ?? 0;
                const displayAvailable = dayData?.availableHours ?? m.availableHours ?? 0;
                const displayTasks = dayData?.taskCount ?? m.taskCount ?? 0;
                const displayProject = dayData?.projectHours ?? m.projectTaskHours ?? 0;
                const displayRecurring = dayData?.recurringHours ?? m.recurringCommittedHours ?? 0;
                const displayCompleted = dayData?.completedHours ?? 0;
                const displayCompletedTasks = dayData?.completedTaskCount ?? 0;
                const displayRollover = dayData?.rolloverHours ?? m.rolloverHours ?? 0;
                const displayOtherTeam = dayData?.otherTeamHours ?? m.otherTeamHours ?? 0;
                const displayThisTeam = dayData?.thisTeamHours ?? m.thisTeamHours ?? 0;
                const displayUtilPercent = dayData?.utilPercent ?? (displayAvailable > 0 ? Math.round((displayAllocated / displayAvailable) * 100) : 0);
                const activeRemainingHours = Math.round((displayProject + displayRecurring) * 10) / 10;

                const shiftRunway = activeDayObj?.isToday
                  ? calculateShiftRunway({
                      shiftStart: m.user.shiftStart,
                      shiftEnd: m.user.shiftEnd,
                      lunchMinutes: m.user.lunchMinutes,
                      activeHours: activeRemainingHours,
                    })
                  : null;

                let barColor = 'bg-emerald-500';
                if (displayUtilPercent > 70 && displayUtilPercent <= 95) barColor = 'bg-amber-500';
                if (displayUtilPercent > 95) barColor = 'bg-red-500';

                const isMemberSelected = filters.assignedTo === m.user.id || (filters.assignedTo === 'me' && m.user.id === currentUser?.id);
                const memberTasks = m.tasks || teamTasks.filter((t: any) =>
                  t.assignedToId === m.user.id ||
                  t.assignedTo?.id === m.user.id ||
                  t.collaborators?.some((c: any) => c.userId === m.user.id || c.user?.id === m.user.id)
                );
                const hasActiveTask = memberTasks.some((t: any) => {
                  if (t.status === 'IN_PROGRESS') return true;
                  if (t.collaborators && Array.isArray(t.collaborators)) {
                    const myCollab = t.collaborators.find((c: any) => c.userId === m.user.id || c.user?.id === m.user.id);
                    if (myCollab && myCollab.status === 'IN_PROGRESS') return true;
                  }
                  return false;
                });
                const isOnLeave = isUserOnLeaveOnDate(m.user, new Date());
                
                return (
                  <div
                    key={m.user.id}
                    className={`rounded-2xl border p-6 space-y-4 transition-all duration-200 ${
                      isMemberSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-500 bg-indigo-50/20 dark:bg-indigo-950/20 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    {/* Member Identity & Shift Header */}
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleMemberFilter(m.user.id)}
                        className="flex items-start gap-3.5 text-left group cursor-pointer focus:outline-none flex-1 min-w-0"
                        title={isMemberSelected ? 'Click to clear task filter' : `Click to filter tasks for ${m.user.name}`}
                        aria-label={`${m.user.name}${isMemberSelected ? ' (active filter, click to clear)' : ''}`}
                      >
                        <div className="shrink-0 mt-0.5">
                          <Avatar name={m.user.name} src={m.user.profileImage} size="lg" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {m.user.name}
                            </h3>
                            {isMemberSelected && (
                              <span className="px-2 py-0.5 rounded-full text-xxs font-semibold bg-indigo-600 text-white shadow-2xs">
                                Viewing Tasks
                              </span>
                            )}
                            {isOnLeave ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-semibold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shadow-2xs">
                                <span>🏖️ On Leave</span>
                              </span>
                            ) : !hasActiveTask ? (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shadow-2xs"
                                title={`${m.user.name} has no task currently in progress`}
                                data-testid={`no-active-task-${m.user.id}`}
                              >
                                <AlertCircle className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>No Active Task</span>
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {m.user.shiftStart || '09:00'} - {m.user.shiftEnd || '17:00'} • {m.user.lunchMinutes ?? 60}m lunch ({formatDuration(m.weeklyBreakHours ?? 5.0)}/wk break)
                            </p>
                            {/* Shift Runway Pacing Chip (Today view) */}
                            {shiftRunway && (
                              <div>
                                {shiftRunway.isOverrun ? (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-bold bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shadow-2xs animate-pulse"
                                    title={shiftRunway.label}
                                  >
                                    <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                                    <span>⚠️ Overrun Risk: +{formatDuration(shiftRunway.overrunMinutes / 60)}</span>
                                  </span>
                                ) : shiftRunway.pacingState === 'DURING_SHIFT' ? (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs"
                                    title={shiftRunway.label}
                                  >
                                    <span className="relative flex h-1.5 w-1.5">
                                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                                    </span>
                                    <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                    <span>🟢 Free Runway: {formatDuration(shiftRunway.runwayMinutes / 60)} left</span>
                                  </span>
                                ) : shiftRunway.pacingState === 'BEFORE_SHIFT' ? (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                                    title={shiftRunway.label}
                                  >
                                    <Clock className="w-3 h-3 text-slate-500 shrink-0" />
                                    <span>{shiftRunway.label}</span>
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xxs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                                    title={shiftRunway.label}
                                  >
                                    <CheckCircle2 className="w-3 h-3 text-slate-500 shrink-0" />
                                    <span>{shiftRunway.label}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </div>

                    {/* Workload Breakdown Pills */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                        title={formatDurationDetailed(displayAllocated)}
                      >
                        {formatHours(displayAllocated)} Day
                        {displayCompleted > 0 && (
                          <span className="ml-1 text-[11px] font-normal text-emerald-600 dark:text-emerald-400">
                            ({formatHours(displayCompleted)} done • {formatHours(activeRemainingHours)} active)
                          </span>
                        )}
                      </span>
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                        title="Total allocated workload across all active tasks"
                      >
                        {formatHours(m.allocatedHours ?? displayAllocated)} Total
                      </span>
                      {displayRollover > 0 && (
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-xxs font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/80 shadow-2xs"
                          title={`${formatDurationDetailed(displayRollover)} rolled over from earlier dates`}
                        >
                          ⚠️ {formatHours(displayRollover)} rollover
                        </span>
                      )}
                      {displayRecurring > 0 && (
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-xxs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60"
                          title={`${formatDurationDetailed(displayProject)} tasks + ${formatDurationDetailed(displayRecurring)} recurring`}
                        >
                          {formatHours(displayProject)} tasks + {formatHours(displayRecurring)} recurring
                        </span>
                      )}
                      {displayOtherTeam > 0 && m.isMultiTeam !== false && (
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-xxs font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                          title={`${formatDurationDetailed(displayThisTeam)} this team, ${formatDurationDetailed(displayOtherTeam)} other teams`}
                        >
                          {formatHours(displayThisTeam)} this team • {formatHours(displayOtherTeam)} other teams
                        </span>
                      )}
                    </div>

                    <CapacityBarMeter
                      completedHours={Number(displayCompleted.toFixed(1))}
                      committedHours={Number(displayProject.toFixed(1))}
                      recurringHours={Number(displayRecurring.toFixed(1))}
                      totalAvailableHours={displayAvailable}
                      showLegend={false}
                    />
                    <div className="grid grid-cols-5 text-center text-xs">
                      <div title={formatDurationDetailed(displayAllocated)}>
                        <p className="text-slate-400">Allocated</p>
                        <p className="font-bold">{formatHours(displayAllocated)}</p>
                      </div>
                      <div title={`Completed: ${formatDurationDetailed(displayCompleted)} (${displayCompletedTasks} tasks)`}>
                        <p className="text-slate-400">Completed</p>
                        <p className="font-bold text-emerald-600 dark:text-emerald-400">{formatHours(displayCompleted)}</p>
                      </div>
                      <div title={`Active: ${formatDurationDetailed(activeRemainingHours)}`}>
                        <p className="text-slate-400">Active</p>
                        <p className="font-bold text-indigo-600 dark:text-indigo-400">{formatHours(activeRemainingHours)}</p>
                      </div>
                      <div title={`Shift hours: ${m.user.shiftStart || '09:00'} - ${m.user.shiftEnd || '17:00'}`}>
                        <p className="text-slate-400">Shift End</p>
                        <p className="font-bold text-slate-700 dark:text-slate-300">{m.user.shiftEnd || '17:00'}</p>
                      </div>
                      <div title={`${displayCompletedTasks} completed + ${displayTasks} active tasks`}>
                        <p className="text-slate-400">Tasks</p>
                        <p className="font-bold">{displayTasks + displayCompletedTasks}</p>
                      </div>
                    </div>

                    {/* Member Active Skills Tags */}
                    {skillsModuleEnabled && m.user.skills && m.user.skills.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        {m.user.skills.slice(0, 4).map((sk: any) => (
                          <SkillIcon
                            key={sk.id}
                            icon={sk.icon}
                            name={sk.name}
                            description={sk.description}
                            size="xs"
                            showBadge
                          />
                        ))}
                        {m.user.skills.length > 4 && (
                          <span
                            title={m.user.skills.slice(4).map((sk: any) => sk.name).join(', ')}
                            className="px-1.5 py-0.5 rounded text-xxs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 cursor-help"
                          >
                            +{m.user.skills.length - 4}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Dedicated Action Row / Footer */}
                    <div className="flex items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800/60">
                      <Link
                        href={`/dashboard/member/${m.user.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-semibold rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors flex-1 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        title={`View schedule for ${m.user.name}`}
                        aria-label={`View schedule for ${m.user.name}`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Schedule</span>
                      </Link>
                      <Button
                        variant="secondary"
                        size="xs"
                        className="px-2 py-1.5 rounded-xl text-xs flex-1"
                        aria-label={`Edit Shift for ${m.user.name}`}
                        title={`Edit Shift for ${m.user.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenShiftModal(m.user);
                        }}
                      >
                        <Clock className="w-3.5 h-3.5 mr-1" />
                        Shift
                      </Button>
                      {isManagement && skillsModuleEnabled && (
                        <Button
                          variant="secondary"
                          size="xs"
                          className="px-2 py-1.5 rounded-xl text-xs flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            setUserToEditSkills(m.user);
                          }}
                          title={`Manage skills for ${m.user.name}`}
                        >
                          <Award className="w-3.5 h-3.5 mr-1 text-indigo-500" />
                          Skills
                        </Button>
                      )}
                      {canUseRebalance && (
                        <Button
                          variant="secondary"
                          size="xs"
                          data-testid={`reassign-day-${m.user.id}`}
                          disabled={selectedDay === 'ALL'}
                          className="px-2 py-1.5 rounded-xl text-xs flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReassignDayMember({ id: m.user.id, name: m.user.name });
                          }}
                          title={
                            selectedDay === 'ALL'
                              ? 'Select a specific day to reassign tasks'
                              : `Reassign ${m.user.name}'s tasks for ${activeDayObj?.fullLabel || activeDayObj?.dateKey}`
                          }
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 mr-1 text-indigo-500" />
                          Reassign Day
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Team Tasks Section */}
          <div id="team-tasks-section" className="space-y-4 pt-6 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="text-lg font-bold">Team Tasks ({filteredTasks.length})</h2>
                {selectedDay !== 'ALL' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                    <span>Showing tasks for {activeDayObj?.dayName || activeDayObj?.fullLabel || selectedDay}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedDay('ALL')}
                      className="ml-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-200 font-bold cursor-pointer"
                      aria-label="Clear day filter"
                    >
                      ✕ Show All Week
                    </button>
                  </span>
                )}
                {filters.assignedTo && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                    <span>
                      Filtered by: <strong>{membersWorkload.find((m: any) => m.user.id === filters.assignedTo)?.user.name || (filters.assignedTo === 'me' ? (currentUser?.name || 'Assigned to Me') : 'Member')}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, assignedTo: '' }))}
                      className="ml-1 text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-200 font-bold cursor-pointer"
                      aria-label="Clear member filter"
                    >
                      ✕ Clear filter
                    </button>
                  </span>
                )}
              </div>
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 p-1 bg-slate-50 dark:bg-slate-900/60">
                <button
                  type="button"
                  onClick={() => handleViewModeChange('board')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${viewMode === 'board' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                >
                  Board
                </button>
                <button
                  type="button"
                  onClick={() => handleViewModeChange('list')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
                >
                  List
                </button>
              </div>
            </div>

            <TaskFilters
              filters={filters}
              onChange={setFilters}
              categories={categories}
              teams={teams}
              users={membersWorkload.map((m: any) => m.user)}
              currentUserId={currentUser?.id}
              showAssignee={true}
              showTeam={false}
              showTimeframe={false}
            />

            {viewMode === 'list' ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 overflow-hidden shadow-xs">
                <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Task</th>
                      <th className="py-3 px-4">Assignee</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Due Date & Time</th>
                      <th className="py-3 px-4">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {filteredTasks.map((task) => {
                      const dueDateObj = task.dueDate ? new Date(task.dueDate) : null;
                      const isValidDate = dueDateObj && !isNaN(dueDateObj.getTime());
                      const isOverdue = isValidDate && dueDateObj < new Date() && task.status !== 'COMPLETE';

                      return (
                        <tr key={task.id} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                            <div className="flex items-center gap-2">
                              {task.isProjectedRecurring && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                  ↻ Projected Recurring
                                </span>
                              )}
                              <Link href={`/tasks/${resolveTaskTargetId(task)}`} className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                                {task.title}
                              </Link>
                              <TaskDependencyIndicator
                                taskId={resolveTaskTargetId(task)}
                                taskStatus={task.status}
                                blockedBy={task.blockedBy}
                                blocking={task.blocking}
                              />
                              <TaskCollaboratorIndicator
                                taskId={resolveTaskTargetId(task)}
                                collaborators={task.collaborators}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4">{task.assignedTo?.name || 'Unassigned'}</td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <StatusBadge status={task.status} />
                              {!task.isProjectedRecurring && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTask(task)}
                                    title="Quick edit task"
                                    aria-label={`Edit task ${task.title}`}
                                    data-testid={`quick-edit-task-${task.id}`}
                                    className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <TaskQuickStatusMenu
                                    task={task}
                                    onStatusChange={(newStatus) => handleTaskStatusChange(task.id, newStatus)}
                                  />
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4"><PriorityBadge priority={task.priority} /></td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            {isValidDate ? (
                              <div className="flex flex-col">
                                <span className={`font-medium ${isOverdue ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-900 dark:text-slate-100'}`}>
                                  {dueDateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                </span>
                                <span className={`text-xxs ${isOverdue ? 'text-red-500 dark:text-red-400 font-semibold' : 'text-slate-500 dark:text-slate-400'}`}>
                                  {dueDateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {formatDuration(task.estimatedHours)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {filteredTasks.length > 0 && (
                    <tfoot className="bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <tr>
                        <td colSpan={5} className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                          Total Duration ({filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'})
                        </td>
                        <td className="py-3 px-4 text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          {formatDuration(totalFilteredDuration)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto pb-4 pt-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                <div className={`flex md:grid gap-4 ${getGridColsClass(activeStatuses.length)} items-start`}>
                  {activeStatuses.map((st) => {
                    const columnTasks = filteredTasks.filter((t) => t.status === st.key);
                    const limit = columnLimits[st.key] || 10;
                    const visibleTasks = columnTasks.slice(0, limit);
                    const hasMore = columnTasks.length > limit;

                    return (
                      <div
                        key={st.key}
                        className="w-[280px] min-w-[270px] md:w-auto shrink-0 snap-start p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                          <h3 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300">{st.title}</h3>
                          <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-xxs font-bold text-slate-700 dark:text-slate-300">
                            {columnTasks.length}
                          </span>
                        </div>
                        <div className="space-y-3">
                          {visibleTasks.length === 0 ? (
                            <p className="text-xs text-slate-400 dark:text-slate-500 italic text-center py-4">No tasks</p>
                          ) : (
                            visibleTasks.map((task) => (
                              <TaskCard
                                key={task.id}
                                task={task}
                                onStatusChange={(newStatus) => handleTaskStatusChange(task.id, newStatus)}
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
                                setColumnLimits((prev) => ({
                                  ...prev,
                                  [st.key]: (prev[st.key] || 10) + 10,
                                }))
                              }
                              className="w-full py-1.5 px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs transition-colors"
                            >
                              Display next 10 tasks
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setColumnLimits((prev) => ({
                                  ...prev,
                                  [st.key]: columnTasks.length,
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
            )}

            {/* Team Tasks Duration & Count Summary Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 shadow-2xs">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Total Team Tasks:
                </span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
                </span>
                {selectedDay !== 'ALL' && (
                  <>
                    <span>•</span>
                    <span className="font-medium text-indigo-600 dark:text-indigo-400">
                      {activeDayObj?.fullLabel || selectedDay}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">Total Duration:</span>
                <span data-testid="team-tasks-total-duration" className="inline-flex items-center gap-1.5 font-mono font-bold text-xs sm:text-sm text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 px-3 py-1 rounded-lg">
                  <Clock className="w-3.5 h-3.5 text-indigo-500" />
                  {formatDuration(totalFilteredDuration)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <ShiftEditorModal
        isOpen={!!userToEditShift}
        onClose={() => setUserToEditShift(null)}
        user={userToEditShift}
        onSuccess={async () => {
          if (selectedTeamId) {
            const data = await api.get(`/api/workload/team/${selectedTeamId}`);
            setWorkloadData(data);
          }
        }}
      />

      <MemberSkillsModal
        isOpen={!!userToEditSkills}
        onClose={() => setUserToEditSkills(null)}
        user={userToEditSkills}
        availableSkills={availableSkills}
        onSuccess={async () => {
          if (selectedTeamId === 'ALL') {
            try {
              const data = await api.get('/api/operations/teams');
              setAllTeamsData(data);
            } catch (err) {
              console.error(err);
            }
          } else if (selectedTeamId) {
            try {
              const data = await api.get(`/api/workload/team/${selectedTeamId}`);
              setWorkloadData(data);
            } catch (err) {
              console.error(err);
            }
          }
        }}
      />

      {allocatingTask && (
        <Modal
          isOpen={true}
          onClose={() => setAllocatingTask(null)}
          title={`Allocate Task: ${allocatingTask.title}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Select an eligible team member to assign this unallocated task to.
            </p>
            <Select
              label="Assign To Member *"
              value={selectedAssigneeForAllocate}
              onChange={(e) => setSelectedAssigneeForAllocate(e.target.value)}
              options={[
                { label: 'Select a member...', value: '' },
                ...[...membersWorkload]
                  .sort((a: any, b: any) => (a.user?.name || '').localeCompare(b.user?.name || '', undefined, { sensitivity: 'base' }))
                  .map((m: any) => ({
                    label: `${m.user.name}${isUserOnLeaveOnDate(m.user, allocatingTask.dueDate) ? ' [🏖️ On Leave]' : ''}`,
                    value: m.user.id,
                  })),
              ]}
            />
            {(() => {
              const selectedUser = membersWorkload.find((m: any) => m.user.id === selectedAssigneeForAllocate)?.user;
              if (selectedUser && isUserOnLeaveOnDate(selectedUser, allocatingTask.dueDate)) {
                return (
                  <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300 space-y-1 animate-in fade-in">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Assignee Annual Leave Warning</span>
                    </div>
                    <p>
                      <strong>{selectedUser.name}</strong> is scheduled on leave during this task&apos;s due date.
                    </p>
                  </div>
                );
              }
              return null;
            })()}
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={() => setAllocatingTask(null)}>
                Cancel
              </Button>
              <Button
                disabled={!selectedAssigneeForAllocate || isAllocating}
                isLoading={isAllocating}
                onClick={async () => {
                  setIsAllocating(true);
                  try {
                    await api.patch(`/api/tasks/${allocatingTask.id}`, {
                      assignedToId: selectedAssigneeForAllocate,
                    });
                    setAllocatingTask(null);
                    setSelectedAssigneeForAllocate('');
                    if (selectedTeamId) {
                      const data = await api.get(`/api/workload/team/${selectedTeamId}`);
                      setWorkloadData(data);
                    }
                  } catch (err) {
                    console.error('Failed to allocate task:', err);
                  } finally {
                    setIsAllocating(false);
                  }
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Team Modal for Managers / Admins */}
      <Modal
        isOpen={isEditTeamModalOpen}
        onClose={() => setIsEditTeamModalOpen(false)}
        title="Edit Team Icon & Details"
      >
        <form onSubmit={handleSaveEditTeam} className="space-y-4">
          <Input
            label="Team Name *"
            value={editTeamName}
            onChange={(e) => setEditTeamName(e.target.value)}
            required
          />

          <IconPicker
            label="Team Icon"
            value={editTeamIcon}
            onChange={setEditTeamIcon}
            options={TEAM_ICONS}
            modalTitle="Choose Team Icon"
            colorScheme="indigo"
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsEditTeamModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSavingTeam}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Smart Workload Rebalance Modal for Managers */}
      <SmartRebalanceModal
        isOpen={isRebalanceModalOpen}
        onClose={() => setIsRebalanceModalOpen(false)}
        onApply={handleApplyRebalance}
        plan={rebalancePlan}
        isLoading={isLoadingRebalancePlan}
        isApplying={isApplyingRebalance}
      />

      {/* Reassign Day Slide-Over Drawer */}
      <ReassignDayDrawer
        isOpen={Boolean(reassignDayMember)}
        onClose={() => setReassignDayMember(null)}
        teamId={selectedTeamId}
        member={reassignDayMember}
        date={activeDayObj?.dateKey || ''}
        dayLabel={activeDayObj?.fullLabel || activeDayObj?.dayName}
        onApplied={async (count, memberName) => {
          if (selectedTeamId && selectedTeamId !== 'ALL') {
            const updated = await api.get(`/api/workload/team/${selectedTeamId}`);
            setWorkloadData(updated);
          }
          setToastMessage({
            text: `Reassigned ${count} ${count === 1 ? 'task' : 'tasks'} from ${memberName}`,
            variant: 'success',
          });
          setReassignDayMember(null);
        }}
      />

      {/* Side-by-Side Task Quick Edit Drawer */}
      <TaskDrawer
        isOpen={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        onSuccess={() => {
          setEditingTask(null);
          if (selectedTeamId && selectedTeamId !== 'ALL') {
            api.get(`/api/workload/team/${selectedTeamId}`)
              .then((data) => setWorkloadData(data))
              .catch(console.error);
          }
        }}
        mode="edit"
        initialTask={editingTask}
        currentUser={currentUser}
      />

      {/* Action Toast Feedback */}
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
