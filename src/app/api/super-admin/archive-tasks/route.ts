import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const olderThanDays = Math.max(1, parseInt(searchParams.get('olderThanDays') || '30', 10) || 30);
    const companyId = searchParams.get('companyId');

    const cutoffDate = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

    const where: any = {
      status: 'COMPLETE',
      updatedAt: { lt: cutoffDate },
    };

    if (companyId && companyId !== 'ALL') {
      where.companyId = companyId;
    }

    const count = await db.task.count({ where });

    return NextResponse.json({
      count,
      olderThanDays,
      cutoffDate: cutoffDate.toISOString(),
      companyId: companyId || 'ALL',
    });
  } catch (error: any) {
    console.error('Error in dry-run archive tasks:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawDays = parseInt(body.olderThanDays, 10);
    const olderThanDays = isNaN(rawDays) || rawDays < 1 ? 30 : rawDays;
    const companyId = body.companyId;

    const cutoffDate = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

    const where: any = {
      status: 'COMPLETE',
      updatedAt: { lt: cutoffDate },
    };

    if (companyId && companyId !== 'ALL') {
      where.companyId = companyId;
    }

    const result = await db.task.deleteMany({ where });

    return NextResponse.json({
      success: true,
      deletedCount: result.count,
      olderThanDays,
      cutoffDate: cutoffDate.toISOString(),
      companyId: companyId || 'ALL',
    });
  } catch (error: any) {
    console.error('Error purging completed tasks:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
