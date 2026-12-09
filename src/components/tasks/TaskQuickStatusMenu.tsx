'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/lib/api';
import { Play, Check, RotateCcw, MoreHorizontal, AlertCircle } from 'lucide-react';

interface TaskQuickStatusMenuProps {
  task: { id: string; status: string; collaborators?: any[] };
  onStatusChange?: (newStatus: string) => void;
  className?: string;
}

interface StatusOptionConfig {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  badgeBg: string;
  textColor: string;
  activeBg: string;
  hoverBg: string;
  checkColor: string;
}

const ALL_STATUSES: StatusOptionConfig[] = [
  {
    key: 'NOT_STARTED',
    label: 'Not Started',
    icon: RotateCcw,
    iconClass: 'text-slate-600 dark:text-slate-300 stroke-[2]',
    badgeBg: 'bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700',
    textColor: 'text-slate-700 dark:text-slate-200 font-semibold',
    activeBg: 'bg-slate-100 dark:bg-slate-800/90 ring-1 ring-slate-300 dark:ring-slate-700',
    hoverBg: 'hover:bg-slate-50 dark:hover:bg-slate-800/50',
    checkColor: 'text-slate-600 dark:text-slate-400',
  },
  {
    key: 'IN_PROGRESS',
    label: 'In Progress',
    icon: Play,
    iconClass: 'text-blue-600 dark:text-blue-400 fill-blue-600 dark:fill-blue-400',
    badgeBg: 'bg-blue-100 dark:bg-blue-950/80 border border-blue-300 dark:border-blue-700/80',
    textColor: 'text-blue-700 dark:text-blue-300 font-bold',
    activeBg: 'bg-blue-50/90 dark:bg-blue-950/50 ring-1 ring-blue-400 dark:ring-blue-600',
    hoverBg: 'hover:bg-blue-50/60 dark:hover:bg-blue-950/30',
    checkColor: 'text-blue-600 dark:text-blue-400',
  },
  {
    key: 'SUPPORT_REQUIRED',
    label: 'Support Required',
    icon: AlertCircle,
    iconClass: 'text-amber-600 dark:text-amber-400 stroke-[2.2]',
    badgeBg: 'bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700/80',
    textColor: 'text-amber-700 dark:text-amber-300 font-bold',
    activeBg: 'bg-amber-50/90 dark:bg-amber-950/50 ring-1 ring-amber-400 dark:ring-amber-600',
    hoverBg: 'hover:bg-amber-50/60 dark:hover:bg-amber-950/30',
    checkColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    key: 'COMPLETE',
    label: 'Complete',
    icon: Check,
    iconClass: 'text-emerald-600 dark:text-emerald-400 stroke-[2.5]',
    badgeBg: 'bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-700/80',
    textColor: 'text-emerald-700 dark:text-emerald-300 font-bold',
    activeBg: 'bg-emerald-50/90 dark:bg-emerald-950/50 ring-1 ring-emerald-400 dark:ring-emerald-600',
    hoverBg: 'hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30',
    checkColor: 'text-emerald-600 dark:text-emerald-400',
  },
];

export default function TaskQuickStatusMenu({ task, onStatusChange, className = '' }: TaskQuickStatusMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    right: number;
    placement: 'top' | 'bottom';
  }>({ right: 8, placement: 'bottom' });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    // Dropdown is ~210px tall. If less than 220px below and more room above, flip upwards
    const placement: 'top' | 'bottom' = spaceBelow < 220 && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const menuWidth = 216; // 13.5rem
    const rightOffset = Math.max(8, Math.min(Math.max(8, window.innerWidth - menuWidth - 8), window.innerWidth - rect.right));

    setCoords({
      placement,
      top: placement === 'bottom' ? rect.bottom + 4 : undefined,
      bottom: placement === 'top' ? window.innerHeight - rect.top + 4 : undefined,
      right: rightOffset,
    });
  }, []);

  // Update coords when opening or on scroll/resize
  useEffect(() => {
    if (!isOpen) return;
    updateCoords();

    const handleScrollOrResize = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      // If trigger scrolled out of viewport, close menu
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
    const el = menuRef.current;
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
    const el = menuRef.current;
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

  // Close menu on click outside or Escape
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleUpdateStatus = async (newStatus: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const hasMultipleCollaborators = (task.collaborators?.length || 0) > 1;
    if (isUpdating || (!hasMultipleCollaborators && newStatus === task.status)) {
      setIsOpen(false);
      return;
    }

    setIsUpdating(true);
    try {
      await api.patch(`/api/tasks/${task.id}`, { status: newStatus });
      onStatusChange?.(newStatus);
    } catch (err) {
      console.error('Failed to quick-update status:', err);
    } finally {
      setIsUpdating(false);
      setIsOpen(false);
    }
  };

  // Determine next status in linear cycle with bold distinct colors
  let cycleStatus = 'IN_PROGRESS';
  let cycleLabel = 'Start task';
  let CycleIcon = Play;
  let cycleBtnStyle = 'border-blue-300 dark:border-blue-700/80 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-500 hover:border-blue-600';
  let cycleIconStyle = 'fill-current';

  if (task.status === 'NOT_STARTED') {
    cycleStatus = 'IN_PROGRESS';
    cycleLabel = 'Start task';
    CycleIcon = Play;
    cycleBtnStyle = 'border-blue-300 dark:border-blue-700/80 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-500 hover:border-blue-600';
    cycleIconStyle = 'fill-current';
  } else if (task.status === 'IN_PROGRESS') {
    cycleStatus = 'COMPLETE';
    cycleLabel = 'Complete task';
    CycleIcon = Check;
    cycleBtnStyle = 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-500 hover:border-emerald-600';
    cycleIconStyle = 'stroke-[2.5]';
  } else if (task.status === 'SUPPORT_REQUIRED') {
    cycleStatus = 'COMPLETE';
    cycleLabel = 'Complete task';
    CycleIcon = Check;
    cycleBtnStyle = 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-500 hover:border-emerald-600';
    cycleIconStyle = 'stroke-[2.5]';
  } else if (task.status === 'COMPLETE') {
    cycleStatus = 'NOT_STARTED';
    cycleLabel = 'Start task';
    CycleIcon = RotateCcw;
    cycleBtnStyle = 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-600 hover:text-white dark:hover:bg-slate-600 hover:border-slate-600';
    cycleIconStyle = 'stroke-[2.2]';
  }

  const dropdownMenu = isOpen && mounted && (
    <div
      ref={menuRef}
      popover="auto"
      role="menu"
      style={{
        position: 'fixed',
        inset: 'auto',
        top: coords.top !== undefined ? `${coords.top}px` : undefined,
        bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
        right: `${coords.right}px`,
        left: 'auto',
        width: '13.5rem',
        margin: 0,
        zIndex: 99999,
      }}
      className="m-0 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-1.5 z-[99999] space-y-1 animate-in fade-in zoom-in-95"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider select-none border-b border-slate-100 dark:border-slate-800 pb-1.5 mb-1">
        Change Status
      </div>
      {ALL_STATUSES.map((st) => {
        const StatusIcon = st.icon;
        const isCurrent = task.status === st.key;
        return (
          <button
            key={st.key}
            role="menuitem"
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              handleUpdateStatus(st.key, e);
            }}
            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-xl text-xs text-left transition-all cursor-pointer ${
              isCurrent ? st.activeBg : st.hoverBg
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${st.badgeBg}`}>
                <StatusIcon className={`h-3.5 w-3.5 ${st.iconClass}`} />
              </div>
              <span className={`truncate ${st.textColor}`}>{st.label}</span>
            </div>
            {isCurrent && (
              <span className={`ml-2 flex items-center ${st.checkColor}`}>
                <Check className="h-4 w-4 stroke-[2.5]" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={`inline-flex items-center gap-1.5 relative ${className}`}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
    >
      {/* 1-Click Fast Advance Button with bold, distinct color pill */}
      <button
        type="button"
        disabled={isUpdating}
        aria-label={cycleLabel}
        title={`${cycleLabel} (${cycleStatus.replace('_', ' ')})`}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          handleUpdateStatus(cycleStatus, e);
        }}
        className={`h-6 w-6 rounded-md flex items-center justify-center border shadow-2xs transition-all focus:outline-none cursor-pointer ${cycleBtnStyle}`}
      >
        <CycleIcon className={`h-3 w-3 ${cycleIconStyle}`} />
      </button>

      {/* 3-Dots Dropdown Trigger */}
      <button
        ref={triggerRef}
        type="button"
        disabled={isUpdating}
        aria-label="More status options"
        title="More status options"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (!isOpen) {
            updateCoords();
          }
          setIsOpen(!isOpen);
        }}
        className={`h-6 w-6 rounded-md flex items-center justify-center border transition-all focus:outline-none cursor-pointer ${
          isOpen
            ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 shadow-2xs'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <MoreHorizontal className="h-3 w-3" />
      </button>

      {/* Render Dropdown Menu into document.body via Portal to prevent table clipping and scrollboxes */}
      {dropdownMenu && createPortal(dropdownMenu, document.body)}
    </div>
  );
}
