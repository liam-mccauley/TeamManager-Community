import React from 'react';
import Badge, { BadgeVariant } from '../ui/Badge';

interface PriorityBadgeProps {
  priority: string;
  className?: string;
}

export default function PriorityBadge({ priority, className = '' }: PriorityBadgeProps) {
  const priorityConfig: Record<string, { label: string; variant: BadgeVariant }> = {
    LOW: { label: 'Low', variant: 'default' },
    MEDIUM: { label: 'Medium', variant: 'info' },
    HIGH: { label: 'High', variant: 'warning' },
    URGENT: { label: 'Urgent', variant: 'danger' },
  };

  const config = priorityConfig[priority] || { label: priority, variant: 'default' };

  return (
    <Badge variant={config.variant} className={`${priority === 'URGENT' ? 'animate-pulse' : ''} ${className}`}>
      {config.label}
    </Badge>
  );
}
