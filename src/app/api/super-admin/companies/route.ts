import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth-helpers';

export async function GET(request: Request) {
  try {
    const actor = await getSessionUser();
    if (!actor || actor.role !== 'SUPER_ADMIN') {
      return new NextResponse('Forbidden', { status: 403 });
    }

    const companies = await db.company.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        users: {
          where: { role: 'COMPANY_ADMIN' },
          select: { id: true, name: true, email: true, role: true },
        },
        sites: {
          select: { id: true, name: true },
        },
        _count: {
          select: {
            users: true,
            teams: true,
            tasks: true,
          },
        },
      },
    });

    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const enrichedCompanies = await Promise.all(
      companies.map(async (c: any) => {
        const [
          authorisedUsersCount,
          dailyActiveUsersCount,
          weeklyActiveUsersCount,
          monthlyActiveUsersCount,
          activeTasksCount,
          completedTasksCount,
          attachmentsCount,
          lastTask,
        ] = await Promise.all([
          Promise.resolve(db.user.count ? db.user.count({ where: { companyId: c.id, isAuthorised: true } }) : 0).catch(() => 0),
          Promise.resolve(db.user.count ? db.user.count({ where: { companyId: c.id, lastLoginAt: { gte: oneDayAgo } } }) : 0).catch(() => 0),
          Promise.resolve(db.user.count ? db.user.count({ where: { companyId: c.id, lastLoginAt: { gte: sevenDaysAgo } } }) : 0).catch(() => 0),
          Promise.resolve(db.user.count ? db.user.count({ where: { companyId: c.id, lastLoginAt: { gte: thirtyDaysAgo } } }) : 0).catch(() => 0),
          Promise.resolve(db.task.count ? db.task.count({ where: { companyId: c.id, status: { not: 'COMPLETE' } } }) : 0).catch(() => 0),
          Promise.resolve(db.task.count ? db.task.count({ where: { companyId: c.id, status: 'COMPLETE' } }) : 0).catch(() => 0),
          Promise.resolve((db as any).taskAttachment?.count ? (db as any).taskAttachment.count({ where: { task: { companyId: c.id } } }) : 0).catch(() => 0),
          Promise.resolve(
            db.task.findFirst
              ? db.task.findFirst({
                  where: { companyId: c.id },
                  orderBy: { updatedAt: 'desc' },
                  select: { updatedAt: true },
                })
              : null
          ).catch(() => null),
        ]);

        const lastActivityAt = lastTask?.updatedAt || c.updatedAt || c.createdAt;

        return {
          ...c,
          usageStats: {
            totalUsersCount: c._count?.users || 0,
            authorisedUsersCount: typeof authorisedUsersCount === 'number' ? authorisedUsersCount : (c._count?.users || 0),
            dailyActiveUsersCount: typeof dailyActiveUsersCount === 'number' ? dailyActiveUsersCount : 0,
            weeklyActiveUsersCount: typeof weeklyActiveUsersCount === 'number' ? weeklyActiveUsersCount : 0,
            monthlyActiveUsersCount: typeof monthlyActiveUsersCount === 'number' ? monthlyActiveUsersCount : 0,
            teamsCount: c._count?.teams || 0,
            activeTasksCount: typeof activeTasksCount === 'number' ? activeTasksCount : 0,
            completedTasksCount: typeof completedTasksCount === 'number' ? completedTasksCount : 0,
            attachmentsCount: typeof attachmentsCount === 'number' ? attachmentsCount : 0,
            lastActivityAt: lastActivityAt ? new Date(lastActivityAt).toISOString() : null,
          },
        };
      })
    );

    return NextResponse.json(enrichedCompanies);
  } catch (error: any) {
    console.error('Error fetching companies in super-admin:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const actor = await getSessionUser();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { name, adminEmail, adminName, skillsEnabled } = body;

    if (!name || !adminEmail || !adminName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const trimmedName = name.trim();
    const email = adminEmail.toLowerCase().trim();

    // Check if company with same name already exists
    const existingComp = await db.company.findFirst({
      where: { name: trimmedName },
    });
    if (existingComp) {
      return NextResponse.json({ error: 'A company with this name already exists' }, { status: 400 });
    }

    // Create Company
    const company = await db.company.create({
      data: {
        name: trimmedName,
        skillsEnabled: skillsEnabled !== undefined ? Boolean(skillsEnabled) : true,
      },
    });

    // Create Default Site for company
    const site = await db.site.create({
      data: {
        name: `${trimmedName} Main Site`,
        companyId: company.id,
      },
    });

    // Upsert or Create Initial Company Admin
    const existingInCompany = await db.user.findFirst({
      where: { email, companyId: company.id },
    });

    let companyAdmin;
    if (existingInCompany) {
      companyAdmin = await db.user.update({
        where: { id: existingInCompany.id },
        data: {
          role: 'COMPANY_ADMIN',
          siteId: site.id,
          isAuthorised: true,
        },
      });
    } else {
      companyAdmin = await db.user.create({
        data: {
          email,
          name: adminName.trim(),
          role: 'COMPANY_ADMIN',
          companyId: company.id,
          siteId: site.id,
          isAuthorised: true,
          shiftStart: '09:00',
          shiftEnd: '17:00',
          lunchMinutes: 60,
          workingDays: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
          hoursPerWeek: 40,
          memberships: {
            create: {
              companyId: company.id,
              role: 'COMPANY_ADMIN',
              shiftStart: '09:00',
              shiftEnd: '17:00',
              lunchMinutes: 60,
              workingDays: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
              hoursPerWeek: 40,
              isAuthorised: true,
              canMarkConfidential: true,
              canReallocateTasks: true,
            },
          },
        },
      });
    }

    return NextResponse.json({ company, site, companyAdmin }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating company:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
