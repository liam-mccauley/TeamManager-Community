import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import crypto from 'crypto';

function getFallbackHost(): string {
  if (process.env.AUTH_URL) {
    try {
      return new URL(process.env.AUTH_URL).host;
    } catch {
      return 'localhost:3000';
    }
  }
  return 'localhost:3000';
}

function buildFeedUrls(token: string, request: Request) {
  const host = request.headers.get('host') || getFallbackHost();
  const protocol = request.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
  const feedUrl = `${protocol}://${host}/api/calendar/feed/${token}`;
  const webcalUrl = `webcal://${host}/api/calendar/feed/${token}`;
  const googleSubscribeUrl = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`;

  return {
    token,
    feedUrl,
    webcalUrl,
    googleSubscribeUrl,
  };
}

/**
 * GET /api/users/me/calendar-token
 * Fetch current user's feed token, auto-generating one if not yet set.
 */
export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const user = await db.user.findUnique({
    where: { id: actor.id },
    select: { id: true, calendarFeedToken: true },
  });

  if (!user) {
    return new NextResponse('User not found', { status: 404 });
  }

  let token = user.calendarFeedToken;

  // Auto-generate if missing
  if (!token) {
    token = crypto.randomBytes(32).toString('hex');
    await db.user.update({
      where: { id: user.id },
      data: { calendarFeedToken: token },
    });
  }

  return NextResponse.json(buildFeedUrls(token, request));
}

/**
 * POST /api/users/me/calendar-token
 * Force-regenerate a new 256-bit token, instantly invalidating any prior feed link.
 */
export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Generate new high-entropy token
  const newToken = crypto.randomBytes(32).toString('hex');

  await db.user.update({
    where: { id: actor.id },
    data: { calendarFeedToken: newToken },
  });

  return NextResponse.json({
    ...buildFeedUrls(newToken, request),
    message: 'Calendar feed URL successfully regenerated. Previous feed links have been revoked.',
  });
}
