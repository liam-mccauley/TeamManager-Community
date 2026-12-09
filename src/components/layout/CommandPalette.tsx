'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  CheckSquare,
  Calendar,
  Users,
  BarChart3,
  MessageSquare,
  Shield,
  Globe,
  User,
  HelpCircle,
  Clock,
  PlusCircle,
  SunMoon,
  ArrowRight,
  Command,
  Sliders,
  Contrast,
  Type,
  ZapOff,
} from 'lucide-react';
import { useTheme } from '@/components/theme/ThemeProvider';
import { useAccessibility } from '@/components/theme/AccessibilityProvider';

export interface CommandItem {
  id: string;
  title: string;
  category: 'Navigation' | 'Actions';
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string[];
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
  onAction?: (actionId: string) => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  userRole = 'STAFF',
  onAction,
}: CommandPaletteProps) {
  const router = useRouter();
  const { toggleTheme } = useTheme();
  const { toggleDensity, toggleHighContrast, toggleDyslexicFont, toggleReducedMotion } = useAccessibility();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const showAdmin = userRole === 'SUPER_ADMIN' || userRole === 'COMPANY_ADMIN' || userRole === 'ADMIN';
  const showSuperAdmin = userRole === 'SUPER_ADMIN';

  const defaultItems: CommandItem[] = [
    // Navigation
    {
      id: 'nav-dashboard',
      title: 'Dashboard',
      category: 'Navigation',
      icon: LayoutDashboard,
      keywords: ['home', 'metrics', 'overview'],
      action: () => router.push('/dashboard'),
    },
    {
      id: 'nav-today',
      title: "Today's Plan vs Actual",
      category: 'Navigation',
      icon: Clock,
      keywords: ['today', 'plan', 'actual', 'schedule'],
      action: () => router.push('/tasks/today'),
    },
    {
      id: 'nav-tasks',
      title: 'Tasks',
      category: 'Navigation',
      icon: CheckSquare,
      keywords: ['todo', 'board', 'kanban', 'work'],
      action: () => router.push('/tasks'),
    },
    {
      id: 'nav-calendar',
      title: 'Calendar',
      category: 'Navigation',
      icon: Calendar,
      keywords: ['schedule', 'month', 'week', 'deadlines'],
      action: () => router.push('/calendar'),
    },
    {
      id: 'nav-team',
      title: 'Team',
      category: 'Navigation',
      icon: Users,
      keywords: ['members', 'employees', 'directory', 'people'],
      action: () => router.push('/team'),
    },
    {
      id: 'nav-reports',
      title: 'Reports',
      category: 'Navigation',
      icon: BarChart3,
      keywords: ['analytics', 'metrics', 'stats', 'performance'],
      action: () => router.push('/reports'),
    },
    {
      id: 'nav-channels',
      title: 'Channels',
      category: 'Navigation',
      icon: MessageSquare,
      keywords: ['chat', 'messages', 'communication'],
      action: () => router.push('/channels'),
    },
    ...(showAdmin
      ? [
          {
            id: 'nav-admin',
            title: 'Admin Tools',
            category: 'Navigation' as const,
            icon: Shield,
            keywords: ['settings', 'roles', 'company'],
            action: () => router.push('/admin'),
          },
        ]
      : []),
    ...(showSuperAdmin
      ? [
          {
            id: 'nav-super-admin',
            title: 'Super Admin',
            category: 'Navigation' as const,
            icon: Globe,
            keywords: ['all companies', 'tenants', 'global'],
            action: () => router.push('/super-admin'),
          },
        ]
      : []),
    {
      id: 'nav-profile',
      title: 'Profile & Settings',
      category: 'Navigation',
      icon: User,
      keywords: ['account', 'user', 'password', 'preferences'],
      action: () => router.push('/profile'),
    },
    {
      id: 'nav-help',
      title: 'Help & Support',
      category: 'Navigation',
      icon: HelpCircle,
      keywords: ['docs', 'faq', 'support'],
      action: () => router.push('/help'),
    },
    // Quick Actions
    {
      id: 'action-new-task',
      title: 'Create New Task',
      category: 'Actions',
      icon: PlusCircle,
      shortcut: 'C',
      keywords: ['create', 'add', 'task', 'todo'],
      action: () => {
        router.push('/tasks');
        onAction?.('create-task');
      },
    },
    {
      id: 'action-toggle-theme',
      title: 'Toggle Dark / Light Theme',
      category: 'Actions',
      icon: SunMoon,
      shortcut: 'T',
      keywords: ['theme', 'dark', 'light', 'mode'],
      action: () => {
        toggleTheme();
      },
    },
    {
      id: 'action-toggle-density',
      title: 'Toggle Compact / Comfortable Density',
      category: 'Actions',
      icon: Sliders,
      keywords: ['density', 'compact', 'comfortable', 'spacing', 'padding', 'tight'],
      action: () => {
        toggleDensity();
      },
    },
    {
      id: 'action-toggle-contrast',
      title: 'Toggle High Contrast Mode (WCAG AAA)',
      category: 'Actions',
      icon: Contrast,
      keywords: ['contrast', 'high contrast', 'accessibility', 'wcag', 'aaa', 'visibility'],
      action: () => {
        toggleHighContrast();
      },
    },
    {
      id: 'action-toggle-font',
      title: 'Toggle Dyslexia-Friendly Font',
      category: 'Actions',
      icon: Type,
      keywords: ['dyslexia', 'font', 'dyslexic', 'typeface', 'atkinson', 'reading'],
      action: () => {
        toggleDyslexicFont();
      },
    },
    {
      id: 'action-toggle-motion',
      title: 'Toggle Reduced Motion Mode',
      category: 'Actions',
      icon: ZapOff,
      keywords: ['motion', 'reduced motion', 'animations', 'transitions', 'disable animation'],
      action: () => {
        toggleReducedMotion();
      },
    },
  ];

  // Filter items by search query
  const filteredItems = defaultItems.filter((item) => {
    if (!query.trim()) return true;
    const lowerQuery = query.toLowerCase().trim();
    const titleMatch = item.title.toLowerCase().includes(lowerQuery);
    const keywordMatch = item.keywords?.some((k) => k.toLowerCase().includes(lowerQuery));
    return titleMatch || keywordMatch;
  });

  // Focus input and reset query when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Clamp selected index when filtered list changes
  useEffect(() => {
    if (selectedIndex >= filteredItems.length) {
      setSelectedIndex(Math.max(0, filteredItems.length - 1));
    }
  }, [filteredItems.length, selectedIndex]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < filteredItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredItems.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = filteredItems[selectedIndex];
      if (current) {
        current.action();
        onClose();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeElement = listRef.current.children[selectedIndex] as HTMLElement | undefined;
      if (activeElement && typeof activeElement.scrollIntoView === 'function') {
        activeElement.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Command Palette"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4"
    >
      {/* Backdrop */}
      <div
        data-testid="command-palette-backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-md transition-opacity duration-200 animate-in fade-in"
      />

      {/* Palette Container */}
      <div
        className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150"
        onKeyDown={handleKeyDown}
      >
        {/* Top Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command or search..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono bg-slate-200/70 dark:bg-slate-800 border border-slate-300/50 dark:border-slate-700 text-slate-500 shadow-2xs">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div
          ref={listRef}
          role="listbox"
          className="max-h-80 overflow-y-auto p-2 space-y-1 focus:outline-none"
        >
          {filteredItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              No results found for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const isSelected = index === selectedIndex;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-all duration-150 ${
                    isSelected
                      ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-600/15 dark:text-indigo-200 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg ${
                        isSelected
                          ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="truncate">{item.title}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
                      {item.category}
                    </span>
                    {item.shortcut && (
                      <kbd className="rounded px-1.5 py-0.5 text-[10px] font-mono bg-slate-200/50 dark:bg-slate-800 border border-slate-300/40 dark:border-slate-700 text-slate-500">
                        {item.shortcut}
                      </kbd>
                    )}
                    {isSelected && (
                      <ArrowRight className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer shortcuts hint */}
        <div className="flex items-center justify-between px-4 py-2 text-[11px] text-slate-400 bg-slate-50/80 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="rounded px-1 py-0.5 bg-slate-200/60 dark:bg-slate-800 font-mono text-[9px]">↑↓</kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded px-1 py-0.5 bg-slate-200/60 dark:bg-slate-800 font-mono text-[9px]">↵</kbd>
              Select
            </span>
          </div>
          <span className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
            <Command className="h-3 w-3 inline" />K Spotlight
          </span>
        </div>
      </div>
    </div>
  );
}
