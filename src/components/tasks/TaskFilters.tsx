'use client';

import React, { useEffect, useRef } from 'react';
import FilterPill from '../ui/FilterPill';
import { Search, RotateCcw, Calendar, User, Flag, Users, Tag, Star, Zap, LifeBuoy } from 'lucide-react';
import { DueTimeframe } from '@/lib/date-filters';

export interface FilterState {
  search: string;
  statuses?: string[];
  status?: string;
  priority: string;
  categoryId: string;
  teamId: string;
  assignedTo?: string;
  timeframe?: DueTimeframe;
  dueDateFrom?: string;
  dueDateTo?: string;
}

interface TaskFiltersProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  categories: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  users?: { id: string; name: string }[];
  currentUserId?: string;
  showAssignee?: boolean;
  showTeam?: boolean;
  showTimeframe?: boolean;
}

const DEFAULT_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'SUPPORT_REQUIRED'];

const STATUS_OPTIONS = [
  {
    key: 'NOT_STARTED',
    label: 'Not Started',
    dot: 'bg-slate-400',
    activeClass: 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200',
  },
  {
    key: 'IN_PROGRESS',
    label: 'In Progress',
    dot: 'bg-indigo-500',
    activeClass: 'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  },
  {
    key: 'SUPPORT_REQUIRED',
    label: 'Support Required',
    dot: 'bg-amber-500',
    activeClass: 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  {
    key: 'COMPLETE',
    label: 'Complete',
    dot: 'bg-emerald-500',
    activeClass: 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
];

const TIMEFRAME_OPTIONS: { key: DueTimeframe; label: string }[] = [
  { key: 'TODAY', label: 'Due Today' },
  { key: 'THIS_WEEK', label: 'This Week' },
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'ALL', label: 'All Dates' },
  { key: 'CUSTOM', label: 'Custom Range' },
];

const PRIORITY_OPTIONS = [
  { label: 'All Priorities', value: '' },
  { label: 'Low', value: 'LOW' },
  { label: 'Medium', value: 'MEDIUM' },
  { label: 'High', value: 'HIGH' },
  { label: 'Urgent', value: 'URGENT' },
];

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export default function TaskFilters({
  filters,
  onChange,
  categories = [],
  teams = [],
  users = [],
  currentUserId,
  showAssignee = false,
  showTeam = true,
  showTimeframe = true,
}: TaskFiltersProps) {
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" focuses the search box (Linear / GitHub convention)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleReset = () => {
    onChange({
      search: '',
      statuses: [...DEFAULT_STATUSES],
      status: '',
      priority: '',
      categoryId: '',
      teamId: '',
      assignedTo: '',
      timeframe: showTimeframe ? 'TODAY' : filters.timeframe,
      dueDateFrom: '',
      dueDateTo: '',
    });
  };

  const otherUsers = [...users]
    .filter((u) => u.id !== currentUserId && u.id !== 'me')
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const sortedTeams = [...teams].sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const userOptions = [
    { label: 'All Assignees', value: '' },
    { label: '★ Assigned to Me', value: 'me' },
    ...otherUsers.map((u) => ({ label: u.name, value: u.id })),
  ];

  const teamOptions = [
    { label: 'All Teams', value: '' },
    ...sortedTeams.map((t) => ({ label: t.name, value: t.id })),
  ];

  const categoryOptions = [
    { label: 'All Categories', value: '' },
    ...categories.map((c) => ({ label: c.name, value: c.id })),
  ];

  const isCustomFiltered =
    Boolean(filters.search) ||
    Boolean(filters.priority) ||
    Boolean(filters.categoryId) ||
    Boolean(filters.teamId) ||
    Boolean(filters.assignedTo) ||
    Boolean(filters.status) ||
    (showTimeframe && ((filters.timeframe && filters.timeframe !== 'TODAY') || Boolean(filters.dueDateFrom) || Boolean(filters.dueDateTo))) ||
    (filters.statuses &&
      (filters.statuses.length !== 3 ||
        filters.statuses.includes('COMPLETE') ||
        !filters.statuses.includes('NOT_STARTED') ||
        !filters.statuses.includes('IN_PROGRESS') ||
        !filters.statuses.includes('SUPPORT_REQUIRED')));

  // ── Quick presets ────────────────────────────────────────────────
  const isMyTasks = filters.assignedTo === 'me';
  const isUrgent = filters.priority === 'URGENT';
  const isNeedsSupport =
    !!filters.statuses && filters.statuses.length === 1 && filters.statuses[0] === 'SUPPORT_REQUIRED';

  const presets = [
    ...(showAssignee
      ? [
          {
            key: 'mine',
            label: '★ Mine',
            icon: <Star className="h-3 w-3" aria-hidden="true" />,
            active: isMyTasks,
            toggle: () => onChange({ ...filters, assignedTo: isMyTasks ? '' : 'me' }),
          },
        ]
      : []),
    {
      key: 'urgent',
      label: 'Urgent',
      icon: <Zap className="h-3 w-3" aria-hidden="true" />,
      active: isUrgent,
      toggle: () => onChange({ ...filters, priority: isUrgent ? '' : 'URGENT' }),
    },
    {
      key: 'support',
      label: 'Needs Support',
      icon: <LifeBuoy className="h-3 w-3" aria-hidden="true" />,
      active: isNeedsSupport,
      toggle: () =>
        onChange({
          ...filters,
          statuses: isNeedsSupport ? [...DEFAULT_STATUSES] : ['SUPPORT_REQUIRED'],
          status: '',
        }),
    },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/40 p-3 sm:p-3.5 space-y-3 backdrop-blur-xs shadow-xs">
      {/* Row 1: search + facet pills */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            aria-label="Search tasks"
            placeholder="Search tasks..."
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] pl-9 pr-9 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 transition-all focus:outline-none focus:border-indigo-400 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-indigo-500/20"
          />
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400"
          >
            /
          </kbd>
        </div>

        {showAssignee && (
          <FilterPill
            label="Assignee"
            icon={<User className="h-3.5 w-3.5" />}
            value={filters.assignedTo || ''}
            options={userOptions}
            onChange={(v) => onChange({ ...filters, assignedTo: v })}
          />
        )}
        <FilterPill
          label="Priority"
          icon={<Flag className="h-3.5 w-3.5" />}
          value={filters.priority}
          options={PRIORITY_OPTIONS}
          onChange={(v) => onChange({ ...filters, priority: v })}
        />
        {showTeam && (
          <FilterPill
            label="Team"
            icon={<Users className="h-3.5 w-3.5" />}
            value={filters.teamId}
            options={teamOptions}
            onChange={(v) => onChange({ ...filters, teamId: v })}
          />
        )}
        <FilterPill
          label="Category"
          icon={<Tag className="h-3.5 w-3.5" />}
          value={filters.categoryId}
          options={categoryOptions}
          onChange={(v) => onChange({ ...filters, categoryId: v })}
        />

        {isCustomFiltered && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Clear Filters
          </button>
        )}
      </div>

      {/* Row 2: due date segmented control + status chips + presets */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-3 border-t border-slate-100 dark:border-white/5 text-xs">
        {showTimeframe && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-slate-500 dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Due
            </span>
            <div className="flex flex-wrap items-center rounded-xl bg-slate-100 dark:bg-white/5 p-0.5">
              {TIMEFRAME_OPTIONS.map((tf) => {
                const active = (filters.timeframe || 'TODAY') === tf.key;
                return (
                  <button
                    key={tf.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange({ ...filters, timeframe: tf.key })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                      active
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tf.label}
                  </button>
                );
              })}
            </div>

            {filters.timeframe === 'CUSTOM' && (
              <div className="flex flex-wrap items-center gap-2 animate-in fade-in duration-150">
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">From</span>
                  <input
                    type="date"
                    aria-label="Due Date From"
                    value={filters.dueDateFrom || ''}
                    onChange={(e) => onChange({ ...filters, dueDateFrom: e.target.value })}
                    className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-2.5 py-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">To</span>
                  <input
                    type="date"
                    aria-label="Due Date To"
                    value={filters.dueDateTo || ''}
                    onChange={(e) => onChange({ ...filters, dueDateTo: e.target.value })}
                    className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Status chips — visually pills, semantically checkboxes */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status">
          {STATUS_OPTIONS.map((s) => {
            const isChecked = filters.statuses
              ? filters.statuses.includes(s.key)
              : filters.status
              ? filters.status === s.key
              : s.key !== 'COMPLETE';
            return (
              <label
                key={s.key}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer select-none transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500/40 ${
                  isChecked
                    ? s.activeClass
                    : 'border-dashed border-slate-200 dark:border-white/10 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={isChecked}
                  onChange={(e) => {
                    const current = filters.statuses || [...DEFAULT_STATUSES];
                    const updated = e.target.checked
                      ? [...current, s.key]
                      : current.filter((k) => k !== s.key);
                    onChange({ ...filters, statuses: updated, status: '' });
                  }}
                />
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${isChecked ? s.dot : 'bg-slate-300 dark:bg-slate-600'}`}
                />
                <span>{s.label}</span>
              </label>
            );
          })}
        </div>

        {/* Quick presets */}
        <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
          {presets.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={p.active}
              onClick={p.toggle}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all active:scale-[0.97] ${
                p.active
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {p.icon}
              {p.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
