'use client';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { Search, Check, X, ChevronDown, Award } from 'lucide-react';
import SkillIcon from '@/components/ui/SkillIcon';

export interface SkillOption {
  id: string;
  name: string;
  description?: string | null;
  icon?: string | null;
}

interface SkillsMultiSelectProps {
  label?: string;
  skills: SkillOption[];
  selectedSkillIds: string[];
  onChange: (selectedIds: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
}

export default function SkillsMultiSelect({
  label,
  skills,
  selectedSkillIds,
  onChange,
  placeholder = 'Select required qualifications...',
  disabled = false,
}: SkillsMultiSelectProps) {
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight?: number;
    placement: 'top' | 'bottom';
  }>({ left: 0, width: 0, placement: 'bottom' });

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    const placement: 'top' | 'bottom' = spaceBelow < 260 && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8));
    const maxHeight = placement === 'bottom' ? Math.max(160, spaceBelow - 16) : Math.max(160, spaceAbove - 16);

    setCoords({
      placement,
      top: placement === 'bottom' ? rect.bottom + 6 : undefined,
      bottom: placement === 'top' ? window.innerHeight - rect.top + 6 : undefined,
      left,
      width: rect.width,
      maxHeight,
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      const handleReposition = () => updateCoords();
      window.addEventListener('resize', handleReposition);
      window.addEventListener('scroll', handleReposition, true);
      setTimeout(() => inputRef.current?.focus(), 50);
      return () => {
        window.removeEventListener('resize', handleReposition);
        window.removeEventListener('scroll', handleReposition, true);
      };
    }
  }, [isOpen, updateCoords]);

  // Click outside listener
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const filteredSkills = skills.filter((s) => {
    const q = searchQuery.toLowerCase();
    return s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
  });

  const selectedSkills = skills.filter((s) => selectedSkillIds.includes(s.id));

  const toggleSkill = (id: string) => {
    if (selectedSkillIds.includes(id)) {
      onChange(selectedSkillIds.filter((item) => item !== id));
    } else {
      onChange([...selectedSkillIds, id]);
    }
  };

  const removeSkill = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    onChange(selectedSkillIds.filter((item) => item !== id));
  };

  const clearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange([]);
  };

  return (
    <div className="relative w-full">
      {label && (
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {label}
          </label>
          {selectedSkillIds.length > 0 && (
            <span className="text-xxs font-medium text-slate-400">
              {selectedSkillIds.length} selected
            </span>
          )}
        </div>
      )}

      {/* Trigger Box with Selected Pills */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full min-h-[42px] px-2.5 py-1.5 rounded-xl border transition-all text-left flex items-center justify-between gap-2 cursor-pointer ${
          isOpen
            ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-white dark:bg-slate-900'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
          {selectedSkills.length === 0 ? (
            <span className="text-xs text-slate-400 dark:text-slate-500 px-1">
              {placeholder}
            </span>
          ) : (
            selectedSkills.map((skill) => (
              <span
                key={skill.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80 shrink-0"
              >
                <SkillIcon icon={skill.icon} name={skill.name} size="xs" />
                <span className="truncate max-w-[120px]">{skill.name}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => removeSkill(e, skill.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      removeSkill(e as any, skill.id);
                    }
                  }}
                  className="p-0.5 hover:bg-indigo-200/70 dark:hover:bg-indigo-800 rounded text-indigo-500 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-200 transition-colors cursor-pointer"
                  title={`Remove ${skill.name}`}
                >
                  <X className="h-2.5 w-2.5" />
                </span>
              </span>
            ))
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-slate-400">
          {selectedSkillIds.length > 0 && (
            <span
              role="button"
              tabIndex={0}
              onClick={clearAll}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  clearAll(e as any);
                }
              }}
              className="p-1 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer text-xxs font-medium"
              title="Clear all"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-indigo-500' : ''
            }`}
          />
        </div>
      </button>

      {/* Portal Dropdown Menu */}
      {mounted &&
        isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              maxHeight: coords.maxHeight ? `${coords.maxHeight}px` : '320px',
              zIndex: 99999,
            }}
            className="flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          >
            {/* Search header */}
            <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Filter qualifications..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Options list */}
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {filteredSkills.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                  {searchQuery ? 'No matching qualifications.' : 'No qualifications available.'}
                </div>
              ) : (
                filteredSkills.map((skill) => {
                  const isSelected = selectedSkillIds.includes(skill.id);
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      onClick={() => toggleSkill(skill.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 font-semibold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SkillIcon icon={skill.icon} name={skill.name} size="sm" />
                        <div className="truncate">
                          <div className="truncate">{skill.name}</div>
                          {skill.description && (
                            <div className="text-xxs text-slate-400 truncate font-normal">
                              {skill.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer with summary */}
            <div className="p-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-xxs text-slate-400">
              <span>{selectedSkillIds.length} qualification(s) required</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
