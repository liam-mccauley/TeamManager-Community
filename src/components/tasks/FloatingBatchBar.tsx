'use client';

import React from 'react';
import { X } from 'lucide-react';
import Button from '../ui/Button';

export const BATCH_STATUS_OPTIONS = [
  { value: 'NOT_STARTED', label: 'Not Started', dot: 'bg-slate-400' },
  { value: 'IN_PROGRESS', label: 'In Progress', dot: 'bg-indigo-500' },
  { value: 'SUPPORT_REQUIRED', label: 'Support Required', dot: 'bg-amber-500' },
  { value: 'COMPLETE', label: 'Complete', dot: 'bg-emerald-500' },
];

export interface FloatingBatchBarProps {
  count: number;
  status: string;
  onStatusChange: (status: string) => void;
  onApply: () => void;
  onClear: () => void;
  isApplying?: boolean;
}

/**
 * Floating "island" dock pinned to the bottom of the viewport while tasks are
 * selected. Replaces the static in-flow banner so the table no longer shifts.
 */
export default function FloatingBatchBar({
  count,
  status,
  onStatusChange,
  onApply,
  onClear,
  isApplying = false,
}: FloatingBatchBarProps) {
  if (count <= 0) return null;

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="fixed bottom-4 sm:bottom-6 left-1/2 z-40 -translate-x-1/2 w-[calc(100vw-1.5rem)] sm:w-auto max-w-3xl flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-slate-900/85 px-3 py-2.5 shadow-2xl shadow-slate-900/15 dark:shadow-black/60 backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      <span className="inline-flex items-center rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-bold text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2)]">
        {count} task{count === 1 ? '' : 's'} selected
      </span>

      <span className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-white/10" aria-hidden="true" />

      <div
        role="radiogroup"
        aria-label="Batch status action"
        className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-0.5"
      >
        {BATCH_STATUS_OPTIONS.map((opt) => {
          const checked = status === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onStatusChange(opt.value)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                checked
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${opt.dot}`} aria-hidden="true" />
              {opt.label}
            </button>
          );
        })}
      </div>

      <Button size="sm" disabled={!status || isApplying} isLoading={isApplying} onClick={onApply}>
        Apply Status
      </Button>

      <button
        type="button"
        aria-label="Clear selection"
        onClick={onClear}
        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
