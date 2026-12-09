'use client';

import React, { useState, useRef, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';

export interface SelectOption {
  label: string;
  value: string;
  icon?: React.ReactNode;
  description?: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  error?: string;
  placeholder?: string;
  triggerClassName?: string;
}

export default function Select({
  label,
  options,
  error,
  placeholder,
  className = '',
  triggerClassName = '',
  id,
  disabled,
  value,
  defaultValue,
  onChange,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : generatedId);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight?: number;
    placement: 'top' | 'bottom';
  }>({ left: 0, width: 0, placement: 'bottom' });

  const [internalValue, setInternalValue] = useState<string>(() => {
    if (value !== undefined) return String(value);
    if (defaultValue !== undefined) return String(defaultValue);
    return placeholder ? '' : options[0]?.value || '';
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;

    // If space below is less than 240px and more room above, flip upward
    const placement: 'top' | 'bottom' = spaceBelow < 240 && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8));
    const maxHeight = placement === 'bottom' ? Math.max(140, spaceBelow - 16) : Math.max(140, spaceAbove - 16);

    setCoords({
      placement,
      top: placement === 'bottom' ? rect.bottom + 6 : undefined,
      bottom: placement === 'top' ? window.innerHeight - rect.top + 6 : undefined,
      left,
      width: rect.width,
      maxHeight,
    });
  }, []);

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
    } catch (_err) {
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

  // Keep internal state synced when controlled value prop updates
  useEffect(() => {
    if (value !== undefined) {
      setInternalValue(String(value));
    }
  }, [value]);

  const currentVal = value !== undefined ? String(value) : internalValue;
  const selectedOption = options.find((opt) => String(opt.value) === String(currentVal));

  // Update coords on open, window scroll, or resize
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

  // Dismiss on outside click (inspecting both containerRef and portaled popover/drawer)
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const inContainer = containerRef.current && containerRef.current.contains(target);
      const inPopover = popoverRef.current && popoverRef.current.contains(target);
      const inDrawer = mobileDrawerRef.current && mobileDrawerRef.current.contains(target);

      if (!inContainer && !inPopover && !inDrawer) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle Escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isOpen && event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Set active index when popover opens
  useEffect(() => {
    if (isOpen) {
      const idx = options.findIndex((opt) => String(opt.value) === String(currentVal));
      setActiveIndex(idx >= 0 ? idx : 0);
    }
  }, [isOpen, currentVal, options]);

  const handleSelect = (newVal: string) => {
    setInternalValue(newVal);
    setIsOpen(false);

    // Update DOM select element value and dispatch event
    if (selectRef.current) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value'
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(selectRef.current, newVal);
      } else {
        selectRef.current.value = newVal;
      }
      selectRef.current.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Call onChange handler
    if (onChange) {
      const syntheticEvent = {
        target: { value: newVal, name: props.name || '', id: selectId },
        currentTarget: { value: newVal, name: props.name || '', id: selectId },
        persist: () => {},
        preventDefault: () => {},
        stopPropagation: () => {},
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }

    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        updateCoords();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const targetOpt = options[activeIndex];
      if (targetOpt) {
        handleSelect(targetOpt.value);
      }
    }
  };

  const handleNativeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setInternalValue(e.target.value);
    onChange?.(e);
  };

  return (
    <div ref={containerRef} className={`w-full space-y-1.5 relative ${className}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          {label}
        </label>
      )}

      {/* Accessible underlying native select for forms and testing library */}
      <select
        ref={selectRef}
        id={selectId}
        value={currentVal}
        disabled={disabled}
        onChange={handleNativeChange}
        tabIndex={-1}
        className="sr-only"
        {...props}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt, idx) => (
          <option key={`${opt.value || ''}-${opt.label}-${idx}`} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Custom Trigger Button */}
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            if (!isOpen) {
              updateCoords();
            }
            setIsOpen(!isOpen);
          }}
          onKeyDown={handleTriggerKeyDown}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className={`w-full flex items-center justify-between gap-2 rounded-xl border pl-3.5 pr-3 py-2.5 text-left text-sm font-medium transition-all duration-150 cursor-pointer focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${
            error
              ? 'border-red-500/50 bg-red-50/30 dark:bg-red-950/20 focus:border-red-500 focus:ring-red-500/20'
              : isOpen
              ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:ring-indigo-500/30 bg-white dark:bg-slate-900'
              : 'border-slate-200/80 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700 bg-slate-50/70 hover:bg-slate-100/80 dark:bg-slate-900/60 dark:hover:bg-slate-800/60 focus:border-indigo-500 focus:ring-indigo-500/20 shadow-2xs'
          } ${triggerClassName}`}
        >
          <span className="flex items-center gap-2 truncate">
            {selectedOption?.icon && (
              <span className="shrink-0 text-slate-500 dark:text-slate-400">
                {selectedOption.icon}
              </span>
            )}
            <span
              className={`truncate ${
                selectedOption
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-slate-400 dark:text-slate-500 font-normal'
              }`}
            >
              {selectedOption ? selectedOption.label : placeholder || 'Select an option...'}
            </span>
          </span>

          <ChevronDown
            className={`h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-indigo-500' : ''
            }`}
          />
        </button>

        {isOpen && mounted && typeof document !== 'undefined' && createPortal(
          <>
            {/* 1. Mobile Bottom Action Sheet View (< md breakpoint) */}
            <div
              ref={mobileDrawerRef}
              className="md:hidden fixed inset-0 z-[9999] flex flex-col justify-end"
            >
              {/* Dimmed backdrop */}
              <div
                className="fixed inset-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-xs animate-in fade-in duration-150"
                onClick={() => setIsOpen(false)}
              />

              {/* Bottom Sheet Drawer */}
              <div className="relative z-10 w-full max-h-[75vh] flex flex-col rounded-t-3xl border-t border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 p-4 pb-8 shadow-2xl animate-in slide-in-from-bottom duration-200">
                <div className="mx-auto h-1.5 w-12 rounded-full bg-slate-300 dark:bg-slate-700 mb-3 shrink-0" />

                <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {label || placeholder || 'Select an option'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close menu"
                    className="rounded-full p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="overflow-y-auto space-y-1 divide-y divide-slate-100/60 dark:divide-slate-800/60">
                  {options.map((opt) => {
                    const isSelected = String(currentVal) === String(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelect(opt.value)}
                        className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-3 rounded-xl text-left text-sm transition-colors active:scale-[0.98] cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold'
                            : 'text-slate-800 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                          <div className="truncate">
                            <span className="truncate">{opt.label}</span>
                            {opt.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                                {opt.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {isSelected && (
                          <Check className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 2. Desktop Floating Popover (>= md breakpoint) */}
            <div
              ref={popoverRef}
              popover="auto"
              style={{
                position: 'fixed',
                top: coords.top !== undefined ? `${coords.top}px` : undefined,
                bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
                left: `${coords.left}px`,
                width: `${coords.width}px`,
                maxHeight: coords.maxHeight !== undefined ? `${coords.maxHeight}px` : undefined,
                margin: 0,
                zIndex: 99999,
              }}
              className="m-0 hidden md:block rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  maxHeight: coords.maxHeight !== undefined ? `${coords.maxHeight - 12}px` : undefined,
                }}
                className="max-h-60 overflow-y-auto space-y-0.5 p-0.5"
              >
                {options.map((opt, idx) => {
                  const isSelected = String(currentVal) === String(opt.value);
                  const isActive = idx === activeIndex;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelect(opt.value)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-xl text-left transition-colors duration-100 cursor-pointer ${
                        isActive
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      } ${
                        isSelected
                          ? 'font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50/60 dark:bg-indigo-500/10'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                        <span className="truncate">{opt.label}</span>
                      </div>

                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </>,
          document.body
        )}
      </div>

      {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}
    </div>
  );
}
