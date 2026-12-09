import Link from 'next/link';
import Button from '@/components/ui/Button';

export default function DashboardNotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
      <h2 className="text-4xl font-extrabold text-white">404</h2>
      <p className="text-base font-semibold text-slate-300">Page Not Found</p>
      <p className="text-sm text-slate-400 max-w-md">
        The operations route you requested does not exist or has been moved.
      </p>
      <div className="pt-2">
        <Link href="/dashboard">
          <Button>Return to Dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
