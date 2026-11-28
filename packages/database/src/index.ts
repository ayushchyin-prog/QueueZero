import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

const runtimeDatabaseUrl = process.env.DATABASE_URL_POOLED ?? process.env.DATABASE_URL;

export const prisma =
  global.__prisma ??
  new PrismaClient({
    ...(runtimeDatabaseUrl ? { datasources: { db: { url: runtimeDatabaseUrl } } } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

global.__prisma = prisma;

export * from '@prisma/client';
