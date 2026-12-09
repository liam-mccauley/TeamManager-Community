/**
 * Singleton PrismaClient instance. In development, clears cached Prisma modules
 * before instantiating so schema regenerations take effect across HMR reloads.
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = global as unknown as { prisma: PrismaClient };

function createPrismaClient(): PrismaClient {
  try {
    const nodeRequire = eval('require');
    if (nodeRequire && nodeRequire.cache) {
      Object.keys(nodeRequire.cache).forEach((key) => {
        if (key.includes('.prisma/client') || key.includes('@prisma/client')) {
          delete nodeRequire.cache[key];
        }
      });
      const { PrismaClient: FreshPrismaClient } = nodeRequire('@prisma/client');
      return new FreshPrismaClient();
    }
  } catch (err) {
    // Fallback to imported PrismaClient
  }
  return new PrismaClient();
}

export const db = globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
