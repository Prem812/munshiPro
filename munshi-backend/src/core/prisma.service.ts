import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '@prisma/client';

export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL || 10) }) });
  }
  onModuleDestroy() { return this.$disconnect(); }

  /** Work that must be saved completely or not at all */
  atomic<T>(fn: (tx: Tx) => Promise<T>) {
    return this.$transaction(fn, { timeout: 20000, maxWait: 10000 });
  }
}
