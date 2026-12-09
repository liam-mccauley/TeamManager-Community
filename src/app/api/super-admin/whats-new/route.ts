import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';
import {
  parseWhatsNewConfig,
  validateWhatsNewConfig,
  serializeWhatsNewConfig,
} from '@/lib/whats-new';

const SETTING_KEY = 'whats_new';

export async function GET(request: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
  }

  try {
    let value: string | null = null;
    if ((db as any).platformSetting?.findUnique) {
      const setting = await db.platformSetting.findUnique({
        where: { key: SETTING_KEY },
      });
      value = setting?.value || null;
    } else {
      const rows: any = await db.$queryRawUnsafe(
        'SELECT `value` FROM `PlatformSetting` WHERE `key` = ? LIMIT 1',
        SETTING_KEY
      );
      value = rows?.[0]?.value || null;
    }

    const config = parseWhatsNewConfig(value);
    return NextResponse.json(config);
  } catch (error) {
    console.error('Error fetching whats-new config:', error);
    // Fall back to default on DB error so dashboard never breaks
    const fallback = parseWhatsNewConfig(null);
    return NextResponse.json(fallback);
  }
}

export async function PUT(request: Request) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const validation = validateWhatsNewConfig(body);

    if (!validation.valid || !validation.sanitized) {
      return NextResponse.json({ error: validation.error || 'Invalid configuration' }, { status: 400 });
    }

    const serialized = serializeWhatsNewConfig(validation.sanitized);

    if ((db as any).platformSetting?.upsert) {
      await db.platformSetting.upsert({
        where: { key: SETTING_KEY },
        create: {
          key: SETTING_KEY,
          value: serialized,
        },
        update: {
          value: serialized,
        },
      });
    } else {
      await db.$executeRawUnsafe(
        'INSERT INTO `PlatformSetting` (`key`, `value`, `updatedAt`) VALUES (?, ?, NOW(3)) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), `updatedAt` = NOW(3)',
        SETTING_KEY,
        serialized
      );
    }

    return NextResponse.json(validation.sanitized);
  } catch (error: any) {
    console.error('Error saving whats-new config:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to save configuration' },
      { status: 500 }
    );
  }
}
