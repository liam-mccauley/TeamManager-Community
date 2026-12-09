import React from 'react';
import { getTeamIconComponent } from '@/lib/avatar-and-icon-library';

interface TeamIconProps {
  icon?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  title?: string;
}

export default function TeamIcon({ icon, size = 'md', className = '', title }: TeamIconProps) {
  const IconComponent = getTeamIconComponent(icon);

  const sizes = {
    xs: 'h-3.5 w-3.5',
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
  };

  if (title) {
    return (
      <span title={title} aria-label={title} className="inline-flex shrink-0">
        <IconComponent className={`${sizes[size]} ${className}`} />
      </span>
    );
  }

  return <IconComponent className={`${sizes[size]} ${className}`} aria-hidden />;
}
