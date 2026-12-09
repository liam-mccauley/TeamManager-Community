'use client';

import React from 'react';
import Link from 'next/link';
import PriorityBadge from './PriorityBadge';
import StatusBadge from './StatusBadge';
import TaskDependencyIndicator from './TaskDependencyIndicator';
import TaskCollaboratorIndicator from './TaskCollaboratorIndicator';
import Avatar from '../ui/Avatar';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  Play,
  ArrowRight,
  User,
  Users,
  Layers,
  Calendar,
  Lock,
} from 'lucide-react';
import { generateGoogleCalendarUrl } from '@/lib/calendar';
import { formatDuration } from '@/lib/duration';

export interface TodayTask {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  dueDate: string | Date;
  completedAt?: string | Date | null;
  estimatedHours: number;
  rolledOverFrom?: string | Date | null;
  assignedTo?: {
    id?: string;
    name?: string | null;
    email?: string | null;
    profileImage?: string | null;
  } | null;
  team?: {
    id?: string;
    name?: string | null;
  } | null;
  category?: {
    id?: string;
    name?: string | null;
  } | null;
  process?: {
    id?: string;
    name?: string | null;
  } | null;
  blockedBy?: Array<{
    id?: string;
    dependsOnId?: string;
    dependsOn?: { id?: string; title?: string; status?: string; isConfidential?: boolean } | null;
  }>;
  blocking?: Array<{
    id?: string;
    taskId?: string;
    task?: { id?: string; title?: string; status?: string; isConfidential?: boolean } | null;
  }>;
  collaborators?: Array<{
    id?: string;
    userId?: string;
    status?: string;
    user?: { id?: string; name?: string | null; email?: string | null; profileImage?: string | null } | null;
  }>;
  isBlocked?: boolean;
}

interface TodayTaskCardProps {
  task: TodayTask;
  currentTime?: Date;
  onQuickStatusChange?: (taskId: string, newStatus: string) => Promise<void> | void;
  isUpdating?: boolean;
}

export default function TodayTaskCard({
  task,
  currentTime = new Date(),
  onQuickStatusChange,
  isUpdating = false,
}: TodayTaskCardProps) {
  const targetDate = new Date(task.dueDate);
  const isComplete = task.status === 'COMPLETE';
  const targetTimeStr = targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Plan vs Actual Analysis
  let varianceState: 'COMPLETED_ON_TIME' | 'COMPLETED_LATE' | 'OVERDUE' | 'AT_RISK' | 'ON_TRACK';
  let varianceText = '';
  let varianceBadgeClass = '';

  if (isComplete) {
    if (task.completedAt) {
      const completedDate = new Date(task.completedAt);
      const diffMs = completedDate.getTime() - targetDate.getTime();
      const diffMins = Math.round(diffMs / 60000);
      const completedTimeStr = completedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (diffMins <= 0) {
        varianceState = 'COMPLETED_ON_TIME';
        const earlyMins = Math.abs(diffMins);
        varianceText = `Done ${completedTimeStr}${earlyMins > 5 ? ` (${earlyMins}m ahead)` : ' (On Time)'}`;
        varianceBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20';
      } else {
        varianceState = 'COMPLETED_LATE';
        varianceText = `Done ${completedTimeStr} (+${diffMins}m late)`;
        varianceBadgeClass = 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200 dark:border-amber-500/20';
      }
    } else {
      varianceState = 'COMPLETED_ON_TIME';
      varianceText = 'Done (On Plan)';
      varianceBadgeClass = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20';
    }
  } else {
    const diffMs = currentTime.getTime() - targetDate.getTime();
    const diffMins = Math.round(diffMs / 60000);

    if (diffMins > 0) {
      varianceState = 'OVERDUE';
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      const timeStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
      varianceText = `Overdue by ${timeStr}`;
      varianceBadgeClass = 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border-red-200 dark:border-red-500/30 animate-pulse font-bold';
    } else {
      const remainingMins = Math.abs(diffMins);
      if (remainingMins <= 90) {
        varianceState = 'AT_RISK';
        varianceText = `Due in ${remainingMins}m (At Risk)`;
        varianceBadgeClass = 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400 border-orange-200 dark:border-orange-500/30 font-bold';
      } else {
        varianceState = 'ON_TRACK';
        const hours = Math.floor(remainingMins / 60);
        const mins = remainingMins % 60;
        const timeStr = hours > 0 ? `in ${hours}h ${mins}m` : `in ${mins}m`;
        varianceText = `Target ${targetTimeStr} (${timeStr})`;
        varianceBadgeClass = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
      }
    }
  }

  const isBlocked =
    task.status !== 'COMPLETE' &&
    (task.isBlocked ||
      (task.blockedBy && task.blockedBy.some((b) => b.dependsOn && b.dependsOn.status !== 'COMPLETE')));

  return (
    <div
      className={`group relative rounded-2xl border p-4 shadow-xs backdrop-blur-xs transition-all duration-200 hover:shadow-md ${
        isComplete
          ? 'border-slate-200 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/30 opacity-85 hover:opacity-100'
          : varianceState === 'OVERDUE'
          ? 'border-red-300 dark:border-red-900/80 bg-red-50/40 dark:bg-red-950/20 shadow-red-500/5'
          : varianceState === 'AT_RISK'
          ? 'border-orange-300 dark:border-orange-800/80 bg-orange-50/30 dark:bg-orange-950/20 shadow-orange-500/5'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div className="flex flex-col gap-3">
        {/* Top Target Time & Variance Ribbon */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/70 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 font-mono text-xs font-extrabold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
              <Clock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Target: {targetTimeStr}
            </span>
            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md border ${varianceBadgeClass}`}>
              {varianceText}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <TaskDependencyIndicator
              taskId={task.id}
              taskStatus={task.status}
              blockedBy={task.blockedBy}
              blocking={task.blocking}
            />
            <TaskCollaboratorIndicator
              taskId={task.id}
              collaborators={task.collaborators}
            />
            {isBlocked && (!task.blockedBy || task.blockedBy.length === 0) && (
              <span
                className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
                title="Blocked by incomplete prerequisite tasks"
              >
                <Lock className="h-2.5 w-2.5" />
                Blocked
              </span>
            )}
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
          </div>
        </div>

        {/* Task Title & Tags */}
        <div className="space-y-1.5">
          <Link
            href={`/tasks/${task.id}`}
            className="text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center justify-between gap-2"
          >
            <span className="line-clamp-2">{task.title}</span>
            <ArrowRight className="h-4 w-4 shrink-0 opacity-0 group-hover:opacity-100 text-indigo-500 transition-opacity" />
          </Link>

          {task.description && (
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{task.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {task.team?.name && (
              <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 dark:bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20">
                <Users className="h-2.5 w-2.5" />
                {task.team.name}
              </span>
            )}
            {task.category?.name && (
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                <Layers className="h-2.5 w-2.5 text-slate-400" />
                {task.category.name}
              </span>
            )}
            {task.process?.name && (
              <span className="inline-flex items-center rounded-md bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                {task.process.name}
              </span>
            )}
          </div>
        </div>

        {/* Footer: Assignee & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/70 pt-2.5 text-xs">
          {/* Assignee */}
          <div className="flex items-center gap-2">
            {task.assignedTo ? (
              <div className="flex items-center gap-1.5" title={`Assigned: ${task.assignedTo.name || task.assignedTo.email}`}>
                <Avatar name={task.assignedTo.name || 'User'} src={task.assignedTo.profileImage} size="sm" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 max-w-[110px] truncate">
                  {task.assignedTo.name || 'User'}
                </span>
              </div>
            ) : (
              <span className="text-xxs text-amber-600 dark:text-amber-400 font-medium italic flex items-center gap-1">
                <User className="h-3 w-3" /> Unassigned
              </span>
            )}
            <span className="text-xxs text-slate-400 dark:text-slate-500 border-l border-slate-200 dark:border-slate-800 pl-2">
              Est: {formatDuration(task.estimatedHours)}
            </span>
          </div>

          {/* Quick Action Buttons & Google Calendar Link */}
          <div className="flex items-center gap-1">
            <a
              href={generateGoogleCalendarUrl(task)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center rounded-lg p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
              title="Add to Google Calendar"
            >
              <Calendar className="h-3.5 w-3.5" />
            </a>

            {onQuickStatusChange && (
              <>
                {task.status !== 'COMPLETE' && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => onQuickStatusChange(task.id, 'COMPLETE')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 px-2 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all cursor-pointer"
                    title="Mark as Complete"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Done</span>
                  </button>
                )}

                {task.status === 'NOT_STARTED' && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => onQuickStatusChange(task.id, 'IN_PROGRESS')}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 dark:bg-blue-500/10 px-2 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 hover:bg-blue-100 dark:hover:bg-blue-500/20 transition-all cursor-pointer"
                    title="Start Task"
                  >
                    <Play className="h-3 w-3" />
                    <span>Start</span>
                  </button>
                )}

                {task.status !== 'SUPPORT_REQUIRED' && task.status !== 'COMPLETE' && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => onQuickStatusChange(task.id, 'SUPPORT_REQUIRED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-50 dark:bg-amber-500/10 px-2 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition-all cursor-pointer"
                    title="Flag Support Required"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    <span>Help</span>
                  </button>
                )}

                {task.status === 'COMPLETE' && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => onQuickStatusChange(task.id, 'IN_PROGRESS')}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer"
                    title="Reopen Task"
                  >
                    <span>Reopen</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
