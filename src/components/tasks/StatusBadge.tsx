import React from 'react';
import Badge, { BadgeVariant } from '../ui/Badge';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export default function StatusBadge({ status, className }: StatusBadgeProps) {
  const statusConfig: Record<string, { label: string; variant: BadgeVariant }> = {
    NOT_STARTED: { label: 'Not Started', variant: 'default' },
    IN_PROGRESS: { label: 'In Progress', variant: 'primary' },
    SUPPORT_REQUIRED: { label: 'Support Required', variant: 'warning' },
    COMPLETE: { label: 'Complete', variant: 'success' },
  };

  const config = statusConfig[status] || { label: status, variant: 'default' };

  return <Badge variant={config.variant} className={className}>{config.label}</Badge>;
}
