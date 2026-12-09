/**
 * NextAuth v5 configuration with database-backed authorisation, SuperAdmin
 * bootstrapping via ADMIN_EMAIL, and throttled lastLoginAt tracking.
 */
import NextAuth from 'next-auth';
import { authConfig as baseConfig } from './auth.config';
import { db } from './db';

export const authConfig = {
  ...baseConfig,
  callbacks: {
    ...baseConfig.callbacks,
    async signIn({ user }: { user: { email?: string | null } }) {
      if (!user.email) return false;
      const email = user.email.toLowerCase();
      const isAdminEmail = process.env.ADMIN_EMAIL && email === process.env.ADMIN_EMAIL.toLowerCase();

      // Check SuperAdmin table or bootstrap ADMIN_EMAIL
      if (db.superAdmin?.findUnique) {
        let superAdmin = await db.superAdmin.findUnique({ where: { email } }).catch(() => null);
        if (!superAdmin && isAdminEmail && db.superAdmin.create) {
          superAdmin = await db.superAdmin.create({
            data: {
              email,
              name: (user as any).name || 'Super Admin',
            },
          }).catch(() => null);
        }
        if (superAdmin) {
          if (db.superAdmin.update) {
            await db.superAdmin.update({
              where: { id: superAdmin.id },
              data: { lastLoginAt: new Date() },
            }).catch(() => null);
          }
          return true;
        }
      } else if (isAdminEmail) {
        return true;
      }

      const dbUser = await db.user.findFirst({
        where: {
          email,
          isAuthorised: true,
        },
      });
      return !!dbUser;
    },
    async jwt({ token, user }: { token: any; user?: any }) {
      const email = (user?.email || token?.email || '').toLowerCase();
      if (email) {
        // Check if SuperAdmin first
        const isAdminEmail = process.env.ADMIN_EMAIL && email === process.env.ADMIN_EMAIL.toLowerCase();
        let superAdmin: any = null;
        if (db.superAdmin?.findUnique) {
          superAdmin = await db.superAdmin.findUnique({ where: { email } }).catch(() => null);
        }
        if (superAdmin || isAdminEmail) {
          token.id = superAdmin?.id || token.id || 'super-admin';
          token.role = 'SUPER_ADMIN';
          token.name = superAdmin?.name || token.name || 'Super Admin';
          token.email = email;
          return token;
        }

        const dbUsers = await db.user.findMany({
          where: { email },
          include: {
            company: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        });
        const activeUser =
          dbUsers.find((u) => u.companyId === token?.companyId && u.isAuthorised) ||
          dbUsers.find((u) => u.isAuthorised) ||
          dbUsers[0];

        if (activeUser) {
          const now = new Date();
          const lastLogin = activeUser.lastLoginAt ? new Date(activeUser.lastLoginAt).getTime() : 0;
          const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

          if (db.user?.updateMany && (user || now.getTime() - lastLogin > TWELVE_HOURS_MS)) {
            await db.user.updateMany({
              where: { email },
              data: { lastLoginAt: now },
            }).catch(() => null);
          }

          token.id = activeUser.id;
          token.role = activeUser.role === 'STAFF' || activeUser.role === 'ADMIN' || activeUser.role === 'SUPER_ADMIN' ? 'USER' : activeUser.role;
          token.companyId = activeUser.companyId;
          token.siteId = activeUser.siteId;
          token.companyName = activeUser.company?.name || '';
        }
      }
      return token;
    },
    async session({ session, token }: { session: any; token: any }) {
      if (token && session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.companyId = token.companyId;
        session.user.siteId = token.siteId;
        session.user.companyName = token.companyName;
      }
      return session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
