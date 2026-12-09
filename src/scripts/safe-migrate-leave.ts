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

const prisma = new PrismaClient();

async function main() {
  console.log('--- Checking database columns for Annual Leave ---');
  
  const tables = ['User', 'CompanyMember'];
  const columnsToAdd = [
    { name: 'leaveStart', type: 'DATETIME(3) NULL' },
    { name: 'leaveEnd', type: 'DATETIME(3) NULL' },
    { name: 'leaveReason', type: 'VARCHAR(191) NULL' },
  ];

  for (const table of tables) {
    for (const col of columnsToAdd) {
      try {
        const existing: any[] = await prisma.$queryRawUnsafe(`
          SELECT COLUMN_NAME 
          FROM information_schema.COLUMNS 
          WHERE TABLE_SCHEMA = DATABASE() 
            AND TABLE_NAME = '${table}' 
            AND COLUMN_NAME = '${col.name}'
        `);

        if (existing.length === 0) {
          console.log(`Adding column ${col.name} to table ${table}...`);
          await prisma.$executeRawUnsafe(`
            ALTER TABLE \`${table}\` ADD COLUMN \`${col.name}\` ${col.type}
          `);
          console.log(`Successfully added ${col.name} to ${table}.`);
        } else {
          console.log(`Column ${col.name} already exists on ${table}.`);
        }
      } catch (err: any) {
        console.error(`Error checking/adding column ${col.name} on ${table}:`, err.message);
      }
    }
  }

  console.log('--- Migration verification complete ---');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
