import React from 'react';
import Avatar from '../ui/Avatar';
import { X } from 'lucide-react';

export interface MemberChipProps {
  name: string;
  teamName?: string;
  profileImage?: string | null;
  isLead?: boolean;
  onRemove?: () => void;
  className?: string;
  warning?: string;
}

export default function MemberChip({
  name,
  teamName,
  profileImage,
  isLead = false,
  onRemove,
  className = '',
  warning,
}: MemberChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 shadow-2xs ${className}`}
    >
      <Avatar name={name} src={profileImage} size="xs" />
      <span>{name}</span>
      {teamName && (
        <span className="text-[10px] px-1.5 py-0.5 rounded-md font-medium bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300">
          {teamName}
        </span>
      )}
      {isLead && (
        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
          (Lead)
        </span>
      )}
      {warning && (
        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
          {warning}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-1 text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
          title="Remove"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </span>
  );
}
