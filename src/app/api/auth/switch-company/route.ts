import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import { cookies } from 'next/headers';

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return new NextResponse('Unauthorised', { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { companyId, action } = body;

    // Super Admin exiting company view to platform level
    if (action === 'exit' || companyId === null || companyId === '__PLATFORM__') {
      if (actor.role === 'SUPER_ADMIN') {
        const cookieStore = await cookies();
        cookieStore.set('active_company_id', '__PLATFORM__', {
          path: '/',
          maxAge: 60 * 60 * 24 * 365,
          sameSite: 'lax',
          httpOnly: false,
        });
        return NextResponse.json({
          success: true,
          isEnteredCompany: false,
          companyId: '',
          activeCompanyId: '',
        });
      }
    }

    if (!companyId) {
      return NextResponse.json({ error: 'Company ID is required' }, { status: 400 });
    }

    // Verify company exists
    const targetCompany = db.company?.findUnique
      ? await db.company.findUnique({ where: { id: companyId } })
      : null;

    if (!targetCompany) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 });
    }

    // If not SUPER_ADMIN, verify user has active user record or authorised membership
    if (actor.role !== 'SUPER_ADMIN') {
      const authorisedUser = await db.user.findFirst({
        where: {
          email: actor.email.toLowerCase(),
          companyId,
          isAuthorised: true,
        },
      });

      const membership = await db.companyMember.findUnique({
        where: {
          userId_companyId: {
            userId: actor.id,
            companyId,
          },
        },
      });

      const hasValidMembership = membership && membership.isAuthorised;

      if (!authorisedUser && !hasValidMembership) {
        return NextResponse.json(
          { error: 'Forbidden: You do not have access to this company' },
          { status: 403 }
        );
      }
    }

    // Set cookie for active company
    const cookieStore = await cookies();
    cookieStore.set('active_company_id', companyId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365, // 1 year
      sameSite: 'lax',
      httpOnly: false, // Accessible to client if needed
    });

    return NextResponse.json({
      success: true,
      companyId,
      activeCompanyId: companyId,
      companyName: targetCompany.name,
      isEnteredCompany: true,
    });
  } catch (error: any) {
    console.error('Error switching company:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
