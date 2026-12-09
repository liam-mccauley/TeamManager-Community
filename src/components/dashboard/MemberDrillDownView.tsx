'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Avatar from '@/components/ui/Avatar';
import StatusBadge from '@/components/tasks/StatusBadge';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ShiftEditorModal from '@/components/users/ShiftEditorModal';
import { api } from '@/lib/api';
import { sortMembersAlphabetically } from '@/lib/sort-helpers';
import { formatDuration, formatHours, formatDurationDetailed } from '@/lib/duration';
import { resolveTaskTargetId } from '@/lib/recurrence';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Clock,
  Mail,
  UserCheck,
  CheckSquare,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Shield,
  Briefcase,
  X,
  CheckCircle2,
  AlertCircle,
  Square,
  Trash2,
  ArrowRight,
  Loader2,
} from 'lucide-react';

export interface MemberDrillDownProps {
  member: {
    id: string;
    name: string;
    email: string;
    role: string;
    shiftStart: string;
    shiftEnd: string;
    workingDays: string | string[];
    hoursPerWeek: number;
    lunchMinutes?: number;
    profileImage?: string | null;
    company?: { name: string };
    teams?: Array<{ team: { id: string; name: string } }>;
    leaveStart?: string | null;
    leaveEnd?: string | null;
    leaveReason?: string | null;
  };
  initialTasks: any[];
  eligibleAssignees: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    leaveStart?: string | null;
    leaveEnd?: string | null;
    leaveReason?: string | null;
  }>;
  initialSchedule?: {
    date: string;
    shiftStart: string;
    shiftEnd: string;
    tasks: any[];
    freeSlots: any[];
  } | null;
}

export default function MemberDrillDownView({
  member,
  initialTasks,
  eligibleAssignees,
  initialSchedule,
}: MemberDrillDownProps) {
  const [tasks, setTasks] = useState<any[]>(initialTasks);
  const [selectedDate, setSelectedDate] = useState<string>(
    initialSchedule?.date || new Date().toISOString().split('T')[0]
  );
  const [schedule, setSchedule] = useState<any>(initialSchedule);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState(false);
  
  // Reassignment Modal State
  const [selectedTaskToReassign, setSelectedTaskToReassign] = useState<any | null>(null);
  const [newAssigneeId, setNewAssigneeId] = useState<string>('');
  const [isReassigning, setIsReassigning] = useState(false);
  const [reassignSuccessMsg, setReassignSuccessMsg] = useState<string | null>(null);
  const [reassignErrorMsg, setReassignErrorMsg] = useState<string | null>(null);

  const [memberLeave, setMemberLeave] = useState<{
    start: string | null;
    end: string | null;
    reason: string | null;
  }>({
    start: member.leaveStart || null,
    end: member.leaveEnd || null,
    reason: member.leaveReason || null,
  });

  // Shift Management State
  const [shiftStart, setShiftStart] = useState(member.shiftStart || '09:00');
  const [shiftEnd, setShiftEnd] = useState(member.shiftEnd || '17:00');
  const [hoursPerWeek, setHoursPerWeek] = useState(member.hoursPerWeek || 40);
  const [lunchMinutes, setLunchMinutes] = useState(member.lunchMinutes ?? 60);

  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);

  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [modalLeaveStart, setModalLeaveStart] = useState(member.leaveStart || '');
  const [modalLeaveEnd, setModalLeaveEnd] = useState(member.leaveEnd || '');
  const [modalLeaveReason, setModalLeaveReason] = useState(member.leaveReason || '');
  const [leaveOverlappingTasks, setLeaveOverlappingTasks] = useState<any[]>([]);
  const [isLoadingLeaveTasks, setIsLoadingLeaveTasks] = useState(false);
  const [selectedLeaveTaskIds, setSelectedLeaveTaskIds] = useState<string[]>([]);
  const [bulkReassignColleagueId, setBulkReassignColleagueId] = useState('');
  const [isSavingLeave, setIsSavingLeave] = useState(false);
  const [leaveModalMsg, setLeaveModalMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Fetch overlapping tasks when modal dates change
  useEffect(() => {
    if (!isLeaveModalOpen || !modalLeaveStart || !modalLeaveEnd) {
      setLeaveOverlappingTasks([]);
      setSelectedLeaveTaskIds([]);
      return;
    }

    const fetchTasks = async () => {
      setIsLoadingLeaveTasks(true);
      try {
        const data = await api.get(`/api/users/${member.id}/leave?start=${modalLeaveStart}&end=${modalLeaveEnd}`);
        const loadedTasks = data?.tasks || [];
        setLeaveOverlappingTasks(loadedTasks);
        setSelectedLeaveTaskIds(loadedTasks.map((t: any) => t.id));
      } catch (err) {
        console.error('Failed to load member leave tasks:', err);
      } finally {
        setIsLoadingLeaveTasks(false);
      }
    };

    fetchTasks();
  }, [isLeaveModalOpen, modalLeaveStart, modalLeaveEnd, member.id]);

  // Derived eligible colleagues for bulk reassignment
  const bulkEligibleColleagues = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email: string }>();
    leaveOverlappingTasks.forEach((task) => {
      if (task.team?.members) {
        task.team.members.forEach((m: any) => {
          if (m.user && m.user.id !== member.id) {
            map.set(m.user.id, m.user);
          }
        });
      }
      if (task.team?.manager && task.team.manager.id !== member.id) {
        map.set(task.team.manager.id, task.team.manager);
      }
    });
    if (map.size === 0) {
      eligibleAssignees.filter((a) => a.id !== member.id).forEach((a) => map.set(a.id, a));
    }
    return sortMembersAlphabetically(Array.from(map.values()));
  }, [leaveOverlappingTasks, eligibleAssignees, member.id]);

  // Parse working days
  const parsedWorkingDays = Array.isArray(member.workingDays)
    ? member.workingDays
    : typeof member.workingDays === 'string'
    ? (() => {
        try {
          return JSON.parse(member.workingDays);
        } catch {
          return ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        }
      })()
    : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  // Compute current week boundaries (Monday to next Monday)
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const weekStart = new Date(now);
  weekStart.setDate(diff);
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);

  // Active tasks due within this week
  const thisWeekTasks = tasks.filter((t) => {
    if (t.status === 'COMPLETE') return false;
    const d = new Date(t.dueDate);
    return d >= weekStart && d < weekEnd;
  });

  const weeklyAllocatedHours = thisWeekTasks.reduce(
    (sum, t) => sum + (t.estimatedHours || 0.5),
    0
  );

  const totalBacklogHours = tasks
    .filter((t) => t.status !== 'COMPLETE')
    .reduce((sum, t) => sum + (t.estimatedHours || 0.5), 0);

  const utilPercent = member.hoursPerWeek > 0
    ? Math.min(150, Math.round((weeklyAllocatedHours / member.hoursPerWeek) * 100))
    : 0;

  let barColor = 'bg-emerald-500';
  if (utilPercent > 70 && utilPercent <= 90) barColor = 'bg-amber-500';
  if (utilPercent > 90) barColor = 'bg-red-500';

  // Check if chosen new assignee in single reassignment modal has a leave conflict
  const targetAssigneeLeaveConflict = useMemo(() => {
    if (!newAssigneeId || !selectedTaskToReassign) return null;
    const target = eligibleAssignees.find((a) => a.id === newAssigneeId);
    if (!target || !target.leaveStart || !target.leaveEnd) return null;

    const taskDueDate = new Date(selectedTaskToReassign.dueDate);
    const leaveStart = new Date(target.leaveStart);
    const leaveEnd = new Date(target.leaveEnd);
    leaveStart.setHours(0, 0, 0, 0);
    leaveEnd.setHours(23, 59, 59, 999);

    if (taskDueDate >= leaveStart && taskDueDate <= leaveEnd) {
      return {
        userName: target.name,
        leaveStart: leaveStart.toLocaleDateString(),
        leaveEnd: leaveEnd.toLocaleDateString(),
        reason: target.leaveReason,
      };
    }
    return null;
  }, [newAssigneeId, selectedTaskToReassign, eligibleAssignees]);

  // Navigate date for timeline
  const changeDate = async (offsetDays: number) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + offsetDays);
    const nextDateStr = current.toISOString().split('T')[0];
    setSelectedDate(nextDateStr);
    
    setIsLoadingSchedule(true);
    try {
      const data = await api.get(`/api/workload/user/${member.id}/schedule?date=${nextDateStr}`);
      setSchedule(data);
    } catch (err) {
      console.error('Failed to load schedule for date:', err);
    } finally {
      setIsLoadingSchedule(false);
    }
  };

  // Compute eligible assignees for the selected task's team
  const reassignEligibleAssignees = React.useMemo(() => {
    if (!selectedTaskToReassign) return [];
    const team = selectedTaskToReassign.team;
    if (team) {
      const membersMap = new Map<string, { id: string; name: string; email: string; role: string; leaveStart?: string | null; leaveEnd?: string | null; leaveReason?: string | null }>();
      if (team.members) {
        team.members.forEach((m: any) => {
          if (m.user && m.user.id !== member.id) {
            membersMap.set(m.user.id, m.user);
          }
        });
      }
      if (team.manager && team.manager.id !== member.id) {
        membersMap.set(team.manager.id, team.manager);
      }
      if (membersMap.size > 0) {
        return Array.from(membersMap.values());
      }
    }
    return eligibleAssignees.filter((a) => a.id !== member.id);
  }, [selectedTaskToReassign, eligibleAssignees, member.id]);

  const openReassignModal = (task: any) => {
    setSelectedTaskToReassign(task);
    setReassignSuccessMsg(null);
    setReassignErrorMsg(null);

    let validMembers: Array<{ id: string; name: string }> = [];
    if (task.team?.members) {
      task.team.members.forEach((m: any) => {
        if (m.user && m.user.id !== member.id) validMembers.push(m.user);
      });
    }
    if (task.team?.manager && task.team.manager.id !== member.id) {
      validMembers.push(task.team.manager);
    }
    if (validMembers.length === 0) {
      validMembers = eligibleAssignees.filter((a) => a.id !== member.id);
    }
    setNewAssigneeId(validMembers[0]?.id || '');
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskToReassign || !newAssigneeId) return;

    setIsReassigning(true);
    setReassignErrorMsg(null);
    setReassignSuccessMsg(null);

    try {
      await api.patch(`/api/tasks/${selectedTaskToReassign.id}/reassign`, {
        newAssigneeId,
      });

      const reassignedToMember = eligibleAssignees.find((a) => a.id === newAssigneeId);
      const assigneeName = reassignedToMember?.name || 'new assignee';

      // Update local task list
      setTasks((prev) => prev.filter((t) => t.id !== selectedTaskToReassign.id));
      setReassignSuccessMsg(`Task successfully reassigned to ${assigneeName}.`);

      // Refresh schedule
      try {
        const updatedSchedule = await api.get(
          `/api/workload/user/${member.id}/schedule?date=${selectedDate}`
        );
        setSchedule(updatedSchedule);
      } catch {
        // Ignore schedule refresh error
      }

      // Close modal after brief timeout
      setTimeout(() => {
        setSelectedTaskToReassign(null);
        setNewAssigneeId('');
      }, 1200);
    } catch (err: any) {
      console.error('Failed to reassign task:', err);
      setReassignErrorMsg(err.response?.data || err.message || 'Failed to reassign task.');
    } finally {
      setIsReassigning(false);
    }
  };

  const handleSaveMemberLeave = async (reassign: boolean) => {
    if (!modalLeaveStart || !modalLeaveEnd) {
      setLeaveModalMsg({ type: 'error', text: 'Please choose both Leave Start and Leave End dates.' });
      return;
    }
    if (new Date(modalLeaveStart) > new Date(modalLeaveEnd)) {
      setLeaveModalMsg({ type: 'error', text: 'Leave Start date cannot be after Leave End date.' });
      return;
    }
    if (reassign && selectedLeaveTaskIds.length > 0 && !bulkReassignColleagueId) {
      setLeaveModalMsg({ type: 'error', text: 'Please select a colleague to reassign the selected tasks to.' });
      return;
    }

    setIsSavingLeave(true);
    setLeaveModalMsg(null);

    try {
      await api.post(`/api/users/${member.id}/leave`, {
        leaveStart: modalLeaveStart,
        leaveEnd: modalLeaveEnd,
        leaveReason: modalLeaveReason,
      });

      if (reassign && selectedLeaveTaskIds.length > 0 && bulkReassignColleagueId) {
        await api.post('/api/tasks/bulk-reassign', {
          taskIds: selectedLeaveTaskIds,
          newAssigneeId: bulkReassignColleagueId,
        });

        // Update local tasks
        setTasks((prev) => prev.filter((t) => !selectedLeaveTaskIds.includes(t.id)));
      }

      setMemberLeave({
        start: modalLeaveStart,
        end: modalLeaveEnd,
        reason: modalLeaveReason,
      });

      setLeaveModalMsg({
        type: 'success',
        text: reassign && selectedLeaveTaskIds.length > 0
          ? `Member leave scheduled and ${selectedLeaveTaskIds.length} tasks reallocated!`
          : 'Member leave updated successfully!',
      });

      setTimeout(() => {
        setIsLeaveModalOpen(false);
      }, 1200);
    } catch (err: any) {
      console.error('Failed to save member leave:', err);
      setLeaveModalMsg({ type: 'error', text: err.message || 'Failed to save member leave.' });
    } finally {
      setIsSavingLeave(false);
    }
  };

  const handleClearMemberLeave = async () => {
    setIsSavingLeave(true);
    setLeaveModalMsg(null);
    try {
      await api.post(`/api/users/${member.id}/leave`, { clearLeave: true });
      setMemberLeave({ start: null, end: null, reason: null });
      setModalLeaveStart('');
      setModalLeaveEnd('');
      setModalLeaveReason('');
      setLeaveOverlappingTasks([]);
      setSelectedLeaveTaskIds([]);
      setLeaveModalMsg({ type: 'success', text: 'Member leave cleared.' });
      setTimeout(() => {
        setIsLeaveModalOpen(false);
      }, 1000);
    } catch (err: any) {
      console.error('Failed to clear member leave:', err);
      setLeaveModalMsg({ type: 'error', text: err.message || 'Failed to clear leave.' });
    } finally {
      setIsSavingLeave(false);
    }
  };

  return (
    <div className="space-y-8 max-w-7xl">
      {/* Back Link */}
      <div className="flex items-center justify-between">
        <Link
          href="/team"
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Team Overview
        </Link>
      </div>

      {/* Confirmation Toast if Reassigned */}
      {reassignSuccessMsg && !selectedTaskToReassign && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm font-semibold text-emerald-800 dark:text-emerald-300 shadow-xs animate-fade-in">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{reassignSuccessMsg}</span>
        </div>
      )}

      {/* Member Profile Hero Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-linear-to-tr from-white via-slate-50 to-indigo-50/40 dark:from-slate-900 dark:via-slate-900/90 dark:to-indigo-950/30 p-6 sm:p-8 shadow-md transition-colors duration-150">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-indigo-500/30 bg-gradient-to-tr from-indigo-600 to-purple-600 text-2xl font-black text-white shadow-md shadow-indigo-600/20 shrink-0">
              {member.name ? member.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {member.name}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold border bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30">
                  <Shield className="h-3.5 w-3.5" />
                  {member.role.replace('_', ' ')}
                </span>
                {memberLeave.start && memberLeave.end && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold border bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                    🏖️ On Leave: {new Date(memberLeave.start).toLocaleDateString()} – {new Date(memberLeave.end).toLocaleDateString()}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <Mail className="h-3.5 w-3.5" />
                {member.email}
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 pt-1">
                <span className="flex items-center gap-1.5 font-medium">
                  <Clock className="h-3.5 w-3.5 text-indigo-500" />
                  Shift: {shiftStart} - {shiftEnd} ({formatDuration(hoursPerWeek)}/wk • {lunchMinutes}m break)
                </span>
                <button
                  type="button"
                  onClick={() => setIsShiftModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-xs font-semibold transition-colors"
                >
                  Edit Shift
                </button>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="flex items-center gap-1.5 font-medium">
                  <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                  {member.teams?.map((t) => t.team.name).join(', ') || 'No Team'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Metrics Bar & Controls */}
          <div className="w-full lg:w-80 bg-white/80 dark:bg-slate-950/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-500 dark:text-slate-400">Weekly Capacity</span>
              <span className="font-bold text-slate-900 dark:text-white">{utilPercent}% Utilised</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full ${barColor} transition-all duration-500 rounded-full`}
                style={{ width: `${Math.min(100, utilPercent)}%` }}
              />
            </div>
            <div className="grid grid-cols-4 gap-2 text-center pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <p className="text-slate-400 text-xxs uppercase font-semibold">Allocated</p>
                <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5" title={formatDurationDetailed(weeklyAllocatedHours)}>
                  {formatHours(weeklyAllocatedHours)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-xxs uppercase font-semibold">Capacity</p>
                <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5" title={formatDurationDetailed(hoursPerWeek)}>
                  {formatHours(hoursPerWeek)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-xxs uppercase font-semibold">Break/Wk</p>
                <p className="font-bold text-amber-600 dark:text-amber-400 mt-0.5" title={formatDurationDetailed((lunchMinutes / 60) * 5)}>
                  {formatHours((lunchMinutes / 60) * 5)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-xxs uppercase font-semibold">Tasks</p>
                <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">{tasks.length}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsShiftModalOpen(true)}
                className="flex-1 text-xs font-semibold"
              >
                <Clock className="h-3.5 w-3.5 mr-1 text-indigo-500" />
                Edit Shift
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsLeaveModalOpen(true)}
                className="flex-1 text-xs font-semibold"
              >
                <CalendarIcon className="h-3.5 w-3.5 mr-1 text-amber-500" />
                {memberLeave.start ? 'Edit Member Leave' : 'Set Member Leave'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Schedule Timeline + Task Reallocation Panel */}
      <div className="grid gap-8 lg:grid-cols-3">
        {/* Left: Schedule & Timeline View */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Daily Shift Timeline
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => changeDate(-1)}
                  className="p-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                  aria-label="Previous Day"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => changeDate(1)}
                  className="p-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                  aria-label="Next Day"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="text-center py-1 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-100 dark:border-slate-800/80">
              <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {new Date(selectedDate + 'T00:00:00').toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </div>

            {isLoadingSchedule ? (
              <div className="py-12 text-center text-xs text-slate-400 animate-pulse">
                Loading member timeline...
              </div>
            ) : schedule?.tasks && schedule.tasks.length > 0 ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Scheduled Tasks</p>
                {schedule.tasks.map((st: any, idx: number) => {
                  const targetTaskId = st.task ? resolveTaskTargetId(st.task) : undefined;
                  const isProjected = Boolean(st.task?.isProjectedRecurring);
                  return (
                    <Link
                      key={idx}
                      href={targetTaskId ? `/tasks/${targetTaskId}` : '#'}
                      className="block p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white gap-2">
                        <span className="truncate max-w-[160px] flex items-center gap-1">
                          {isProjected && (
                            <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0" title="Projected Recurring Task">
                              ↻
                            </span>
                          )}
                          {st.task?.title || st.title || 'Task Block'}
                        </span>
                        <span className="text-indigo-600 dark:text-indigo-400 font-mono text-xxs shrink-0">{st.start} - {st.end}</span>
                      </div>
                      <div className="flex items-center justify-between text-xxs text-slate-500 dark:text-slate-400">
                        <span>Duration: {formatDuration(st.task?.estimatedHours || 1)}</span>
                        {isProjected && (
                          <span className="inline-flex items-center rounded bg-indigo-100 dark:bg-indigo-950/60 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700 dark:text-indigo-300">
                            Projected Recurring
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}

                {schedule.freeSlots && schedule.freeSlots.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Available Free Time</p>
                    {schedule.freeSlots.map((fs: any, idx: number) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg border border-dashed border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/30 dark:bg-emerald-950/10 flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300"
                      >
                        <span className="font-semibold text-xxs">Free Slot</span>
                        <span className="font-mono text-xxs">{fs.start} - {fs.end}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center space-y-2">
                <Clock className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">No scheduled tasks for this date.</p>
                <p className="text-xxs text-slate-400 dark:text-slate-500">Full shift capacity is currently free.</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Assigned Tasks & Quick Reallocation List */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 shadow-xs backdrop-blur-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckSquare className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  Assigned Tasks & Reallocation ({tasks.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Reassign tasks directly to other team members to balance workloads.
                </p>
              </div>
            </div>

            {tasks.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <CheckSquare className="h-10 w-10 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No tasks currently assigned</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{member.name} has no open operations tasks.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {tasks.map((task) => {
                  const isOverdue = task.status !== 'COMPLETE' && new Date(task.dueDate) < new Date();
                  return (
                    <div
                      key={task.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border transition-all ${
                        isOverdue
                          ? 'border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/tasks/${task.id}`}
                            className="font-bold text-sm text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors truncate"
                          >
                            {task.title}
                          </Link>
                          {isOverdue && (
                            <span className="rounded bg-red-100 dark:bg-red-500/20 px-1.5 py-0.5 text-xxs font-bold text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Due: {new Date(task.dueDate).toLocaleDateString()} • {formatDuration(task.estimatedHours || 0.5)} est. • {task.team?.name || 'General'}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                        <PriorityBadge priority={task.priority} />
                        <StatusBadge status={task.status} />
                        
                        <button
                          type="button"
                          onClick={() => openReassignModal(task)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-all shadow-xs"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Reassign
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reassign Modal */}
      {selectedTaskToReassign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Reallocate Task</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTaskToReassign(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Target Task</p>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedTaskToReassign.title}</p>
                <p className="text-xs text-slate-500">Currently assigned to: {member.name}</p>
              </div>
            </div>

            {reassignErrorMsg && (
              <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-xs font-semibold text-red-700 dark:text-red-300">
                {reassignErrorMsg}
              </div>
            )}

            {reassignSuccessMsg && (
              <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>{reassignSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleReassignSubmit} className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                  Select New Assignee
                </label>
                <Select
                  value={newAssigneeId}
                  onChange={(e) => setNewAssigneeId(e.target.value)}
                  disabled={reassignEligibleAssignees.length === 0}
                  options={
                    reassignEligibleAssignees.length === 0
                      ? [{ label: 'No other members in this team', value: '' }]
                      : [
                          { label: 'Select team member...', value: '' },
                          ...reassignEligibleAssignees.map((a) => ({
                            label: `${a.name} (${a.role.replace('_', ' ')})${a.leaveStart && a.leaveEnd ? ' [🏖️ On Leave]' : ''}`,
                            value: a.id,
                          })),
                        ]
                  }
                />
              </div>

              {/* Real-time Leave Conflict Warning */}
              {targetAssigneeLeaveConflict && (
                <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-800 dark:text-amber-300 space-y-1 animate-in fade-in">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Annual Leave Conflict Notice</span>
                  </div>
                  <p>
                    <strong>{targetAssigneeLeaveConflict.userName}</strong> is scheduled on leave from{' '}
                    {targetAssigneeLeaveConflict.leaveStart} to {targetAssigneeLeaveConflict.leaveEnd}.
                    {targetAssigneeLeaveConflict.reason && ` (Reason: ${targetAssigneeLeaveConflict.reason})`}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedTaskToReassign(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isReassigning || !newAssigneeId}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shadow-md shadow-indigo-600/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isReassigning ? 'Reassigning...' : 'Confirm Reassignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set Member Leave Modal */}
      <Modal
        isOpen={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        title={`Annual Leave & Out of Office — ${member.name}`}
        maxWidth="lg"
      >
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure {member.name}&apos;s leave schedule and reallocate active tasks due during their leave period.
          </p>

          {leaveModalMsg && (
            <div
              className={`flex items-start gap-3 rounded-xl p-3.5 text-xs font-medium ${
                leaveModalMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'bg-red-50 text-red-900 border border-red-200 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {leaveModalMsg.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
              )}
              <div>{leaveModalMsg.text}</div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Leave From *"
              type="date"
              value={modalLeaveStart}
              onChange={(e) => setModalLeaveStart(e.target.value)}
              required
            />
            <Input
              label="Leave To *"
              type="date"
              value={modalLeaveEnd}
              onChange={(e) => setModalLeaveEnd(e.target.value)}
              required
            />
          </div>

          <Input
            label="Reason / Notes"
            placeholder="e.g. Annual Holiday, Medical Leave"
            value={modalLeaveReason}
            onChange={(e) => setModalLeaveReason(e.target.value)}
          />

          {/* Overlapping Tasks List */}
          {modalLeaveStart && modalLeaveEnd && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-indigo-500" />
                  Due Tasks ({leaveOverlappingTasks.length})
                </h4>
                {leaveOverlappingTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedLeaveTaskIds.length === leaveOverlappingTasks.length) {
                        setSelectedLeaveTaskIds([]);
                      } else {
                        setSelectedLeaveTaskIds(leaveOverlappingTasks.map((t) => t.id));
                      }
                    }}
                    className="text-xxs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {selectedLeaveTaskIds.length === leaveOverlappingTasks.length ? 'Deselect All' : 'Select All'}
                  </button>
                )}
              </div>

              {isLoadingLeaveTasks ? (
                <div className="py-4 text-center text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin inline-block mr-1.5" />
                  Scanning tasks...
                </div>
              ) : leaveOverlappingTasks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-3">
                  ✅ No active tasks due during this timeframe.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {leaveOverlappingTasks.map((t) => {
                    const isSelected = selectedLeaveTaskIds.includes(t.id);
                    return (
                      <div
                        key={t.id}
                        onClick={() =>
                          setSelectedLeaveTaskIds((prev) =>
                            prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                          )
                        }
                        className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-indigo-600 dark:text-indigo-400">
                            {isSelected ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4 text-slate-400" />}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{t.title}</span>
                        </div>
                        <span className="text-xxs text-slate-400 shrink-0 ml-2">
                          Due: {new Date(t.dueDate).toLocaleDateString()} ({formatDuration(t.estimatedHours)})
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {leaveOverlappingTasks.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xxs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Reassign {selectedLeaveTaskIds.length} Selected Tasks To:
                  </label>
                  <Select
                    value={bulkReassignColleagueId}
                    onChange={(e) => setBulkReassignColleagueId(e.target.value)}
                    options={[
                      { label: 'Select eligible colleague...', value: '' },
                      ...bulkEligibleColleagues.map((c) => ({
                        label: `${c.name} (${c.email})`,
                        value: c.id,
                      })),
                    ]}
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            {memberLeave.start ? (
              <Button
                variant="danger"
                size="sm"
                onClick={handleClearMemberLeave}
                disabled={isSavingLeave}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Clear Leave
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSaveMemberLeave(false)}
                disabled={isSavingLeave || !modalLeaveStart || !modalLeaveEnd}
              >
                Save Leave Only
              </Button>

              {leaveOverlappingTasks.length > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleSaveMemberLeave(true)}
                  disabled={isSavingLeave || selectedLeaveTaskIds.length === 0 || !bulkReassignColleagueId}
                  isLoading={isSavingLeave}
                >
                  <ArrowRight className="h-4 w-4 mr-1.5" />
                  Save & Reassign ({selectedLeaveTaskIds.length})
                </Button>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* Edit Shift Schedule Modal */}
      <ShiftEditorModal
        isOpen={isShiftModalOpen}
        onClose={() => setIsShiftModalOpen(false)}
        user={{
          id: member.id,
          name: member.name,
          shiftStart,
          shiftEnd,
          hoursPerWeek,
          lunchMinutes,
        }}
        onSuccess={(updated) => {
          setShiftStart(updated.shiftStart);
          setShiftEnd(updated.shiftEnd);
          setHoursPerWeek(updated.hoursPerWeek);
          setLunchMinutes(updated.lunchMinutes);
        }}
      />
    </div>
  );
}
