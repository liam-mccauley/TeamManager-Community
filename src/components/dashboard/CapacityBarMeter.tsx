'use client';

import React from 'react';
import { formatHours, formatDurationDetailed } from '@/lib/duration';

export interface CapacityBarMeterProps {
  completedHours?: number;
  committedHours: number;
  recurringHours?: number;
  totalAvailableHours: number;
  className?: string;
  showLegend?: boolean;
}

export default function CapacityBarMeter({
  completedHours = 0,
  committedHours,
  recurringHours = 0,
  totalAvailableHours,
  className = '',
  showLegend = true,
}: CapacityBarMeterProps) {
  const totalAllocated = completedHours + committedHours + recurringHours;
  const freeHours = Math.max(0, totalAvailableHours - totalAllocated);
  const utilPercent =
    totalAvailableHours > 0
      ? Math.round((totalAllocated / totalAvailableHours) * 100)
      : 0;

  // Status computation
  let statusText = 'Active';
  let statusBadgeClass =
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20';
  let dotClass = 'bg-emerald-500';

  if (utilPercent > 70 && utilPercent <= 95) {
    statusText = 'Busy';
    statusBadgeClass =
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20';
    dotClass = 'bg-amber-500';
  } else if (utilPercent > 95) {
    statusText = 'Overloaded';
    statusBadgeClass =
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20';
    dotClass = 'bg-red-500';
  }

  // Segment widths in percentage relative to totalAvailableHours (clamped to 100% total visual width)
  const completedWidth =
    totalAvailableHours > 0
      ? Math.min(100, (completedHours / totalAvailableHours) * 100)
      : 0;
  const committedWidth =
    totalAvailableHours > 0
      ? Math.min(Math.max(0, 100 - completedWidth), (committedHours / totalAvailableHours) * 100)
      : 0;
  const recurringWidth =
    totalAvailableHours > 0
      ? Math.min(Math.max(0, 100 - completedWidth - committedWidth), (recurringHours / totalAvailableHours) * 100)
      : 0;

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Header with Utilisation and Status Pill */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xxs font-semibold border ${statusBadgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass} animate-pulse`} />
            {statusText}
          </span>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {utilPercent}%
          </span>
        </div>
        <span
          className="text-slate-400 text-xxs cursor-help"
          title={
            completedHours > 0
              ? `Allocated: ${formatDurationDetailed(totalAllocated)} (${formatDurationDetailed(completedHours)} completed + ${formatDurationDetailed(committedHours + recurringHours)} active) of ${formatDurationDetailed(totalAvailableHours)} (${utilPercent}%)`
              : `Allocated: ${formatDurationDetailed(totalAllocated)} of ${formatDurationDetailed(totalAvailableHours)} (${utilPercent}%)`
          }
        >
          {formatHours(totalAllocated)} / {formatHours(totalAvailableHours)}
        </span>
      </div>

      {/* Segmented Progress Bar */}
      <div
        role="progressbar"
        aria-valuenow={utilPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Capacity Utilisation"
        className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex shadow-inner"
      >
        {completedWidth > 0 && (
          <div
            style={{ width: `${completedWidth}%` }}
            className="h-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-300"
            title={`Completed: ${formatDurationDetailed(completedHours)}`}
          />
        )}
        {committedWidth > 0 && (
          <div
            style={{ width: `${committedWidth}%` }}
            className={`h-full transition-all duration-300 ${
              utilPercent > 95
                ? 'bg-red-500'
                : 'bg-indigo-600 dark:bg-indigo-500'
            }`}
            title={`Committed / Active: ${formatDurationDetailed(committedHours)}`}
          />
        )}
        {recurringWidth > 0 && (
          <div
            style={{ width: `${recurringWidth}%` }}
            className="h-full bg-purple-500 dark:bg-purple-400 transition-all duration-300"
            title={`Recurring: ${formatDurationDetailed(recurringHours)}`}
          />
        )}
      </div>

      {/* Legend */}
      {showLegend && (
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
          {completedHours > 0 && (
            <div className="flex items-center gap-1" title={formatDurationDetailed(completedHours)}>
              <span className="h-2 w-2 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0" />
              <span>{formatHours(completedHours)} done</span>
            </div>
          )}
          <div className="flex items-center gap-1" title={formatDurationDetailed(committedHours)}>
            <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-500 shrink-0" />
            <span>{formatHours(committedHours)} {completedHours > 0 ? 'active' : 'committed'}</span>
          </div>
          {recurringHours > 0 && (
            <div className="flex items-center gap-1" title={formatDurationDetailed(recurringHours)}>
              <span className="h-2 w-2 rounded-full bg-purple-500 dark:bg-purple-400 shrink-0" />
              <span>{formatHours(recurringHours)} recurring</span>
            </div>
          )}
          <div className="flex items-center gap-1" title={formatDurationDetailed(freeHours)}>
            <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-700 shrink-0" />
            <span>{formatHours(freeHours)} free</span>
          </div>
        </div>
      )}
    </div>
  );
}
