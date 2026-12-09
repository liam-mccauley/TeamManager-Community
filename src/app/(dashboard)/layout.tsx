import { getSessionUser } from '@/lib/auth-helpers';
import AppShell from '@/components/layout/AppShell';
import { redirect } from 'next/navigation';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getSessionUser();

  if (!actor) {
    redirect('/login');
  }

  const user = {
    id: actor.id,
    name: actor.name,
    email: actor.email,
    role: actor.role,
    companyId: actor.companyId,
    companyName: actor.companyName || 'TeamManager',
    companyLogoData: actor.companyLogoData || null,
    availableCompanies: actor.availableCompanies || [],
    isEnteredCompany: actor.isEnteredCompany,
  };

  return <AppShell user={user}>{children}</AppShell>;
}
