'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { TodayTask } from './TodayTaskCard';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import PriorityBadge from './PriorityBadge';
import { getTeamIconComponent } from '@/lib/avatar-and-icon-library';
import { formatDuration } from '@/lib/duration';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';

interface OverdueRolloverBannerProps {
  rolloverTasks: TodayTask[];
  onRescheduleToToday: (taskId: string) => Promise<void> | void;
  onCompleteTask: (taskId: string) => Promise<void> | void;
  onSelectTask?: (task: TodayTask) => void;
  updatingTaskId?: string | null;
}

export default function OverdueRolloverBanner({
  rolloverTasks,
  onRescheduleToToday,
  onCompleteTask,
  onSelectTask,
  updatingTaskId,
}: OverdueRolloverBannerProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  if (!rolloverTasks || rolloverTasks.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-amber-300 dark:border-amber-800/80 bg-linear-to-r from-amber-50 via-orange-50/40 to-amber-50/60 dark:from-amber-950/40 dark:via-orange-950/20 dark:to-amber-950/30 p-4 sm:p-5 shadow-xs transition-all duration-200">
      {/* Banner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-700/50">
            <AlertTriangle className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-bold text-amber-900 dark:text-amber-200">
                {rolloverTasks.length} Overdue Rollover {rolloverTasks.length === 1 ? 'Task' : 'Tasks'} from Previous Days
              </h3>
              <span className="inline-flex items-center rounded-full bg-amber-200/80 dark:bg-amber-900/60 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                Action Required
              </span>
            </div>
            <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-0.5">
              These tasks passed their deadline before today and remain incomplete. Move them to today&apos;s timeline or mark as done.
            </p>
          </div>
        </div>

        {/* Toggle Expand / Collapse Button */}
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          className="inline-flex items-center self-end sm:self-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/80 dark:bg-slate-900/80 text-amber-900 dark:text-amber-200 hover:bg-white dark:hover:bg-slate-900 border border-amber-200 dark:border-amber-800 transition-colors cursor-pointer shadow-2xs"
        >
          {isExpanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Hide Tasks
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              View {rolloverTasks.length} {rolloverTasks.length === 1 ? 'Task' : 'Tasks'}
            </>
          )}
        </button>
      </div>

      {/* Collapsible Drawer Grid */}
      {isExpanded && (
        <div className="mt-4 pt-4 border-t border-amber-200/80 dark:border-amber-800/50 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rolloverTasks.map((task) => {
            const TeamIcon = getTeamIconComponent((task.team as any)?.icon || 'users');
            const targetDate = new Date(task.dueDate);
            const isUpdating = updatingTaskId === task.id;

            const dateStr = targetDate.toLocaleDateString([], {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            });
            const timeStr = targetDate.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={task.id}
                className="group relative rounded-xl border border-amber-200 dark:border-amber-900/60 bg-white/90 dark:bg-slate-900/80 p-3.5 flex flex-col justify-between shadow-2xs hover:shadow-xs transition-all duration-150"
              >
                <div className="space-y-2">
                  {/* Top Bar: Team & Priority */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300 truncate">
                      <TeamIcon className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                      {task.team?.name || 'General Team'}
                    </span>
                    <PriorityBadge priority={task.priority} />
                  </div>

                  {/* Task Title */}
                  <h4
                    onClick={() => onSelectTask && onSelectTask(task)}
                    className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors"
                  >
                    {task.title}
                  </h4>

                  {/* Original Due Date / Overdue Notice & Duration */}
                  <div className="flex items-center justify-between gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                    <div className="flex items-center gap-1.5 truncate">
                      <Clock className="h-3 w-3 shrink-0" />
                      <span className="truncate">Due {dateStr} at {timeStr}</span>
                    </div>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-300/50 dark:border-amber-700/50 shrink-0">
                      Est: {formatDuration(task.estimatedHours || 0.5)}
                    </span>
                  </div>

                  {/* Assignee */}
                  {task.assignedTo && (
                    <div className="flex items-center gap-1.5 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Avatar name={task.assignedTo.name || 'User'} src={task.assignedTo.profileImage} size="xs" />
                      <span className="truncate">{task.assignedTo.name}</span>
                    </div>
                  )}
                </div>

                {/* Bottom Actions */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      (e.currentTarget as HTMLElement).blur();
                      onRescheduleToToday(task.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    title="Reschedule this task to today to plot it on the active timeline"
                  >
                    <RotateCcw className={`h-3 w-3 ${isUpdating ? 'animate-spin' : ''}`} />
                    Move to Today
                  </button>

                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      (e.currentTarget as HTMLElement).blur();
                      onCompleteTask(task.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                    title="Mark this rollover task as completed"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Done
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
