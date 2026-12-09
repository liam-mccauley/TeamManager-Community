import NextAuth from 'next-auth';
import { authConfig } from './lib/auth.config';

// Use the edge-safe authConfig (without Prisma) so NextAuth middleware can run in the Edge runtime.
export default NextAuth(authConfig).auth;

export const config = {
  // Exclude API routes, Next static assets, and favicon so auth checks only gate page navigation.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
