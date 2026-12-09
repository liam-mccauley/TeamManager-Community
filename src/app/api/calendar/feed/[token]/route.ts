import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { generateIcsFeed } from '@/lib/calendar';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  if (!token || typeof token !== 'string' || token.trim().length < 16) {
    return new NextResponse('Invalid calendar feed token', { status: 400 });
  }

  // 1. Verify token exists and find owner
  const user = await db.user.findUnique({
    where: { calendarFeedToken: token.trim() },
    select: {
      id: true,
      name: true,
      email: true,
      isAuthorised: true,
      companyId: true,
    },
  });

  if (!user || !user.isAuthorised) {
    return new NextResponse('Unauthorised or revoked calendar feed token', { status: 401 });
  }

  // 2. Fetch active tasks assigned strictly to this user within their tenant company
  const tasks = await db.task.findMany({
    where: {
      companyId: user.companyId,
      OR: [
        { assignedToId: user.id },
        { collaborators: { some: { userId: user.id } } },
      ],
    },
    include: {
      team: { select: { name: true } },
      category: { select: { name: true } },
      process: { select: { name: true } },
    },
    orderBy: {
      dueDate: 'asc',
    },
    take: 250,
  });

  // 3. Compute base URL
  let defaultHost = 'localhost:3000';
  if (process.env.AUTH_URL) {
    try {
      defaultHost = new URL(process.env.AUTH_URL).host;
    } catch {
      defaultHost = 'localhost:3000';
    }
  }
  const host = request.headers.get('host') || defaultHost;
  const protocol = request.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
  const appBaseUrl = `${protocol}://${host}`;

  // 4. Generate RFC 5545 .ics payload
  const icsData = generateIcsFeed(user, tasks, appBaseUrl);

  // 5. Compute simple ETag from content length and first/last task update or hash
  const etag = `"${Buffer.from(icsData).length.toString(16)}-${tasks.length}"`;
  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch && ifNoneMatch === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        'ETag': etag,
        'Cache-Control': 'private, must-revalidate, max-age=300',
      },
    });
  }

  // 6. Respond with strict security & private cache headers
  return new NextResponse(icsData, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="teammanager-${user.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}.ics"`,
      'Cache-Control': 'private, must-revalidate, max-age=300',
      'ETag': etag,
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
}
