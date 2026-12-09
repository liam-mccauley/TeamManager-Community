import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  // Only Company Admin or Super Admin can upload/update company logo
  if (actor.role !== 'SUPER_ADMIN' && actor.role !== 'COMPANY_ADMIN' && actor.role !== 'ADMIN') {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const { logoData } = body; // Base64 data URI string e.g. "data:image/png;base64,..."

    if (logoData === undefined) {
      return new NextResponse('Missing logoData field', { status: 400 });
    }

    const company = await db.company.update({
      where: { id: actor.companyId },
      data: {
        logoData: logoData || null,
      },
    });

    return NextResponse.json({
      success: true,
      logoData: company.logoData,
    });
  } catch (error: any) {
    return new NextResponse(error.message || 'Internal Server Error', { status: 500 });
  }
}
