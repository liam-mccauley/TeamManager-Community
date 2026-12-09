import React from 'react';
import { AlertTriangle, AlertCircle, CheckCircle2, Info } from 'lucide-react';

export interface AlertProps {
  variant?: 'warning' | 'error' | 'success' | 'info';
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export default function Alert({
  variant = 'info',
  title,
  children,
  className = '',
}: AlertProps) {
  const styles = {
    warning: {
      container: 'border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300',
      icon: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />,
    },
    error: {
      container: 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300',
      icon: <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />,
    },
    success: {
      container: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300',
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
    },
    info: {
      container: 'border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300',
      icon: <Info className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />,
    },
  }[variant];

  return (
    <div className={`p-3 rounded-xl border text-xs space-y-1 animate-in fade-in ${styles.container} ${className}`}>
      {title && (
        <div className="flex items-center gap-1.5 font-bold">
          {styles.icon}
          <span>{title}</span>
        </div>
      )}
      <div className={title ? 'pl-5.5' : 'flex items-center gap-2'}>
        {!title && styles.icon}
        <div>{children}</div>
      </div>
    </div>
  );
}
