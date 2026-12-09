import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';

// Load .env and .env.local
const envFiles = ['.env', '.env.local'];
for (const file of envFiles) {
  const fullPath = path.resolve(process.cwd(), file);
  if (fs.existsSync(fullPath)) {
    const content = fs.readFileSync(fullPath, 'utf-8');
    for (const line of content.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

const db = new PrismaClient();

async function main() {
  const adminEmail = (process.argv[2] || process.env.ADMIN_EMAIL || '').trim();
  const name = (process.argv[3] || process.env.ADMIN_NAME || 'Platform Admin').trim();

  if (!adminEmail) {
    console.error('Usage: npx tsx src/scripts/whitelist-admin.ts <email> [name]');
    console.error('Alternatively, set ADMIN_EMAIL (and optionally ADMIN_NAME) in your environment.');
    process.exit(1);
  }

  console.log(`Setting up Super Admin and Company Admin access for ${adminEmail}...`);

  // 1. Ensure Company exists
  let company = await db.company.findFirst();
  if (!company) {
    company = await db.company.create({
      data: {
        name: 'Logistics Group HQ',
      },
    });
    console.log('Created Company:', company.name);
  } else {
    console.log('Found Company:', company.name);
  }

  // 2. Ensure Site exists
  let site = await db.site.findFirst({
    where: { companyId: company.id },
  });
  if (!site) {
    site = await db.site.create({
      data: {
        name: 'Main Depot',
        companyId: company.id,
      },
    });
    console.log('Created Site:', site.name);
  } else {
    console.log('Found Site:', site.name);
  }

  // 3. Upsert User
  const user = await db.user.upsert({
    where: {
      email_companyId: {
        email: adminEmail,
        companyId: company.id,
      },
    },
    update: {
      name,
      role: 'SUPER_ADMIN',
      companyId: company.id,
      siteId: site.id,
      isAuthorised: true,
    },
    create: {
      email: adminEmail,
      name,
      role: 'SUPER_ADMIN',
      companyId: company.id,
      siteId: site.id,
      isAuthorised: true,
      shiftStart: '09:00',
      shiftEnd: '17:00',
      workingDays: JSON.stringify(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
      hoursPerWeek: 40,
    },
  });

  // 4. Ensure CompanyMember record exists
  const existingMembership = await db.companyMember.findUnique({
    where: {
      userId_companyId: {
        userId: user.id,
        companyId: company.id,
      },
    },
  });

  if (!existingMembership) {
    await db.companyMember.create({
      data: {
        userId: user.id,
        companyId: company.id,
        role: 'COMPANY_ADMIN',
        isAuthorised: true,
        hoursPerWeek: 40,
      },
    });
    console.log('Created CompanyMember link for:', adminEmail);
  } else {
    await db.companyMember.update({
      where: { id: existingMembership.id },
      data: {
        role: 'COMPANY_ADMIN',
        isAuthorised: true,
      },
    });
    console.log('Updated CompanyMember link for:', adminEmail);
  }

  console.log(`\nSUCCESS: ${adminEmail} is fully authorised and whitelisted with SUPER_ADMIN / COMPANY_ADMIN access!`);
}

main()
  .catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
