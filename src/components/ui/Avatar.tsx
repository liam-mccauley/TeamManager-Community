import React from 'react';
import { USER_AVATARS_MAP } from '@/lib/avatar-and-icon-library';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export default function Avatar({ name, src, size = 'md', className = '' }: AvatarProps) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const sizes = {
    xs: 'h-5 w-5 text-xxs',
    sm: 'h-6 w-6 text-xs',
    md: 'h-8 w-8 text-xs',
    lg: 'h-10 w-10 text-sm',
    xl: 'h-14 w-14 text-base',
  };

  // 1. In-App Vector Avatar Preset resolution
  if (src && src.startsWith('avatar:')) {
    const preset = USER_AVATARS_MAP.get(src);
    if (preset) {
      return (
        <div
          className={`inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden border border-slate-700/60 dark:border-slate-800 shadow-2xs ${sizes[size]} ${className}`}
          title={name}
          aria-label={name}
        >
          {preset.render('w-full h-full')}
        </div>
      );
    }
  }

  // 2. Direct Image URL (Custom Upload or External Link)
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={`rounded-full object-cover border border-slate-800 ${sizes[size]} ${className}`}
      />
    );
  }

  // 3. Fallback to Initials in Gradient Circle
  return (
    <div
      className={`flex items-center justify-center rounded-full border border-slate-700 bg-gradient-to-tr from-slate-800 to-indigo-950 font-bold text-slate-200 ${sizes[size]} ${className}`}
    >
      {initials || 'U'}
    </div>
  );
}
