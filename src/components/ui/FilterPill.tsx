'use client';

import React, { useEffect, useRef, useState, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface FilterPillOption {
  label: string;
  value: string;
}

export interface FilterPillProps {
  /** Facet name, e.g. "Priority". Used for the pill text and accessible name. */
  label: string;
  /** Current value. An empty string means "no filter" (the "All …" option). */
  value: string;
  options: FilterPillOption[];
  onChange: (value: string) => void;
  icon?: React.ReactNode;
  /** Show a search box once the option list exceeds this length. */
  searchThreshold?: number;
  className?: string;
}

/**
 * Linear-style faceted filter pill with top layer Popover rendering.
 * Escapes card stacking contexts and backdrop-filters by rendering
 * into document.body with native HTML Popover API (popover="auto").
 */
export default function FilterPill({
  label,
  value,
  options,
  onChange,
  icon,
  searchThreshold = 7,
  className = '',
}: FilterPillProps) {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    placement: 'top' | 'bottom';
  }>({ left: 0, placement: 'bottom' });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  const isActive = value !== '';
  const selected = options.find((o) => o.value === value);
  const showSearch = options.length > searchThreshold;
  const visibleOptions = query
    ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : options;

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    const placement: 'top' | 'bottom' = spaceBelow < 260 && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - 248));

    setCoords({
      placement,
      top: placement === 'bottom' ? rect.bottom + 6 : undefined,
      bottom: placement === 'top' ? window.innerHeight - rect.top + 6 : undefined,
      left,
    });
  }, []);

  // Update coords and handle window scroll/resize while open
  useEffect(() => {
    if (!isOpen) return;
    updateCoords();

    const handleScrollOrResize = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setIsOpen(false);
      } else {
        updateCoords();
      }
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updateCoords]);

  // Sync native Popover API state
  useEffect(() => {
    const el = popoverRef.current;
    if (!el || typeof el.showPopover !== 'function') return;
    try {
      if (isOpen && !el.matches(':popover-open')) {
        el.showPopover();
      } else if (!isOpen && el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch {
      // Ignored if state matches or disconnected
    }
  }, [isOpen]);

  // Native popover toggle event listener
  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const handleToggle = (e: Event) => {
      const toggleEvent = e as any;
      if (toggleEvent.newState === 'closed') {
        setIsOpen(false);
      }
    };
    el.addEventListener('toggle', handleToggle);
    return () => el.removeEventListener('toggle', handleToggle);
  }, []);

  // Outside click & Escape fallback (handles non-popover / jsdom environments)
  useEffect(() => {
    if (!isOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) setQuery('');
  }, [isOpen]);

  const choose = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  const handleToggleClick = () => {
    if (!isOpen) {
      updateCoords();
    }
    setIsOpen((o) => !o);
  };

  return (
    <div ref={containerRef} className={`relative inline-flex ${className}`}>
      <div
        className={`inline-flex items-center rounded-full border text-xs font-medium transition-all duration-150 ${
          isActive
            ? 'border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-50 dark:hover:bg-white/[0.06]'
        }`}
      >
        <button
          ref={triggerRef}
          type="button"
          aria-label={`${label} filter`}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          data-active={isActive ? 'true' : 'false'}
          onClick={handleToggleClick}
          className={`inline-flex items-center gap-1.5 py-1.5 ${isActive ? 'pl-3 pr-1.5' : 'px-3'} rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 active:scale-[0.98] transition-transform`}
        >
          {icon && <span className="shrink-0 opacity-70" aria-hidden="true">{icon}</span>}
          <span className="truncate max-w-[14rem]">
            {isActive && selected ? `${label}: ${selected.label}` : label}
          </span>
          {!isActive && (
            <ChevronDown
              aria-hidden="true"
              className={`h-3 w-3 opacity-60 transition-transform ${isOpen ? 'rotate-180' : ''}`}
            />
          )}
        </button>
        {isActive && (
          <button
            type="button"
            aria-label={`Clear ${label} filter`}
            onClick={() => onChange('')}
            className="mr-1 rounded-full p-0.5 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Accessible underlying select for form sync and testing compatibility */}
      <select
        aria-hidden="true"
        tabIndex={-1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only pointer-events-none"
      >
        {options.map((opt) => (
          <option key={`${opt.value}-${opt.label}`} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Floating Popover rendered in Top Layer / Portal */}
      {isOpen && mounted && typeof document !== 'undefined' && createPortal(
        <div
          ref={popoverRef}
          id={popoverId}
          popover="auto"
          style={{
            position: 'fixed',
            top: coords.top !== undefined ? `${coords.top}px` : undefined,
            bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
            left: `${coords.left}px`,
            width: '240px',
            margin: 0,
            zIndex: 99999,
          }}
          className="m-0 p-1.5 w-60 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 shadow-2xl shadow-slate-900/10 dark:shadow-black/60 backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          {showSearch && (
            <div className="relative mb-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${label.toLowerCase()}...`}
                className="w-full rounded-lg bg-slate-50 dark:bg-slate-800/80 pl-8 pr-2 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500/50"
              />
            </div>
          )}
          <div role="listbox" aria-label={`${label} options`} className="max-h-64 overflow-y-auto space-y-0.5">
            {visibleOptions.length === 0 ? (
              <div className="py-3 text-center text-xs text-slate-400">No matches</div>
            ) : (
              visibleOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={`${opt.value}-${opt.label}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => choose(opt.value)}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
