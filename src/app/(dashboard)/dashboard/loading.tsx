import LoadingSpinner from '@/components/ui/LoadingSpinner';

export default function DashboardLoading() {
  return (
    <div className="flex flex-col items-center justify-center py-24 space-y-4">
      <LoadingSpinner size="lg" />
      <p className="text-sm font-medium text-slate-400">Loading Operations Dashboard...</p>
    </div>
  );
}
