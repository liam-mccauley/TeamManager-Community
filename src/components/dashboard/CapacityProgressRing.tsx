'use client';

import React from 'react';

export interface CapacityProgressRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  subtitle?: string;
  className?: string;
}

export default function CapacityProgressRing({
  percentage,
  size = 120,
  strokeWidth = 10,
  label,
  subtitle,
  className = '',
}: CapacityProgressRingProps) {
  const clampedPercentage = Math.min(100, Math.max(0, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clampedPercentage / 100) * circumference;

  // Determine color based on capacity
  let ringColor = 'stroke-indigo-600 dark:stroke-indigo-500';
  if (clampedPercentage < 20) {
    ringColor = 'stroke-red-500 dark:stroke-red-400';
  } else if (clampedPercentage < 40) {
    ringColor = 'stroke-amber-500 dark:stroke-amber-400';
  } else {
    ringColor = 'stroke-emerald-500 dark:stroke-emerald-400';
  }

  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <div
        role="progressbar"
        aria-valuenow={clampedPercentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Capacity Progress Ring'}
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          className="-rotate-90 transform"
        >
          {/* Background track circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            className="stroke-slate-100 dark:stroke-slate-800"
            fill="transparent"
          />

          {/* Active progress ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className={`${ringColor} transition-all duration-500 ease-out`}
            fill="transparent"
          />
        </svg>

        {/* Centre Percentage Display */}
        <div className="absolute flex flex-col items-center justify-center text-center">
          <span className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {clampedPercentage}%
          </span>
        </div>
      </div>

      {label && (
        <span className="mt-3 text-xs font-bold text-slate-900 dark:text-slate-100">
          {label}
        </span>
      )}
      {subtitle && (
        <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
          {subtitle}
        </span>
      )}
    </div>
  );
}
