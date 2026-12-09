import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seed() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
  const adminName = process.env.ADMIN_NAME || 'Platform Admin';

  // 1. Ensure Default Company exists
  let company = await prisma.company.findFirst({
    where: { name: 'Logistics Group HQ' },
  });

  if (!company) {
    company = await prisma.company.create({
      data: {
        name: 'Logistics Group HQ',
      },
    });
  }

  // 2. Ensure Default Site exists within company
  let site = await prisma.site.findFirst({
    where: { name: 'Main Depot', companyId: company.id },
  });

  if (!site) {
    site = await prisma.site.create({
      data: {
        name: 'Main Depot',
        companyId: company.id,
      },
    });
  }

  // 3. Ensure Super Admin exists in SuperAdmin table
  await prisma.superAdmin.upsert({
    where: { email: adminEmail },
    update: {
      name: adminName,
    },
    create: {
      email: adminEmail,
      name: adminName,
    },
  });
}

if (require.main === module) {
  seed()
    .then(async () => {
      console.log('MariaDB database seeded successfully with Multi-Tenant Company data.');
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error('Error seeding MariaDB database:', e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
