import { auth } from '@/lib/auth';
import { getSessionUser } from '@/lib/auth-helpers';
import { redirect } from 'next/navigation';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let actor = null;
  try {
    actor = await getSessionUser();
  } catch {
    actor = null;
  }
  const session = actor ? null : await auth();
  const userRole = actor?.role || (session?.user as any)?.role;

  // Role guard: Allow Super Admin, Company Admin, or Admin
  const isAllowed =
    userRole === 'SUPER_ADMIN' ||
    userRole === 'COMPANY_ADMIN' ||
    userRole === 'ADMIN';

  if (!isAllowed) {
    redirect('/dashboard');
  }

  return <div className="space-y-6">{children}</div>;
}
