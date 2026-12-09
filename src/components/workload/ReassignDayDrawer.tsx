'use client';

import React, { useState, useEffect } from 'react';
import Button from '@/components/ui/Button';
import PriorityBadge from '@/components/tasks/PriorityBadge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { api } from '@/lib/api';
import { formatDuration } from '@/lib/duration';
import {
  X,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Lock,
  Clock,
  Repeat,
  AlertTriangle,
  Users,
  Inbox,
} from 'lucide-react';

export interface ReassignDayTaskItem {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string;
  estimatedHours: number;
  role: 'ASSIGNEE' | 'COLLABORATOR';
  isOverdue?: boolean;
  isRecurring?: boolean;
  assignedToId?: string | null;
  assignedToName?: string | null;
  requiredSkills?: Array<{ id: string; name: string }>;
  suggestedToUserId: string | null;
  suggestedToUserName: string | null;
}

export interface ReassignDayCandidate {
  userId: string;
  userName: string;
  availableHours: number;
  allocatedHours: number;
  isOnLeave?: boolean;
  skillIds?: string[];
}

export interface ReassignDayDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  teamId: string;
  member: { id: string; name: string } | null;
  date: string;
  dayLabel?: string;
  onApplied?: (appliedCount: number, memberName: string) => void | Promise<void>;
}

export default function ReassignDayDrawer({
  isOpen,
  onClose,
  teamId,
  member,
  date,
  dayLabel,
  onApplied,
}: ReassignDayDrawerProps) {
  const [step, setStep] = useState<'EDIT' | 'CONFIRM' | 'DONE'>('EDIT');
  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [tasks, setTasks] = useState<ReassignDayTaskItem[]>([]);
  const [candidates, setCandidates] = useState<ReassignDayCandidate[]>([]);
  const [confidentialCount, setConfidentialCount] = useState(0);
  const [recipientsByTaskId, setRecipientsByTaskId] = useState<Record<string, string>>({});
  const [appliedCount, setAppliedCount] = useState(0);

  useEffect(() => {
    if (!isOpen || !teamId || !member?.id || !date) {
      return;
    }

    let cancelled = false;
    setStep('EDIT');
    setErrorMsg(null);
    setIsLoading(true);

    api
      .post(`/api/workload/team/${teamId}/reassign-day/preview`, {
        userId: member.id,
        date,
      })
      .then((res: any) => {
        if (cancelled) return;
        const loadedTasks: ReassignDayTaskItem[] = Array.isArray(res?.tasks) ? res.tasks : [];
        const loadedCandidates: ReassignDayCandidate[] = Array.isArray(res?.candidates)
          ? res.candidates.filter((c: ReassignDayCandidate) => c.userId !== member.id)
          : [];

        setTasks(loadedTasks);
        setCandidates(loadedCandidates);
        setConfidentialCount(Number(res?.confidentialCount) || 0);

        const initialMap: Record<string, string> = {};
        for (const t of loadedTasks) {
          initialMap[t.id] =
            t.suggestedToUserId && t.suggestedToUserId !== member.id
              ? t.suggestedToUserId
              : '';
        }
        setRecipientsByTaskId(initialMap);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setErrorMsg(err?.message || 'Failed to load tasks for day reassignment.');
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, teamId, member?.id, date]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isApplying) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isApplying, onClose]);

  if (!isOpen || !member) return null;

  const getCandidateName = (userId: string): string => {
    if (!userId) return 'Team Unallocated queue';
    const found = candidates.find((c) => c.userId === userId);
    return found ? found.userName : 'Team Unallocated queue';
  };

  const handleConfirmApply = async () => {
    if (tasks.length === 0) return;
    setIsApplying(true);
    setErrorMsg(null);

    const moves = tasks.map((t) => ({
      taskId: t.id,
      role: t.role,
      toUserId: recipientsByTaskId[t.id] ? recipientsByTaskId[t.id] : null,
    }));

    try {
      const res: any = await api.post(`/api/workload/team/${teamId}/reassign-day/apply`, {
        userId: member.id,
        date,
        moves,
      });
      const count = Number(res?.appliedCount ?? moves.length);
      setAppliedCount(count);
      setStep('DONE');
      if (onApplied) {
        await onApplied(count, member.name);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to apply day reassignment.');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={() => {
        if (!isApplying) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reassign-day-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-2xl flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/70 dark:bg-slate-900/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 shrink-0">
              <ArrowRightLeft className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="reassign-day-drawer-title"
                className="text-base font-bold text-slate-900 dark:text-white truncate"
              >
                Reassign {member.name}&apos;s tasks — {dayLabel || date}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Review suggested recipients and confirm one-off task redistribution for {date}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isApplying}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs font-semibold text-red-700 dark:text-red-300"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {confidentialCount > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 text-xs text-slate-600 dark:text-slate-300">
              <Lock className="h-4 w-4 text-slate-400 shrink-0" />
              <span>
                {confidentialCount} confidential {confidentialCount === 1 ? 'task' : 'tasks'} not included
              </span>
            </div>
          )}

          {isLoading ? (
            <div className="flex min-h-[260px] items-center justify-center">
              <LoadingSpinner size="lg" />
            </div>
          ) : step === 'DONE' ? (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-8 text-center space-y-3">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reassigned {appliedCount} {appliedCount === 1 ? 'task' : 'tasks'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {member.name}&apos;s tasks for {dayLabel || date} have been redistributed.
              </p>
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
              <Inbox className="h-8 w-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {member.name} has no reassignable tasks for this day.
              </p>
            </div>
          ) : step === 'EDIT' ? (
            <div className="space-y-3">
              {tasks.map((task) => {
                const selectedRecipientId = recipientsByTaskId[task.id] ?? '';
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {task.title}
                          </span>
                          <PriorityBadge priority={task.priority as any} />
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xxs font-semibold border ${
                              task.role === 'ASSIGNEE'
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                                : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                            }`}
                          >
                            {task.role === 'ASSIGNEE' ? 'Assigned' : 'Collaborator'}
                          </span>
                          {task.isOverdue && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xxs font-bold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                              <Clock className="h-3 w-3" />
                              Overdue
                            </span>
                          )}
                          {task.isRecurring && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xxs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                              <Repeat className="h-3 w-3" />
                              Recurring
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Est. {formatDuration(task.estimatedHours)}
                          {task.requiredSkills && task.requiredSkills.length > 0
                            ? ` • Skills: ${task.requiredSkills.map((s) => s.name).join(', ')}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                      <label
                        htmlFor={`recipient-select-${task.id}`}
                        className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1.5"
                      >
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <span>New owner:</span>
                      </label>
                      <select
                        id={`recipient-select-${task.id}`}
                        data-testid={`recipient-select-${task.id}`}
                        value={selectedRecipientId}
                        onChange={(e) =>
                          setRecipientsByTaskId((prev) => ({
                            ...prev,
                            [task.id]: e.target.value,
                          }))
                        }
                        className="w-full sm:w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">Team Unallocated queue</option>
                        {candidates.map((cand) => (
                          <option key={cand.userId} value={cand.userId}>
                            {cand.userName} ({cand.allocatedHours}h / {cand.availableHours}h)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* CONFIRM step */
            <div className="space-y-4">
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-4 text-xs text-indigo-900 dark:text-indigo-200">
                Please confirm the following task reassignments for <strong>{member.name}</strong> on{' '}
                <strong>{dayLabel || date}</strong>:
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {tasks.map((task) => {
                  const recipientId = recipientsByTaskId[task.id] ?? '';
                  const recipientName = getCandidateName(recipientId);
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {task.title}
                        </p>
                        <p className="text-xxs text-slate-500 dark:text-slate-400">
                          {task.role === 'ASSIGNEE' ? 'Assigned' : 'Collaborator'} •{' '}
                          {formatDuration(task.estimatedHours)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-semibold text-slate-800 dark:text-slate-200">
                        <span className="text-slate-400">{member.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-indigo-500" />
                        <span className="text-indigo-600 dark:text-indigo-400">{recipientName}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/70 dark:bg-slate-900/80">
          {step === 'DONE' ? (
            <Button variant="primary" size="sm" onClick={onClose}>
              Close
            </Button>
          ) : step === 'CONFIRM' ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={isApplying}
                onClick={() => setStep('EDIT')}
              >
                Back
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isApplying}
                disabled={isApplying}
                onClick={handleConfirmApply}
              >
                Confirm reassignment of {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={isLoading || tasks.length === 0}
                onClick={() => setStep('CONFIRM')}
              >
                Review
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
