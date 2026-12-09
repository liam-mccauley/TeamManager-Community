'use client';

import React, { useState, useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  WhatsNewConfig,
  WhatsNewItemType,
  DEFAULT_WHATS_NEW_CONFIG,
} from '@/lib/whats-new';

interface WhatsNewSectionProps {
  storageKey?: string;
  config?: WhatsNewConfig;
  className?: string;
}

export default function WhatsNewSection({
  storageKey = 'tm_whats_new_dismissed_version',
  config = DEFAULT_WHATS_NEW_CONFIG,
  className = '',
}: WhatsNewSectionProps) {
  const activeConfig = config || DEFAULT_WHATS_NEW_CONFIG;

  const [isOpen, setIsOpen] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    try {
      const dismissedVersion = localStorage.getItem(storageKey);
      if (dismissedVersion === activeConfig.version) {
        setIsOpen(false);
      } else {
        setIsOpen(true);
      }
    } catch {
      // LocalStorage unavailable (e.g. private mode or SSR)
    }
  }, [storageKey, activeConfig.version]);

  const handleDismiss = () => {
    setIsOpen(false);
    try {
      localStorage.setItem(storageKey, activeConfig.version);
    } catch {
      // Ignore storage errors
    }
  };

  const handleReopen = () => {
    setIsOpen(true);
  };

  const getItemTypeBadge = (type: WhatsNewItemType) => {
    switch (type) {
      case 'feature':
        return (
          <span
            data-testid="whats-new-badge"
            className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
          >
            New
          </span>
        );
      case 'improvement':
        return (
          <span
            data-testid="whats-new-badge"
            className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
          >
            Improvement
          </span>
        );
      case 'fix':
        return (
          <span
            data-testid="whats-new-badge"
            className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
          >
            Fix
          </span>
        );
    }
  };

  // If globally disabled by Super Admin, don't render anything
  if (activeConfig.isEnabled === false) {
    return null;
  }

  // When not mounted yet on SSR, render empty placeholder to avoid flash of content
  if (!isMounted) {
    return null;
  }

  if (!isOpen) {
    return (
      <div className={`flex items-center ${className}`}>
        <button
          type="button"
          onClick={handleReopen}
          data-testid="whats-new-reopen-btn"
          className="group inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-white/60 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 shadow-xs hover:border-indigo-300 dark:hover:border-indigo-700 transition-all cursor-pointer"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span>What&apos;s new</span>
          <span className="rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-1.5 py-0.2 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
            {activeConfig.version}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="whats-new-section"
      className={`relative rounded-2xl border border-indigo-200/90 dark:border-indigo-800/80 bg-linear-to-br from-indigo-50/70 via-white/80 to-purple-50/40 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-indigo-950/30 backdrop-blur-xs p-5 sm:p-6 shadow-sm transition-all duration-200 ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-indigo-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-700/50">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                What&apos;s new in TeamManager
              </h2>
              <span className="inline-flex items-center rounded-full bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {activeConfig.version}
              </span>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                • {activeConfig.date}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Recent improvements, capabilities, and bug fixes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          data-testid="whats-new-close-btn"
          aria-label="Close What's new"
          className="rounded-xl p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Mini Changelog Grid */}
      <div className="grid gap-3 pt-4 sm:grid-cols-2">
        {activeConfig.items.map((item) => (
          <div
            key={item.id}
            data-testid="whats-new-changelog-item"
            className="flex flex-col gap-1.5 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-800/70 bg-white/70 dark:bg-slate-900/50 hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors"
          >
            <div className="flex items-center gap-2">
              {getItemTypeBadge(item.type)}
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                {item.title}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {item.description}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
