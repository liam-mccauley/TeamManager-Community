'use client';

import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

interface ToastProps {
  id?: string;
  message: string;
  variant?: ToastVariant;
  onClose: () => void;
  duration?: number;
}

export default function Toast({ message, variant = 'info', onClose, duration = 4000 }: ToastProps) {
  useEffect(() => {
    if (duration > 0) {
      const timer = setTimeout(onClose, duration);
      return () => clearTimeout(timer);
    }
  }, [duration, onClose]);

  const icons = {
    success: <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    error: <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />,
    info: <Info className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />,
  };

  const borders = {
    success: 'border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200',
    error: 'border-red-200 dark:border-red-500/30 text-red-900 dark:text-red-200',
    info: 'border-indigo-200 dark:border-indigo-500/30 text-indigo-900 dark:text-indigo-200',
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 right-6 z-[100] max-w-md flex items-center gap-3 rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-2xl shadow-slate-900/10 dark:shadow-black/60 backdrop-blur-md transition-all animate-in fade-in slide-in-from-bottom-5 ${borders[variant]}`}
    >
      {icons[variant]}
      <p className="text-sm font-medium">{message}</p>
      <button
        onClick={onClose}
        className="ml-auto rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
