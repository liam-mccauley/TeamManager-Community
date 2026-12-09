'use client';

import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export default function Input({
  label,
  error,
  helperText,
  className = '',
  id,
  type,
  onClick,
  ...props
}: InputProps) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (type === 'date' || type === 'time' || type === 'datetime-local') {
      try {
        e.currentTarget.showPicker?.();
      } catch (err) {
        // showPicker fallback
      }
    }
    onClick?.(e);
  };

  const handleIconClick = () => {
    try {
      inputRef.current?.showPicker?.();
      inputRef.current?.focus();
    } catch (err) {
      inputRef.current?.focus();
    }
  };

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type={type}
          onClick={handleClick}
          className={`w-full rounded-xl border bg-white dark:bg-slate-950 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-xs transition-all focus:outline-none focus:ring-2 ${
            type === 'date' ? 'cursor-pointer pr-10' : ''
          } ${
            error
              ? 'border-red-500/50 focus:border-red-500 focus:ring-red-500/20'
              : 'border-slate-300 dark:border-slate-800 focus:border-indigo-500 focus:ring-indigo-500/20'
          } ${className}`}
          {...props}
        />
        {type === 'date' && (
          <button
            type="button"
            onClick={handleIconClick}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors p-1"
            tabIndex={-1}
            title="Open Calendar"
          >
            <Calendar className="h-4 w-4" />
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-500 dark:text-red-400">{error}</p>}
      {helperText && !error && <p className="text-xs text-slate-500 dark:text-slate-400">{helperText}</p>}
    </div>
  );
}
