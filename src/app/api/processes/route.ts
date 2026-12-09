import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const where = applyTenantFilter(actor);

  const processes = await db.process.findMany({
    where,
  });

  return NextResponse.json(processes);
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'MANAGER' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, siteId } = body;

    if (!name) {
      return new NextResponse('Missing required fields', { status: 400 });
    }

    if (siteId) {
      const site = await db.site.findUnique({ where: { id: siteId } });
      if (!site || site.companyId !== actor.companyId) {
        return new NextResponse('Invalid site for this company', { status: 400 });
      }
    }

    let targetSiteId = siteId || actor.siteId;
    if (!targetSiteId && actor.companyId) {
      const firstSite = await db.site.findFirst({ where: { companyId: actor.companyId } });
      if (firstSite) targetSiteId = firstSite.id;
    }

    if (!targetSiteId) {
      return new NextResponse('A valid Site is required to create a process', { status: 400 });
    }

    const process = await db.process.create({
      data: {
        name,
        companyId: actor.companyId,
        siteId: targetSiteId,
      },
    });

    return NextResponse.json(process, { status: 201 });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
