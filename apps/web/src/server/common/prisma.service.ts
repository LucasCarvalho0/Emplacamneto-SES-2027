import { Prisma, PrismaClient } from '@prisma/client';

export type Tx = Prisma.TransactionClient;

export class PrismaService extends PrismaClient {
  async critical<T>(fn: (tx: Tx) => Promise<T>, retries = 2): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 30_000, maxWait: 10_000 });
      } catch (error: any) {
        if (error?.code === 'P2034' && attempt < retries) continue;
        throw error;
      }
    }
  }
}

type PrismaGlobal = typeof globalThis & { sesePrisma?: PrismaService };
const globalForPrisma = globalThis as PrismaGlobal;
export const prisma = globalForPrisma.sesePrisma ?? new PrismaService();
if (process.env.NODE_ENV !== 'production') globalForPrisma.sesePrisma = prisma;
