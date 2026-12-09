'use client';

import React from 'react';
import { Lock, Check } from 'lucide-react';

export interface PermissionSourceBadgeProps {
  user: {
    role?: string;
  };
  permissionLabel?: string;
}

export default function PermissionSourceBadge({
  user,
  permissionLabel,
}: PermissionSourceBadgeProps) {
  const role = user.role || 'USER';
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isCompanyAdmin = role === 'COMPANY_ADMIN' || role === 'ADMIN';
  const isManager = role === 'MANAGER';

  if (isSuperAdmin) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
        title="Access granted automatically via Super Admin role"
      >
        <Lock className="w-2.5 h-2.5 text-slate-400" />
        Inherited (Super Admin)
      </span>
    );
  }

  if (isCompanyAdmin) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
        title="Access granted automatically via Company Admin role"
      >
        <Lock className="w-2.5 h-2.5 text-slate-400" />
        Inherited (Admin)
      </span>
    );
  }

  if (isManager) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
        title="Access granted automatically via Manager role"
      >
        <Lock className="w-2.5 h-2.5 text-slate-400" />
        Inherited (Manager)
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
      title={permissionLabel ? `Explicitly assigned to ${permissionLabel}` : 'Directly assigned to whitelist'}
    >
      <Check className="w-2.5 h-2.5 text-emerald-500" />
      Direct Whitelist
    </span>
  );
}
