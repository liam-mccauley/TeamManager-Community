import React from 'react';
import { getSkillIconComponent } from '@/lib/avatar-and-icon-library';

interface SkillIconProps {
  icon?: string | null;
  name?: string;
  description?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showBadge?: boolean;
  className?: string;
}

export default function SkillIcon({
  icon,
  name,
  description,
  size = 'sm',
  showBadge = false,
  className = '',
}: SkillIconProps) {
  const IconComponent = getSkillIconComponent(icon);

  const iconSizes = {
    xs: 'h-2.5 w-2.5',
    sm: 'h-3 w-3',
    md: 'h-3.5 w-3.5',
    lg: 'h-4 w-4',
  };

  const badgeSizes = {
    xs: 'p-0.5',
    sm: 'p-1',
    md: 'p-1.5',
    lg: 'p-2',
  };

  const tooltipText = name ? (description ? `${name} • ${description}` : name) : undefined;

  if (showBadge) {
    return (
      <span
        title={tooltipText}
        aria-label={tooltipText}
        className={`inline-flex shrink-0 items-center justify-center rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 shadow-2xs transition-transform hover:scale-110 cursor-help ${badgeSizes[size]} ${className}`}
      >
        <IconComponent className={iconSizes[size]} />
      </span>
    );
  }

  if (tooltipText) {
    return (
      <span title={tooltipText} aria-label={tooltipText} className="inline-flex shrink-0">
        <IconComponent className={`${iconSizes[size]} ${className}`} />
      </span>
    );
  }

  return (
    <IconComponent
      className={`${iconSizes[size]} ${className}`}
      aria-hidden
    />
  );
}
