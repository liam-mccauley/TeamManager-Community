import { getSessionUser } from '@/lib/auth-helpers';
import { db } from '@/lib/db';
import { redirect } from 'next/navigation';
import ProfileForm from '@/components/profile/ProfileForm';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Profile & Settings — TeamManager',
  description: 'Manage your user profile, display name, and interface theme preferences.',
};

export default async function ProfilePage() {
  const actor = await getSessionUser();

  if (!actor) {
    redirect('/login');
  }

  const dbUser = await db.user.findUnique({
    where: { id: actor.id },
    include: {
      company: { select: { name: true, skillsEnabled: true } },
      site: { select: { name: true } },
      skills: {
        where: actor.companyId ? { skill: { companyId: actor.companyId } } : undefined,
        include: {
          skill: true,
        },
      },
    },
  });

  const targetCompanyId = actor.companyId || dbUser?.companyId;
  let activeCompany = null;
  if (targetCompanyId) {
    activeCompany = await db.company.findUnique({
      where: { id: targetCompanyId },
      select: { name: true, skillsEnabled: true },
    });
  }

  const skillsEnabled = activeCompany
    ? Boolean(activeCompany.skillsEnabled)
    : dbUser?.company
    ? Boolean(dbUser.company.skillsEnabled)
    : false;

  const userData = {
    id: actor.id,
    name: dbUser?.name || actor.name || '',
    email: dbUser?.email || actor.email || '',
    role: actor.role || dbUser?.role || 'STAFF',
    companyName: actor.companyName || dbUser?.company?.name || 'TeamManager',
    siteName: dbUser?.site?.name || 'Headquarters',
    theme: dbUser?.theme || actor.theme || 'dark',
    densityMode: dbUser?.densityMode || 'COMFORTABLE',
    highContrast: Boolean(dbUser?.highContrast),
    dyslexicFont: Boolean(dbUser?.dyslexicFont),
    reducedMotion: Boolean(dbUser?.reducedMotion),
    profileImage: dbUser?.profileImage || null,
    leaveStart: dbUser?.leaveStart ? dbUser.leaveStart.toISOString().split('T')[0] : '',
    leaveEnd: dbUser?.leaveEnd ? dbUser.leaveEnd.toISOString().split('T')[0] : '',
    leaveReason: dbUser?.leaveReason || '',
    skillsEnabled,
    skills: skillsEnabled ? (dbUser?.skills?.map((us: any) => us.skill) || []) : [],
  };

  return <ProfileForm initialUser={userData} />;
}
