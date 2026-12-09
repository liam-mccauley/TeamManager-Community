'use client';

import React from 'react';
import Link from 'next/link';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Avatar from '../ui/Avatar';
import StatusBadge from './StatusBadge';
import PriorityBadge from './PriorityBadge';
import { TodayTask } from './TodayTaskCard';
import { getTeamIconComponent } from '@/lib/avatar-and-icon-library';
import { formatDuration } from '@/lib/duration';
import {
  Clock,
  User,
  ExternalLink,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';

interface TimelineTaskModalProps {
  task: TodayTask | null;
  isOpen: boolean;
  onClose: () => void;
  teamManagerName?: string | null;
  currentTime?: Date;
}

export default function TimelineTaskModal({
  task,
  isOpen,
  onClose,
  teamManagerName,
  currentTime = new Date(),
}: TimelineTaskModalProps) {
  if (!task) return null;

  const targetDate = new Date(task.dueDate);
  const durationHours = task.estimatedHours && task.estimatedHours > 0 ? task.estimatedHours : 0.5;
  const startDate = new Date(targetDate.getTime() - durationHours * 3600000);

  const startTimeStr = startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const deadlineTimeStr = targetDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const TeamIcon = getTeamIconComponent(task.team?.id ? (task.team as any).icon : 'users');
  const isComplete = task.status === 'COMPLETE';
  const isOverdue = !isComplete && currentTime.getTime() > targetDate.getTime();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Task Details" maxWidth="sm">
      <div className="space-y-4 text-xs">
        {/* Title & Badges */}
        <div>
          <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {isOverdue && (
              <span className="inline-flex items-center gap-1 rounded bg-red-100 dark:bg-red-950/60 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-300">
                <AlertCircle className="h-3 w-3" />
                Overdue
              </span>
            )}
            {task.rolledOverFrom && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 border border-amber-300/50 dark:border-amber-700/50">
                <RotateCcw className="h-3 w-3" />
                Rolled over from {new Date(task.rolledOverFrom).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </span>
            )}
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
            {task.title}
          </h3>
        </div>

        {/* Compact Details Grid */}
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3 space-y-2.5">
          {/* Scheduled Window */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 shrink-0">
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
              Scheduled Working Window
            </span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 text-right">
              {startTimeStr} – {deadlineTimeStr} ({formatDuration(durationHours)})
            </span>
          </div>

          {/* Team & Manager */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/50 dark:border-slate-800/60 pt-2">
            <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 shrink-0">
              <TeamIcon className="h-3.5 w-3.5 text-purple-500" />
              Team
            </span>
            <div className="text-right truncate">
              <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                {task.team?.name || 'Unassigned'}
              </span>
              {teamManagerName && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                  Manager: {teamManagerName}
                </span>
              )}
            </div>
          </div>

          {/* Assigned To */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200/50 dark:border-slate-800/60 pt-2">
            <span className="text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 shrink-0">
              <User className="h-3.5 w-3.5 text-emerald-500" />
              Assigned To
            </span>
            {task.assignedTo ? (
              <div className="flex items-center gap-1.5 truncate">
                <Avatar name={task.assignedTo.name || 'User'} src={task.assignedTo.profileImage} size="xs" />
                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {task.assignedTo.name}
                </span>
              </div>
            ) : (
              <span className="text-slate-400 italic">Unassigned</span>
            )}
          </div>
        </div>

        {/* Footer Link & Close */}
        <div className="flex items-center justify-between pt-1">
          <Link
            href={`/tasks/${task.id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Full Task Workspace
          </Link>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
