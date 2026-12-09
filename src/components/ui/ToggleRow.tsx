'use client';

import React from 'react';

export interface ToggleRowProps {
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

export default function ToggleRow({
  id,
  label,
  description,
  icon,
  checked,
  onChange,
  disabled = false,
  children,
  className = '',
}: ToggleRowProps) {
  const accessibleName = typeof label === 'string' ? label : undefined;

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-start justify-between gap-3 select-none">
        {/* Informational label and description - clicks here do NOT trigger toggle */}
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

        {/* Modern Switch Slider driven by accessible native checkbox - ONLY this registers clicks */}
        <label
          htmlFor={id}
          className={`relative inline-flex items-center shrink-0 ${
            disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
          }`}
        >
          <input
            type="checkbox"
            id={id}
            aria-labelledby={`${id}-label`}
            aria-label={accessibleName}
            aria-describedby={description ? `${id}-desc` : undefined}
            checked={checked}
            disabled={disabled}
            onChange={(e) => {
              if (!disabled) {
                onChange(e.target.checked);
              }
            }}
            className="sr-only peer"
          />
          <div className="w-9 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-500/30 rounded-full peer peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all after:shadow-sm peer-checked:bg-indigo-600 dark:peer-checked:bg-indigo-500 peer-disabled:opacity-50" />
        </label>
      </div>

      {checked && children && (
        <div className="pl-6 pt-1 animate-in fade-in slide-in-from-top-1 duration-150">
          {children}
        </div>
      )}
    </div>
  );
}
