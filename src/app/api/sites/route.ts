import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser, applyTenantFilter } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  const where = applyTenantFilter(actor);
  const sites = await db.site.findMany({ where });
  return NextResponse.json(sites);
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { name } = body;

    if (!name) {
      return new NextResponse('Missing required fields', { status: 400 });
    }

    const newSite = await db.site.create({
      data: {
        name,
        companyId: actor.companyId,
      },
    });

    return NextResponse.json(newSite, { status: 201 });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
