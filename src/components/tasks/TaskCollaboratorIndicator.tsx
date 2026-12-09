'use client';

import React from 'react';
import Link from 'next/link';
import { Users } from 'lucide-react';

export interface TaskCollaboratorIndicatorProps {
  taskId: string;
  collaborators?: Array<{
    id?: string;
    userId?: string;
    status?: string;
    completedAt?: string | Date | null;
    user?: {
      id?: string;
      name?: string | null;
      email?: string | null;
      profileImage?: string | null;
      teams?: Array<{ team?: { id?: string; name?: string } }>;
    } | null;
  }> | any[];
  size?: 'sm' | 'xs';
  className?: string;
  asLink?: boolean;
}

export default function TaskCollaboratorIndicator({
  taskId,
  collaborators = [],
  size = 'xs',
  className = '',
  asLink = true,
}: TaskCollaboratorIndicatorProps) {
  if (!collaborators || collaborators.length < 2) {
    return null;
  }

  const total = collaborators.length;
  const completed = collaborators.filter((c) => c.status === 'COMPLETE').length;
  const hasSupportRequired = collaborators.some((c) => c.status === 'SUPPORT_REQUIRED');
  const isAllComplete = completed === total;

  const tooltipLines = [
    `Collaborators (${completed}/${total} completed):`,
    ...collaborators.map((c) => {
      const name = c.user?.name || 'Member';
      const statusLabel = (c.status || 'NOT_STARTED').replace('_', ' ');
      const teamName = c.user?.teams?.[0]?.team?.name;
      return `• ${name} [${statusLabel}]${teamName ? ` - ${teamName}` : ''}`;
    }),
  ];
  const tooltip = tooltipLines.join('\n');

  const paddingClass = size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs';
  const iconSize = size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  let badgeColor = 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/70 hover:border-indigo-300';
  if (isAllComplete) {
    badgeColor = 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70 hover:border-emerald-300';
  } else if (hasSupportRequired) {
    badgeColor = 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800/70 hover:border-red-300';
  }

  const badgeClass = `inline-flex items-center gap-1 rounded-md font-bold transition-all hover:scale-105 shadow-2xs cursor-pointer ${paddingClass} ${badgeColor}`;

  const navigateToCollaborators = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window !== 'undefined') {
      window.location.assign(`/tasks/${taskId}?tab=collaborators`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      navigateToCollaborators(e);
    }
  };

  return (
    <div
      className={`inline-flex items-center ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {asLink ? (
        <Link
          href={`/tasks/${taskId}?tab=collaborators`}
          title={tooltip}
          className={badgeClass}
        >
          <Users className={`${iconSize} shrink-0`} />
          <span>
            {completed}/{total}
          </span>
        </Link>
      ) : (
        <span
          role="link"
          tabIndex={0}
          title={tooltip}
          onClick={navigateToCollaborators}
          onKeyDown={handleKeyDown}
          className={badgeClass}
        >
          <Users className={`${iconSize} shrink-0`} />
          <span>
            {completed}/{total}
          </span>
        </span>
      )}
    </div>
  );
}
