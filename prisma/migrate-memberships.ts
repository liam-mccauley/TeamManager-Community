import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('--- Backfilling CompanyMember records from existing Users ---');
  const users = await prisma.user.findMany({
    where: { companyId: { not: '' } },
  });

  console.log(`Found ${users.length} users to verify memberships for.`);

  let createdCount = 0;
  for (const user of users) {
    if (!user.companyId) continue;

    const existing = await prisma.companyMember.findUnique({
      where: {
        userId_companyId: {
          userId: user.id,
          companyId: user.companyId,
        },
      },
    });

    if (!existing) {
      await prisma.companyMember.create({
        data: {
          userId: user.id,
          companyId: user.companyId,
          role: user.role,
          isAuthorised: user.isAuthorised,
          shiftStart: user.shiftStart || '09:00',
          shiftEnd: user.shiftEnd || '17:00',
          workingDays: user.workingDays || '["Monday","Tuesday","Wednesday","Thursday","Friday"]',
          hoursPerWeek: user.hoursPerWeek || 40,
        },
      });
      createdCount++;
    }
  }

  console.log(`Successfully migrated/created ${createdCount} CompanyMember records.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
