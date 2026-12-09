'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Button from '@/components/ui/Button';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import Avatar from '@/components/ui/Avatar';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  RebalancePlanResult,
  ProposedTaskMove,
  RebalanceTaskItem,
  AvailableTeamOption,
  CandidateSuggestion,
} from '@/lib/rebalancer';
import { formatDuration } from '@/lib/duration';
import {
  Wand2,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Users,
  Search,
  X,
  Building2,
  Sparkles,
  RotateCcw,
  Clock,
  Award,
  Inbox,
  ArrowRightLeft,
  Check,
  ChevronRight,
  UserCheck,
} from 'lucide-react';

export interface SmartRebalanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (approvedMoves: Array<{ taskId: string; toUserId: string | null; toTeamId?: string }>) => Promise<void> | void;
  plan: (RebalancePlanResult & { teamId?: string; date?: string; teamName?: string }) | null;
  isLoading?: boolean;
  isApplying?: boolean;
}

interface StagedTaskAssignment {
  toUserId: string | null;
  toTeamId?: string;
  isCustomOverride?: boolean;
}

function getBarColor(percent: number): string {
  if (percent > 95) return 'bg-red-500';
  if (percent > 70) return 'bg-amber-500';
  return 'bg-emerald-500';
}

function getTextColor(percent: number): string {
  if (percent > 95) return 'text-red-600 dark:text-red-400 font-bold';
  if (percent > 70) return 'text-amber-600 dark:text-amber-400 font-semibold';
  return 'text-emerald-600 dark:text-emerald-400 font-semibold';
}

export default function SmartRebalanceModal({
  isOpen,
  onClose,
  onApply,
  plan,
  isLoading = false,
  isApplying = false,
}: SmartRebalanceModalProps) {
  // Staged assignments map: taskId -> { toUserId, toTeamId, isCustomOverride }
  const [stagedAssignments, setStagedAssignments] = useState<Map<string, StagedTaskAssignment>>(new Map());
  // Active / checked task IDs for selective apply
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'OVERLOADED' | 'UNALLOCATED' | 'URGENT' | 'MODIFIED'>('ALL');

  // Custom modal for reallocating a specific task
  const [reallocatingTaskId, setReallocatingTaskId] = useState<string | null>(null);

  // Modal tab in reallocation modal: 'MEMBERS' | 'POOL' | 'CROSS_TEAM'
  const [reallocModalTab, setReallocModalTab] = useState<'MEMBERS' | 'POOL' | 'CROSS_TEAM'>('MEMBERS');
  const [reallocCandidateSearch, setReallocCandidateSearch] = useState('');
  const [reallocSelectedTeamId, setReallocSelectedTeamId] = useState<string>('');
  const [reallocSelectedMemberId, setReallocSelectedMemberId] = useState<string | null>(null);

  // In-modal submission & celebratory completion feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [appliedCount, setAppliedCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Normalise tasks list: if plan.tasks is provided use it; otherwise synthesise from plan.moves
  const allTasks: RebalanceTaskItem[] = useMemo(() => {
    if (plan?.tasks && plan.tasks.length > 0) {
      return plan.tasks;
    }
    if (plan?.moves && plan.moves.length > 0) {
      return plan.moves.map((m) => ({
        id: m.taskId,
        title: m.taskTitle,
        priority: m.priority,
        status: 'NOT_STARTED',
        dueDate: plan.date || new Date().toISOString(),
        estimatedHours: m.estimatedHours,
        teamId: plan.teamId || '',
        teamName: plan.teamName || 'Current Team',
        assignedToId: m.fromUserId,
        assignedToName: m.fromUserName,
        assignedToPercent: 100,
        isOverloadedAssignee: true,
        isUnallocated: false,
        requiredSkills: (m.matchedSkills || []).map((name) => ({ id: name, name })),
        suggestedMove: {
          toUserId: m.toUserId,
          toUserName: m.toUserName,
          reason: 'Relieve overload',
        },
        candidateSuggestions: [
          {
            userId: m.toUserId,
            userName: m.toUserName,
            availableHours: 8,
            currentAllocated: 4,
            projectedAllocated: 4 + m.estimatedHours,
            projectedPercent: 75,
            hasAllSkills: true,
            missingSkills: [],
            matchedSkills: m.matchedSkills || [],
            score: 100,
          },
        ],
      }));
    }
    return [];
  }, [plan]);

  // Initialise assignments and checked set when a new plan arrives
  useEffect(() => {
    if (!plan) {
      setStagedAssignments(new Map());
      setSelectedTaskIds(new Set());
      setIsSuccess(false);
      setErrorMessage(null);
      return;
    }

    const initialAssignments = new Map<string, StagedTaskAssignment>();
    const initialSelected = new Set<string>();

    if (plan.tasks && plan.tasks.length > 0) {
      for (const t of plan.tasks) {
        if (t.suggestedMove) {
          initialAssignments.set(t.id, {
            toUserId: t.suggestedMove.toUserId,
            toTeamId: t.teamId,
            isCustomOverride: false,
          });
          initialSelected.add(t.id);
        } else {
          initialAssignments.set(t.id, {
            toUserId: t.assignedToId || null,
            toTeamId: t.teamId,
            isCustomOverride: false,
          });
        }
      }
    } else if (plan.moves && plan.moves.length > 0) {
      for (const m of plan.moves) {
        initialAssignments.set(m.taskId, {
          toUserId: m.toUserId,
          toTeamId: plan.teamId,
          isCustomOverride: false,
        });
        initialSelected.add(m.taskId);
      }
    }

    setStagedAssignments(initialAssignments);
    setSelectedTaskIds(initialSelected);
    setSearchQuery('');
    setActiveFilter('ALL');
    setReallocatingTaskId(null);
    setIsSuccess(false);
    setErrorMessage(null);
  }, [plan]);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (reallocatingTaskId) {
          setReallocatingTaskId(null);
        } else if (!isApplying && !isSubmitting) {
          onClose();
        }
      }
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, reallocatingTaskId, isApplying, isSubmitting, onClose]);

  // Toggle selection of a task's move
  const toggleTaskSelected = (taskId: string) => {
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

  // Set explicit destination for a task
  const handleAssignTask = (taskId: string, toUserId: string | null, toTeamId?: string) => {
    setStagedAssignments((prev) => {
      const next = new Map(prev);
      const originalTask = allTasks.find((t) => t.id === taskId);
      const isModified = toUserId !== (originalTask?.assignedToId || null) || (toTeamId && toTeamId !== originalTask?.teamId);

      next.set(taskId, {
        toUserId,
        toTeamId: toTeamId || originalTask?.teamId,
        isCustomOverride: true,
      });

      setSelectedTaskIds((prevSel) => {
        const nextSel = new Set(prevSel);
        if (isModified) {
          nextSel.add(taskId);
        } else {
          nextSel.delete(taskId);
        }
        return nextSel;
      });

      return next;
    });

    setReallocatingTaskId(null);
  };

  // Shortcut: Accept all smart suggestions
  const handleAcceptAllSuggestions = () => {
    const newAssignments = new Map<string, StagedTaskAssignment>();
    const newSelected = new Set<string>();

    for (const t of allTasks) {
      if (t.suggestedMove) {
        newAssignments.set(t.id, {
          toUserId: t.suggestedMove.toUserId,
          toTeamId: t.teamId,
          isCustomOverride: false,
        });
        newSelected.add(t.id);
      } else {
        newAssignments.set(t.id, {
          toUserId: t.assignedToId || null,
          toTeamId: t.teamId,
          isCustomOverride: false,
        });
      }
    }

    setStagedAssignments(newAssignments);
    setSelectedTaskIds(newSelected);
  };

  // Shortcut: Reset all tasks to current state
  const handleResetAll = () => {
    const resetAssignments = new Map<string, StagedTaskAssignment>();
    for (const t of allTasks) {
      resetAssignments.set(t.id, {
        toUserId: t.assignedToId || null,
        toTeamId: t.teamId,
        isCustomOverride: false,
      });
    }
    setStagedAssignments(resetAssignments);
    setSelectedTaskIds(new Set());
  };

  // Dynamically recalculate live Member Capacities in real time
  const liveMemberCapacities = useMemo(() => {
    if (!plan?.memberCapacities) return [];

    const memberMap = new Map(
      plan.memberCapacities.map((m) => [
        m.userId,
        {
          ...m,
          liveAfterHours: m.beforeHours,
        },
      ])
    );

    for (const task of allTasks) {
      const isChecked = selectedTaskIds.has(task.id);
      const assignment = stagedAssignments.get(task.id);
      const targetUserId = isChecked && assignment ? assignment.toUserId : task.assignedToId;
      const targetTeamId = assignment?.toTeamId || task.teamId;

      // If moved to another team, hours leave this team entirely
      const isLeavingTeam = targetTeamId !== task.teamId;

      if (task.assignedToId && (targetUserId !== task.assignedToId || isLeavingTeam)) {
        const fromMember = memberMap.get(task.assignedToId);
        if (fromMember) {
          fromMember.liveAfterHours = Math.max(0, Math.round((fromMember.liveAfterHours - task.estimatedHours) * 10) / 10);
        }
      }

      if (targetUserId && targetUserId !== task.assignedToId && !isLeavingTeam) {
        const toMember = memberMap.get(targetUserId);
        if (toMember) {
          toMember.liveAfterHours = Math.round((toMember.liveAfterHours + task.estimatedHours) * 10) / 10;
        }
      }
    }

    return Array.from(memberMap.values()).map((m) => {
      const percent = m.availableHours > 0 ? Math.round((m.liveAfterHours / m.availableHours) * 100) : 0;
      return {
        ...m,
        afterHours: m.liveAfterHours,
        afterPercent: percent,
        deltaHours: Math.round((m.liveAfterHours - m.beforeHours) * 10) / 10,
      };
    });
  }, [plan, allTasks, stagedAssignments, selectedTaskIds]);

  // Compute final moves list to submit upon apply
  const stagedChangesList = useMemo(() => {
    const changes: Array<{ taskId: string; toUserId: string | null; toTeamId?: string }> = [];

    for (const task of allTasks) {
      if (!selectedTaskIds.has(task.id)) continue;
      const assignment = stagedAssignments.get(task.id);
      if (!assignment) continue;

      const isUserChanged = assignment.toUserId !== (task.assignedToId || null);
      const isTeamChanged = assignment.toTeamId && assignment.toTeamId !== task.teamId;

      if (isUserChanged || isTeamChanged) {
        const moveItem: { taskId: string; toUserId: string | null; toTeamId?: string } = {
          taskId: task.id,
          toUserId: assignment.toUserId,
        };
        if (assignment.toTeamId && assignment.toTeamId !== task.teamId) {
          moveItem.toTeamId = assignment.toTeamId;
        }
        changes.push(moveItem);
      }
    }

    return changes;
  }, [allTasks, selectedTaskIds, stagedAssignments]);

  const handleApplyClick = async () => {
    if (stagedChangesList.length === 0) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onApply(stagedChangesList);
      setAppliedCount(stagedChangesList.length);
      setIsSuccess(true);
    } catch (err: any) {
      console.error('Failed to apply rebalance:', err);
      setErrorMessage(err.message || 'Failed to apply rebalance. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered task items based on active search and filter chip
  const filteredTasks = useMemo(() => {
    return allTasks.filter((t) => {
      const matchesSearch =
        searchQuery.trim() === '' ||
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.assignedToName && t.assignedToName.toLowerCase().includes(searchQuery.toLowerCase()));
      if (!matchesSearch) return false;

      if (activeFilter === 'OVERLOADED') return t.isOverloadedAssignee;
      if (activeFilter === 'UNALLOCATED') return t.isUnallocated;
      if (activeFilter === 'URGENT') return t.priority === 'HIGH' || t.priority === 'URGENT';
      if (activeFilter === 'MODIFIED') return selectedTaskIds.has(t.id);
      return true;
    });
  }, [allTasks, searchQuery, activeFilter, selectedTaskIds]);

  // Active task currently open in reallocate modal
  const reallocatingTask = useMemo(() => {
    if (!reallocatingTaskId) return null;
    return allTasks.find((t) => t.id === reallocatingTaskId) || null;
  }, [allTasks, reallocatingTaskId]);

  // When reallocatingTask changes, prefill destination team & search
  useEffect(() => {
    if (reallocatingTask) {
      setReallocModalTab('MEMBERS');
      setReallocCandidateSearch('');
      const currentAssignment = stagedAssignments.get(reallocatingTask.id);
      const defaultTeamId = currentAssignment?.toTeamId || plan?.availableTeams?.[0]?.id || reallocatingTask.teamId;
      setReallocSelectedTeamId(defaultTeamId);
      setReallocSelectedMemberId(currentAssignment?.toUserId || null);
    }
  }, [reallocatingTask, stagedAssignments, plan]);

  if (!isOpen) return null;

  const stagedCount = stagedChangesList.length;
  const relievedCount = liveMemberCapacities.filter((m) => m.beforePercent > 95 && m.afterPercent <= 95).length;
  const hasSmartSuggestions = allTasks.some((t) => t.suggestedMove);

  return (
    <>
      {/* Outer Main Dialog: Full-Page Split-View Container */}
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Smart Workload Rebalance"
          className="relative flex flex-col w-full max-w-[96vw] xl:max-w-7xl h-[94vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-2xl overflow-hidden"
        >
          {/* Header Bar */}
          <header className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/80 text-indigo-600 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/60 shadow-xs">
                <Wand2 className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
                    Smart Workload Rebalance
                  </h2>
                  {allTasks.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md text-xxs font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      {allTasks.length} {allTasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                  )}
                  {relievedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md text-xxs font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {relievedCount} overloaded relieved
                    </span>
                  )}
                </div>
                <p className="text-xxs text-slate-500 dark:text-slate-400 mt-0.5">
                  Intraday shift reallocation: optimise capacity, match required skills, and balance workload.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasSmartSuggestions && !isSuccess && (
                <button
                  type="button"
                  onClick={handleAcceptAllSuggestions}
                  title="Apply all recommended smart suggestions"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/50 rounded-lg transition-colors cursor-pointer border border-indigo-200 dark:border-indigo-800"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Apply All Suggestions</span>
                </button>
              )}

              {selectedTaskIds.size > 0 && !isSuccess && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  title="Reset all tasks to original assignees"
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                disabled={isApplying || isSubmitting}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Error Banner if API error occurs */}
          {errorMessage && (
            <div className="mx-5 mt-3 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2 shrink-0 animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-400 hover:text-red-600 dark:hover:text-red-200 p-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Satisfying In-Modal Success Celebration View */}
          {isSuccess ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 text-center space-y-6 overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
              <div className="relative">
                <div className="h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-emerald-100 dark:bg-emerald-950/90 flex items-center justify-center text-emerald-600 dark:text-emerald-400 border-2 border-emerald-300 dark:border-emerald-700 shadow-2xl shadow-emerald-500/20">
                  <CheckCircle2 className="h-10 w-10 sm:h-12 sm:w-12 animate-pulse" />
                </div>
                <div className="absolute -top-1 -right-1 p-1.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-500 border border-amber-300">
                  <Sparkles className="h-5 w-5" />
                </div>
              </div>

              <div className="space-y-2 max-w-lg">
                <h3 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  Workload Successfully Rebalanced!
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Successfully applied <strong>{appliedCount}</strong> task {appliedCount === 1 ? 'reallocation' : 'reallocations'}. Team shift capacity and daily distribution have been updated.
                </p>
              </div>

              {/* Summary Breakdown Card */}
              <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 text-left space-y-3">
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Applied Reallocations Recap
                </h4>
                <div className="divide-y divide-slate-200/60 dark:divide-slate-800 max-h-48 overflow-y-auto pr-1">
                  {stagedChangesList.map((move) => {
                    const task = allTasks.find((t) => t.id === move.taskId);
                    const toMember = plan?.availableTeams
                      ?.flatMap((tm) => tm.members)
                      .find((m) => m.id === move.toUserId) ||
                      plan?.memberCapacities?.find((m) => m.userId === move.toUserId);
                    const toTeam = plan?.availableTeams?.find((tm) => tm.id === move.toTeamId);

                    return (
                      <div key={move.taskId} className="py-2 flex items-center justify-between text-xs gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {task?.title || move.taskId}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {formatDuration(task?.estimatedHours || 1)} • From {task?.assignedToName || 'Current'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          {move.toUserId ? (
                            <span className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                              <ArrowRight className="h-3 w-3" />
                              {(toMember as any)?.name || (toMember as any)?.userName || move.toUserId}
                            </span>
                          ) : move.toTeamId && toTeam ? (
                            <span className="font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              {toTeam.name} Pool
                            </span>
                          ) : (
                            <span className="font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Inbox className="h-3 w-3" />
                              Team Pool
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    setIsSuccess(false);
                    onClose();
                  }}
                  className="px-8 font-bold text-sm shadow-xl shadow-indigo-500/25 cursor-pointer"
                >
                  Done & Return to Board
                </Button>
              </div>
            </div>
          ) : isLoading ? (
            /* Loading State */
            <div className="flex-1 flex flex-col items-center justify-center p-8 space-y-4">
              <LoadingSpinner size="lg" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400 animate-pulse">
                Analysing team capacity, shift allocations, and skill requirements...
              </p>
            </div>
          ) : allTasks.length === 0 ? (
            /* Empty State */
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="p-4 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Workload is Already Optimal
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                No active or uncompleted tasks were found that require rebalancing on this date.
              </p>
              <Button variant="secondary" onClick={onClose} className="mt-2">
                Close
              </Button>
            </div>
          ) : (
            /* Split View: Left (Capacity) + Right (Interactive Directory) */
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800">
              {/* Left Panel: Live Member Capacity (35%) */}
              <aside className="lg:col-span-4 flex flex-col h-full overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-500" />
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Live Member Capacity
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Before → After
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {liveMemberCapacities.map((member) => {
                    const isRelieved = member.beforePercent > 95 && member.afterPercent <= 95;
                    const isOverloadedAfter = member.afterPercent > 95;
                    const delta = member.deltaHours;

                    return (
                      <div
                        key={member.userId}
                        className={`p-3 rounded-xl border transition-all ${
                          isRelieved
                            ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/30 dark:bg-emerald-950/20'
                            : isOverloadedAfter
                            ? 'border-red-200 dark:border-red-900/60 bg-red-50/30 dark:bg-red-950/20'
                            : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar name={member.userName} size="sm" />
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {member.userName}
                              </h4>
                              <p className="text-[10px] text-slate-400 font-mono">
                                {member.beforeHours}h allocated
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="flex items-center gap-1.5 font-mono text-xs">
                              <span className="text-slate-400 line-through text-[11px]">
                                {member.beforePercent}%
                              </span>
                              <ArrowRight className="h-3 w-3 text-slate-400" />
                              <span className={getTextColor(member.afterPercent)}>
                                {member.afterPercent}%
                              </span>
                            </div>
                            {delta !== 0 && (
                              <span
                                className={`text-[10px] font-bold ${
                                  delta < 0
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {delta > 0 ? `+${delta}h` : `${delta}h`}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Live Progress Bar */}
                        <div className="space-y-1">
                          <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${getBarColor(member.afterPercent)} transition-all duration-300`}
                              style={{ width: `${Math.min(member.afterPercent, 100)}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                            <span>After: {member.afterHours}h</span>
                            <span>Max: {member.availableHours}h</span>
                          </div>
                        </div>

                        {isRelieved && (
                          <div className="mt-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Overload successfully relieved
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </aside>

              {/* Right Panel: Interactive Rebalance Task Directory (65%) */}
              <main className="lg:col-span-8 flex flex-col h-full overflow-hidden bg-white dark:bg-slate-950">
                {/* Filter and Search Bar */}
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3 shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search tasks, descriptions, or assignees..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Filter Chips */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveFilter('ALL')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        activeFilter === 'ALL'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      All Tasks ({allTasks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('OVERLOADED')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        activeFilter === 'OVERLOADED'
                          ? 'bg-red-600 text-white'
                          : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 hover:bg-red-100'
                      }`}
                    >
                      Overloaded Members
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('UNALLOCATED')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        activeFilter === 'UNALLOCATED'
                          ? 'bg-amber-600 text-white'
                          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      Unallocated
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('URGENT')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        activeFilter === 'URGENT'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100'
                      }`}
                    >
                      High / Urgent
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('MODIFIED')}
                      className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                        activeFilter === 'MODIFIED'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      }`}
                    >
                      Staged Changes ({selectedTaskIds.size})
                    </button>
                  </div>
                </div>

                {/* Task Cards List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {filteredTasks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-12 text-center text-slate-400">
                      <Inbox className="h-10 w-10 mb-2 opacity-50" />
                      <p className="text-xs font-semibold">No tasks matched your filter</p>
                    </div>
                  ) : (
                    filteredTasks.map((task) => {
                      const isChecked = selectedTaskIds.has(task.id);
                      const assignment = stagedAssignments.get(task.id);
                      const stagedUserId = assignment?.toUserId;
                      const stagedTeamId = assignment?.toTeamId;
                      const isCrossTeam = stagedTeamId && stagedTeamId !== task.teamId;

                      const isModified =
                        (assignment && (assignment.toUserId !== (task.assignedToId || null) || isCrossTeam)) || false;

                      // Staged recipient info
                      const stagedMember = plan?.availableTeams
                        ?.flatMap((tm) => tm.members)
                        .find((m) => m.id === stagedUserId) ||
                        liveMemberCapacities.find((m) => m.userId === stagedUserId);

                      const stagedMemberName =
                        (stagedMember as any)?.name ||
                        (stagedMember as any)?.userName ||
                        (task.suggestedMove?.toUserId === stagedUserId ? task.suggestedMove?.toUserName : '') ||
                        '';

                      const targetTeam = plan?.availableTeams?.find((tm) => tm.id === stagedTeamId);

                      // Qualification status for staged recipient
                      const stagedCand = task.candidateSuggestions?.find((c) => c.userId === stagedUserId);

                      return (
                        <div
                          key={task.id}
                          className={`rounded-xl border transition-all p-3.5 space-y-3 ${
                            isChecked
                              ? 'border-indigo-300 dark:border-indigo-700/80 bg-indigo-50/20 dark:bg-indigo-950/15 shadow-xs'
                              : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {/* Checkbox to include/exclude */}
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleTaskSelected(task.id)}
                              className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              title={isChecked ? 'Exclude from rebalance apply' : 'Include in rebalance apply'}
                            />

                            {/* Task Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {task.title}
                                </h4>
                                <PriorityBadge priority={task.priority} />
                                <span className="inline-flex items-center gap-1 text-[10px] font-mono font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                  <Clock className="h-3 w-3" />
                                  {formatDuration(task.estimatedHours)}
                                </span>
                                {task.isOverloadedAssignee && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
                                    Overloaded Assignee
                                  </span>
                                )}
                                {task.isUnallocated && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                    Unallocated Backlog
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-xxs text-slate-500 dark:text-slate-400">
                                <span>
                                  Current:{' '}
                                  <strong className="text-slate-700 dark:text-slate-300">
                                    {task.assignedToName || 'Unallocated in Team Pool'}
                                  </strong>
                                </span>

                                {task.requiredSkills && task.requiredSkills.length > 0 && (
                                  <div className="flex items-center gap-1">
                                    <Award className="h-3 w-3 text-slate-400" />
                                    <span>Skills:</span>
                                    {task.requiredSkills.map((sk) => (
                                      <span
                                        key={sk.id}
                                        className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium"
                                      >
                                        {sk.name}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Reallocation Status & Custom Modal Trigger Bar */}
                          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70 dark:bg-slate-900/60 p-2.5 rounded-xl">
                            {/* Staged Target Status Display */}
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
                                Target:
                              </span>

                              {isCrossTeam ? (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/80 text-sky-800 dark:text-sky-200 text-xs font-semibold">
                                  <Building2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                                  <span>
                                    {targetTeam?.name || 'Destination Team'}{' '}
                                    {stagedMemberName ? `• ${stagedMemberName}` : '(Team Pool)'}
                                  </span>
                                </div>
                              ) : stagedUserId === null ? (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold">
                                  <Inbox className="h-3.5 w-3.5 text-slate-500" />
                                  <span>Team Pool (Unallocated)</span>
                                </div>
                              ) : stagedMemberName ? (
                                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold shadow-2xs">
                                  <Avatar name={stagedMemberName} size="xs" />
                                  <span>{stagedMemberName}</span>

                                  {task.suggestedMove?.toUserId === stagedUserId && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 flex items-center gap-0.5">
                                      <Sparkles className="h-2.5 w-2.5" />
                                      Smart Match
                                    </span>
                                  )}

                                  {stagedCand && (
                                    <span
                                      className={`text-[10px] font-bold ${
                                        stagedCand.hasAllSkills
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }`}
                                    >
                                      {stagedCand.hasAllSkills ? '✓ Qualified' : '⚠️ Missing skills'}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                  {task.assignedToName || 'Unallocated'}
                                </span>
                              )}

                              {isModified && (
                                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                  ● Modified
                                </span>
                              )}
                            </div>

                            {/* Actions: Reallocate Modal Trigger + Quick Buttons */}
                            <div className="flex items-center gap-2">
                              {/* Quick 1-click accept smart suggestion */}
                              {task.suggestedMove && stagedUserId !== task.suggestedMove.toUserId && (
                                <button
                                  type="button"
                                  onClick={() => handleAssignTask(task.id, task.suggestedMove!.toUserId, task.teamId)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-950/80 dark:hover:bg-indigo-900 rounded-lg transition-colors cursor-pointer"
                                  title={`Accept AI recommendation: ${task.suggestedMove.toUserName}`}
                                >
                                  <Sparkles className="h-3 w-3 text-indigo-500" />
                                  <span>Accept Suggestion</span>
                                </button>
                              )}

                              {/* Quick reset button */}
                              {isModified && (
                                <button
                                  type="button"
                                  onClick={() => handleAssignTask(task.id, task.assignedToId || null, task.teamId)}
                                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                                  title="Reset to current assignee"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              )}

                              {/* Open Custom Reallocation Modal */}
                              <button
                                type="button"
                                onClick={() => setReallocatingTaskId(task.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg shadow-2xs transition-colors cursor-pointer"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5 text-indigo-500" />
                                <span>Reallocate...</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </main>
            </div>
          )}

          {/* Footer Actions */}
          {!isSuccess && (
            <footer className="flex flex-wrap items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shrink-0 gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                {stagedCount === 0 ? (
                  <span>No task reallocations staged</span>
                ) : (
                  <span>
                    <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{stagedCount}</strong>{' '}
                    {stagedCount === 1 ? 'task' : 'tasks'} staged for rebalancing
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <Button variant="secondary" onClick={onClose} disabled={isApplying || isSubmitting}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleApplyClick}
                  isLoading={isApplying || isSubmitting}
                  disabled={stagedCount === 0 || isApplying || isSubmitting}
                  className="gap-1.5 font-bold shadow-xs cursor-pointer"
                >
                  <Wand2 className="h-4 w-4" />
                  <span>
                    Apply Rebalance ({stagedCount} {stagedCount === 1 ? 'task' : 'tasks'})
                  </span>
                </Button>
              </div>
            </footer>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CUSTOM REALLOCATION MODAL (Replaces default browser select dropdowns)    */}
      {/* ========================================================================= */}
      {reallocatingTask && (
        <Modal
          isOpen={true}
          zIndex="z-[70]"
          onClose={() => setReallocatingTaskId(null)}
          title={
            <div className="flex items-center gap-2 truncate">
              <ArrowRightLeft className="h-4 w-4 text-indigo-500 shrink-0" />
              <span className="truncate">Reallocate: {reallocatingTask.title}</span>
            </div>
          }
          maxWidth="2xl"
        >
          <div className="space-y-4">
            {/* Task Info Pill */}
            <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-200">Current Assignee:</span>
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {reallocatingTask.assignedToName || 'Unallocated in Team Pool'}
              </span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="inline-flex items-center gap-1 font-mono text-slate-500 dark:text-slate-400">
                <Clock className="h-3 w-3 text-slate-400" />
                {formatDuration(reallocatingTask.estimatedHours)}
              </span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <PriorityBadge priority={reallocatingTask.priority} />

              {reallocatingTask.requiredSkills && reallocatingTask.requiredSkills.length > 0 && (
                <div className="w-full flex items-center gap-1.5 mt-1 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                  <Award className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                  <span className="text-[11px] font-bold text-slate-500">Required Skills:</span>
                  <div className="flex flex-wrap gap-1">
                    {reallocatingTask.requiredSkills.map((sk) => (
                      <span
                        key={sk.id}
                        className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600"
                      >
                        {sk.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Segmented Control Tabs */}
            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReallocModalTab('MEMBERS')}
                className={`flex-1 py-1.5 px-3 rounded-lg transition-all cursor-pointer ${
                  reallocModalTab === 'MEMBERS'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Team Members ({reallocatingTask.candidateSuggestions?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setReallocModalTab('POOL')}
                className={`flex-1 py-1.5 px-3 rounded-lg transition-all cursor-pointer ${
                  reallocModalTab === 'POOL'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Team Pool (Unallocated)
              </button>
              <button
                type="button"
                onClick={() => setReallocModalTab('CROSS_TEAM')}
                className={`flex-1 py-1.5 px-3 rounded-lg transition-all cursor-pointer ${
                  reallocModalTab === 'CROSS_TEAM'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Move to Another Team
              </button>
            </div>

            {/* TAB 1: TEAM MEMBERS */}
            {reallocModalTab === 'MEMBERS' && (
              <div className="space-y-3">
                {/* Highlighted Smart Suggestion Banner */}
                {reallocatingTask.suggestedMove && (
                  <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/60 dark:bg-indigo-950/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        AI Smart Recommendation
                      </span>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() =>
                          handleAssignTask(reallocatingTask.id, reallocatingTask.suggestedMove!.toUserId, reallocatingTask.teamId)
                        }
                        className="text-xs font-bold cursor-pointer"
                      >
                        Assign to {reallocatingTask.suggestedMove.toUserName}
                      </Button>
                    </div>
                    <p className="text-xs text-indigo-800/80 dark:text-indigo-300">
                      {reallocatingTask.suggestedMove.reason}
                    </p>
                  </div>
                )}

                {/* Candidate Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search candidate by name..."
                    value={reallocCandidateSearch}
                    onChange={(e) => setReallocCandidateSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Candidates List */}
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {reallocatingTask.candidateSuggestions
                    ?.filter((c) =>
                      reallocCandidateSearch.trim() === '' ||
                      c.userName.toLowerCase().includes(reallocCandidateSearch.toLowerCase())
                    )
                    .map((cand) => {
                      const isCurrentlyStaged = stagedAssignments.get(reallocatingTask.id)?.toUserId === cand.userId;

                      return (
                        <div
                          key={cand.userId}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                            isCurrentlyStaged
                              ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/30'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={cand.userName} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {cand.userName}
                                </h4>
                                {cand.isOnLeave && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                                    On Leave
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                                {cand.hasAllSkills ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Fully Qualified
                                  </span>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3" />
                                    Missing {cand.missingSkills.join(', ')}
                                  </span>
                                )}

                                <span className="text-slate-300 dark:text-slate-700">•</span>
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  {cand.projectedAllocated}h / {cand.availableHours}h ({cand.projectedPercent}%)
                                </span>
                              </div>
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant={isCurrentlyStaged ? 'primary' : 'secondary'}
                            onClick={() => handleAssignTask(reallocatingTask.id, cand.userId, reallocatingTask.teamId)}
                            className="shrink-0 text-xs font-bold cursor-pointer"
                          >
                            {isCurrentlyStaged ? (
                              <span className="flex items-center gap-1">
                                <Check className="h-3.5 w-3.5" />
                                Selected
                              </span>
                            ) : (
                              'Assign'
                            )}
                          </Button>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* TAB 2: UNALLOCATED TEAM POOL */}
            {reallocModalTab === 'POOL' && (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3 text-center">
                <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                  <Inbox className="h-6 w-6" />
                </div>
                <div className="space-y-1 max-w-sm mx-auto">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Leave Unallocated in Current Team Pool
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Removes the individual assignee. This task will stay in this team's backlog for the team leader to allocate later.
                  </p>
                </div>
                <Button
                  variant="primary"
                  onClick={() => handleAssignTask(reallocatingTask.id, null, reallocatingTask.teamId)}
                  className="font-bold text-xs gap-1.5 cursor-pointer"
                >
                  <Inbox className="h-3.5 w-3.5" />
                  <span>Leave in Team Pool</span>
                </Button>
              </div>
            )}

            {/* TAB 3: CROSS-TEAM REALLOCATION */}
            {reallocModalTab === 'CROSS_TEAM' && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-indigo-500" />
                    Select Destination Team & Member
                  </span>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Target Team
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {plan?.availableTeams?.map((tm) => (
                        <button
                          key={tm.id}
                          type="button"
                          onClick={() => {
                            setReallocSelectedTeamId(tm.id);
                            setReallocSelectedMemberId(null);
                          }}
                          className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                            reallocSelectedTeamId === tm.id
                              ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-100 font-bold'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="text-xs truncate">{tm.name}</span>
                          {reallocSelectedTeamId === tm.id && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {reallocSelectedTeamId && (
                    <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                        Assignee in Target Team
                      </label>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => setReallocSelectedMemberId(null)}
                          className={`w-full p-2 rounded-lg border text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            reallocSelectedMemberId === null
                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Inbox className="h-3.5 w-3.5 text-slate-400" />
                            Leave in destination team's pool for leader to allocate
                          </span>
                          {reallocSelectedMemberId === null && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                        </button>

                        {plan?.availableTeams
                          ?.find((tm) => tm.id === reallocSelectedTeamId)
                          ?.members.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => setReallocSelectedMemberId(u.id)}
                              className={`w-full p-2 rounded-lg border text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                reallocSelectedMemberId === u.id
                              ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-100'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Avatar name={u.name} size="xs" />
                              {u.name}
                            </span>
                            {reallocSelectedMemberId === u.id && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex justify-end">
                    <Button
                      variant="primary"
                      onClick={() =>
                        handleAssignTask(reallocatingTask.id, reallocSelectedMemberId, reallocSelectedTeamId)
                      }
                      className="text-xs font-bold cursor-pointer"
                    >
                      Confirm Transfer
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
