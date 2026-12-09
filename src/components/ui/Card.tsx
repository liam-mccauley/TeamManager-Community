import React from 'react';

interface CardProps {
  title?: React.ReactNode;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export default function Card({ title, subtitle, action, children, className = '', id }: CardProps) {
  return (
    <div id={id} data-card="true" className={`card-container rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 p-6 backdrop-blur-xs shadow-xs dark:shadow-lg transition-colors ${className}`}>
      {(title || action) && (
        <div className="card-header flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-4 mb-4">
          <div>
            {typeof title === 'string' ? (
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            ) : (
              title
            )}
            {subtitle && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
}
