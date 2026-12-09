'use client';

import React from 'react';
import Link from 'next/link';
import PriorityBadge from './PriorityBadge';
import StatusBadge from './StatusBadge';
import TaskQuickStatusMenu from './TaskQuickStatusMenu';
import TaskDependencyIndicator from './TaskDependencyIndicator';
import TaskCollaboratorIndicator from './TaskCollaboratorIndicator';
import Avatar from '../ui/Avatar';
import TeamIcon from '../ui/TeamIcon';
import SkillIcon from '../ui/SkillIcon';
import { Clock, Calendar, Users, Lock, EyeOff, Award, Pencil } from 'lucide-react';
import { formatDuration } from '@/lib/duration';
import { resolveTaskTargetId } from '@/lib/recurrence';

interface TaskCardProps {
  task: {
    id: string;
    title: string;
    description?: string | null;
    status: string;
    priority: string;
    dueDate: string | Date;
    estimatedHours: number;
    isConfidential?: boolean;
    isRollover?: boolean;
    originalDueDate?: string | Date | null;
    assignedTo?: { id?: string; name?: string | null; email?: string | null; profileImage?: string | null } | null;
    team?: { id?: string; name?: string | null; icon?: string | null } | null;
    category?: { id?: string; name?: string | null } | null;
    requiredSkills?: Array<{
      id?: string;
      skillId?: string;
      skill?: { id: string; name: string; icon?: string | null };
    }>;
    collaborators?: Array<{
      id?: string;
      userId?: string;
      status?: string;
      user?: { id?: string; name?: string | null; email?: string | null; profileImage?: string | null } | null;
    }>;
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
    isBlocked?: boolean;
  };
  onStatusChange?: (newStatus: string) => void;
  onStopTracking?: (taskId: string, taskTitle: string) => void;
  onEdit?: (task: any) => void;
}

export default function TaskCard({ task, onStatusChange, onStopTracking, onEdit }: TaskCardProps) {
  const isOverdue = new Date(task.dueDate) < new Date() && task.status !== 'COMPLETE';
  const isBlocked =
    task.status !== 'COMPLETE' &&
    (task.isBlocked ||
      (task.blockedBy && task.blockedBy.some((b) => b.dependsOn && b.dependsOn.status !== 'COMPLETE')));

  const dueDateObj = new Date(task.dueDate);
  const dateStr = dueDateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const timeStr = dueDateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const priorityAccents: Record<string, string> = {
    URGENT: 'border-l-4 border-l-red-500',
    HIGH: 'border-l-4 border-l-amber-500',
    MEDIUM: 'border-l-4 border-l-indigo-500',
    LOW: 'border-l-4 border-l-slate-400 dark:border-l-slate-600',
  };
  const priorityAccent = priorityAccents[task.priority] || 'border-l-4 border-l-slate-400';

  const targetTaskId = resolveTaskTargetId(task as any);
  const isProjected = Boolean((task as any).isProjectedRecurring);

  return (
    <Link
      href={`/tasks/${targetTaskId}`}
      data-task-card="true"
      className={`task-card block rounded-2xl border p-4 shadow-xs backdrop-blur-xs transition-all duration-200 hover:scale-[1.01] hover:shadow-md overflow-hidden ${priorityAccent} ${
        isOverdue
          ? 'border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 hover:border-red-300 dark:hover:border-red-700'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-900/80'
      }`}
    >
      {/* Top Meta Row: Priority Badge & Indicators */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <PriorityBadge priority={task.priority} />
        <div className="flex items-center gap-1.5 shrink-0">
          {isBlocked && (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
              title="Blocked by incomplete prerequisite tasks"
            >
              <Lock className="h-2.5 w-2.5" />
              Blocked
            </span>
          )}
          <TaskDependencyIndicator
            taskId={task.id}
            taskStatus={task.status}
            blockedBy={task.blockedBy}
            blocking={task.blocking}
            asLink={false}
          />
          <TaskCollaboratorIndicator
            taskId={task.id}
            collaborators={task.collaborators}
            asLink={false}
          />
        </div>
      </div>

      {/* Task Title (Takes Full Width) */}
      <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 line-clamp-2 flex items-center gap-1.5">
        {task.isConfidential && (
          <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
        )}
        <span>{task.title}</span>
      </h4>

      {task.description && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{task.description}</p>
      )}

      {/* Team, Category & Skill Tags */}
      {(task.team?.name || task.category?.name || (task.requiredSkills && task.requiredSkills.length > 0) || (task as any).isProjectedRecurring || (task as any).isRollover) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(task as any).isRollover && (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-950/80 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800"
              title={(task as any).originalDueDate ? `Rolled over from original deadline: ${new Date((task as any).originalDueDate).toLocaleDateString()}` : 'Rolled over from earlier date'}
            >
              ⚠️ ROLLOVER{(task as any).originalDueDate ? ` • Orig: ${new Date((task as any).originalDueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
            </span>
          )}
          {(task as any).isProjectedRecurring && (
            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              ↻ Projected Recurring
            </span>
          )}
          {task.team?.name && (
            <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 dark:bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-500/20">
              <TeamIcon icon={task.team.icon} size="xs" />
              {task.team.name}
            </span>
          )}
          {task.category?.name && (
            <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300">
              {task.category.name}
            </span>
          )}
          {task.requiredSkills && task.requiredSkills.length > 0 && (
            <>
              {task.requiredSkills.map((rs, idx) => {
                const skillName = rs.skill?.name || (rs as any).name || 'Skill';
                const key = rs.id || rs.skillId || idx;
                return (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                  >
                    <SkillIcon icon={rs.skill?.icon} name={skillName} size="xs" />
                    {skillName}
                  </span>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Footer: Date/Time + Duration (Left) & Assignee Avatar + Quick Actions (Right) */}
      <div className="task-footer mt-4 flex flex-wrap items-center justify-between gap-y-2 gap-x-2 border-t border-slate-100 dark:border-slate-800/80 pt-3 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <span
            className={`inline-flex items-center gap-1 ${isOverdue ? 'text-red-600 dark:text-red-400 font-semibold' : ''}`}
            title={`Due: ${dateStr} at ${timeStr}`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>{dateStr} {timeStr}</span>
          </span>
          <span
            className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500"
            title={`Estimated: ${formatDuration(task.estimatedHours)}`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>{formatDuration(task.estimatedHours)}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {task.assignedTo ? (
            <div className="shrink-0" title={`Assigned to: ${task.assignedTo.name || task.assignedTo.email}`}>
              <Avatar name={task.assignedTo.name || 'User'} src={task.assignedTo.profileImage} size="sm" />
            </div>
          ) : (
            <span className="text-xxs text-slate-400 dark:text-slate-500 italic shrink-0">Unassigned</span>
          )}
          <div
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            className="flex items-center gap-1 shrink-0"
          >
            {onStopTracking && (
              <button
                type="button"
                onClick={() => onStopTracking(task.id, task.title)}
                title="Stop tracking task"
                aria-label={`Stop tracking task ${task.title}`}
                className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
            )}
            {!isProjected && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(task)}
                title="Quick edit task"
                aria-label={`Edit task ${task.title}`}
                data-testid={`quick-edit-task-${task.id}`}
                className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {!isProjected && (
              <TaskQuickStatusMenu task={task} onStatusChange={onStatusChange} />
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
