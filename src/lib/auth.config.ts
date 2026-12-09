/**
 * Edge-compatible NextAuth configuration (providers, JWT session strategy, and
 * route-level authorisation callback). Database callbacks live in auth.ts.
 */
import { NextAuthConfig } from 'next-auth';
import Google from 'next-auth/providers/google';
import MicrosoftEntraID from 'next-auth/providers/microsoft-entra-id';
import GitHub from 'next-auth/providers/github';

export const authConfig = {
  trustHost: true,
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
    updateAge: 24 * 60 * 60, // 24 hours
  },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET,
    }),
    MicrosoftEntraID({
      clientId:
        process.env.AUTH_MICROSOFT_ENTRA_ID_ID ||
        process.env.AZURE_AD_CLIENT_ID ||
        process.env.MICROSOFT_ENTRA_ID_CLIENT_ID,
      clientSecret:
        process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET ||
        process.env.AZURE_AD_CLIENT_SECRET ||
        process.env.MICROSOFT_ENTRA_ID_CLIENT_SECRET,
      issuer:
        process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER ||
        `https://login.microsoftonline.com/${process.env.AUTH_MICROSOFT_ENTRA_ID_TENANT_ID || process.env.AZURE_AD_TENANT_ID || 'common'}/v2.0`,
    }),
    GitHub({
      clientId:
        process.env.AUTH_GITHUB_ID ||
        process.env.GITHUB_CLIENT_ID ||
        process.env.GITHUB_ID,
      clientSecret:
        process.env.AUTH_GITHUB_SECRET ||
        process.env.GITHUB_CLIENT_SECRET ||
        process.env.GITHUB_SECRET,
    }),
  ],
  pages: {
    signIn: '/login',
    error: '/unauthorised',
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;

      // Allow public auth and error routes unconditionally
      if (
        nextUrl.pathname.startsWith('/login') ||
        nextUrl.pathname.startsWith('/unauthorised') ||
        nextUrl.pathname.startsWith('/api/auth')
      ) {
        return true;
      }

      // Root path: signed-in users go straight to /dashboard,
      // signed-out visitors see the public landing page
      if (nextUrl.pathname === '/') {
        if (isLoggedIn) {
          return Response.redirect(new URL('/dashboard', nextUrl));
        }
        return true;
      }

      // Protected routes: require active logged-in session
      const isProtectedRoute =
        nextUrl.pathname.startsWith('/dashboard') ||
        nextUrl.pathname.startsWith('/calendar') ||
        nextUrl.pathname.startsWith('/tasks') ||
        nextUrl.pathname.startsWith('/channels') ||
        nextUrl.pathname.startsWith('/admin') ||
        nextUrl.pathname.startsWith('/profile') ||
        nextUrl.pathname.startsWith('/help') ||
        nextUrl.pathname.startsWith('/team') ||
        nextUrl.pathname.startsWith('/super-admin') ||
        nextUrl.pathname.startsWith('/reports');

      if (isProtectedRoute) {
        if (isLoggedIn) return true;
        return false; // Automatically redirects unauthenticated users to /login
      }

      return true;
    },
  },
} satisfies NextAuthConfig;
