'use client';

import React from 'react';

export interface SwitchToggleProps {
  id: string;
  label: React.ReactNode;
  description?: string;
  icon?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children?: React.ReactNode;
  className?: string;
}

export default function SwitchToggle({
  id,
  label,
  description,
  icon,
  checked,
  onChange,
  disabled = false,
  children,
  className = '',
}: SwitchToggleProps) {
  const handleToggle = () => {
    if (!disabled) {
      onChange(!checked);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      onChange(!checked);
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-start justify-between gap-3 select-none">
        <div
          className={`flex items-start gap-2.5 flex-1 ${
            disabled ? 'opacity-50' : ''
          }`}
        >
          {icon && <span className="mt-0.5 text-slate-500 shrink-0">{icon}</span>}
          <div className="text-xs">
            <span id={`${id}-label`} className="font-semibold text-slate-800 dark:text-slate-200 block">
              {label}
            </span>
            {description && (
              <p id={`${id}-desc`} className="text-slate-500 dark:text-slate-400 mt-0.5 text-[11px] leading-normal">
                {description}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          id={id}
          aria-checked={checked}
          disabled={disabled}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-slate-950 disabled:opacity-50 disabled:cursor-not-allowed ${
            checked
              ? 'bg-indigo-600 dark:bg-indigo-500 shadow-xs'
              : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
              checked ? 'translate-x-4.5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {checked && children && (
        <div className="pl-6 pt-1 animate-in fade-in slide-in-from-top-1 duration-150">
          {children}
        </div>
      )}
    </div>
  );
}
