'use client';

import React from 'react';
import Button from '@/components/ui/Button';
import { AlertCircle } from 'lucide-react';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-950/60 border border-red-900/40 text-red-400">
        <AlertCircle className="h-7 w-7" />
      </div>
      <h2 className="text-2xl font-extrabold text-white">Something went wrong</h2>
      <p className="text-sm text-slate-400 max-w-md">
        {error.message || 'An unexpected error occurred while loading this page.'}
      </p>
      <div className="pt-2">
        <Button onClick={() => reset()}>Try Again</Button>
      </div>
    </div>
  );
}
