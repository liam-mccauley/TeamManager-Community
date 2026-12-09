'use client';

import React from 'react';
import Link from 'next/link';
import { Link2, ArrowRight } from 'lucide-react';

export interface TaskDependencyIndicatorProps {
  taskId: string;
  taskStatus?: string;
  blockedBy?: Array<{
    id?: string;
    dependsOnId?: string;
    dependsOn?: {
      id?: string;
      title?: string;
      status?: string;
      isConfidential?: boolean;
    } | null;
  }>;
  blocking?: Array<{
    id?: string;
    taskId?: string;
    task?: {
      id?: string;
      title?: string;
      status?: string;
      isConfidential?: boolean;
    } | null;
  }>;
  size?: 'sm' | 'xs';
  className?: string;
  asLink?: boolean;
}

export default function TaskDependencyIndicator({
  taskId,
  taskStatus,
  blockedBy = [],
  blocking = [],
  size = 'xs',
  className = '',
  asLink = true,
}: TaskDependencyIndicatorProps) {
  const totalBlockers = blockedBy.length;
  const incompleteBlockers = blockedBy.filter(
    (b) => b.dependsOn && b.dependsOn.status !== 'COMPLETE'
  );
  const completedBlockers = totalBlockers - incompleteBlockers.length;
  const isBlocked = taskStatus !== 'COMPLETE' && incompleteBlockers.length > 0;

  const totalBlocking = blocking.length;

  if (totalBlockers === 0 && totalBlocking === 0) {
    return null;
  }

  // Construct tooltip content for prerequisites
  const blockersTooltip =
    totalBlockers > 0
      ? `Prerequisites (${completedBlockers}/${totalBlockers} completed):\n` +
        blockedBy
          .map((b) => `• ${b.dependsOn?.title || 'Task'} [${(b.dependsOn?.status || '').replace('_', ' ')}]`)
          .join('\n')
      : '';

  // Construct tooltip content for downstream blocking
  const blockingTooltip =
    totalBlocking > 0
      ? `Blocks ${totalBlocking} downstream task(s):\n` +
        blocking
          .map((b) => `• ${b.task?.title || 'Task'} [${(b.task?.status || '').replace('_', ' ')}]`)
          .join('\n')
      : '';

  const paddingClass = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  const iconSize = size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  const navigateToDependencies = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window !== 'undefined') {
      window.location.assign(`/tasks/${taskId}?tab=dependencies`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      navigateToDependencies(e);
    }
  };

  const prereqClass = `inline-flex items-center gap-1 rounded-md font-bold transition-all hover:scale-105 cursor-pointer ${paddingClass} ${
    isBlocked
      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/70 hover:border-amber-300 shadow-2xs'
      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-900 dark:hover:text-slate-200'
  }`;

  const downstreamClass = `inline-flex items-center gap-1 rounded-md font-bold transition-all hover:scale-105 cursor-pointer ${paddingClass} bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/70 hover:border-indigo-300 shadow-2xs`;

  return (
    <div
      className={`inline-flex items-center gap-1.5 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Prerequisites (Blocked By) Indicator */}
      {totalBlockers > 0 && (
        asLink ? (
          <Link
            href={`/tasks/${taskId}?tab=dependencies`}
            title={blockersTooltip}
            className={prereqClass}
          >
            <Link2 className={`${iconSize} shrink-0 ${isBlocked ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
            <span>
              {completedBlockers}/{totalBlockers}
            </span>
          </Link>
        ) : (
          <span
            role="link"
            tabIndex={0}
            title={blockersTooltip}
            onClick={navigateToDependencies}
            onKeyDown={handleKeyDown}
            className={prereqClass}
          >
            <Link2 className={`${iconSize} shrink-0 ${isBlocked ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
            <span>
              {completedBlockers}/{totalBlockers}
            </span>
          </span>
        )
      )}

      {/* Downstream (Blocking) Indicator */}
      {totalBlocking > 0 && (
        asLink ? (
          <Link
            href={`/tasks/${taskId}?tab=dependencies`}
            title={blockingTooltip}
            className={downstreamClass}
          >
            <ArrowRight className={`${iconSize} shrink-0 text-indigo-500 dark:text-indigo-400`} />
            <span>{totalBlocking}</span>
          </Link>
        ) : (
          <span
            role="link"
            tabIndex={0}
            title={blockingTooltip}
            onClick={navigateToDependencies}
            onKeyDown={handleKeyDown}
            className={downstreamClass}
          >
            <ArrowRight className={`${iconSize} shrink-0 text-indigo-500 dark:text-indigo-400`} />
            <span>{totalBlocking}</span>
          </span>
        )
      )}
    </div>
  );
}
