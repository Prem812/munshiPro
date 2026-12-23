import type { User } from '@prisma/client';
import { financialYear } from '../common/time.js';
import type { Tx } from './prisma.service.js';

const MARK: Record<string, string> = { INV: '', CN: 'C', DN: 'D', QT: 'Q', DC: 'H' };

/**
 * Next number of a document, without gaps or repeats even when two counters bill together:
 * the counter row stays locked until the bill is saved, and goes back if saving fails.
 * Rule 46: at most 16 characters, a fresh series every financial year.
 */
export const nextNumber = async (tx: Tx, shop: Pick<User, 'id' | 'firmPrefix'>, kind: keyof typeof MARK, date = new Date()) => {
  const fy = financialYear(date);
  const row = await tx.counter.upsert({
    where: { adminId_kind_fy: { adminId: shop.id, kind, fy } },
    create: { adminId: shop.id, kind, fy, next: 2 },
    update: { next: { increment: 1 } },
  });
  const prefix = (shop.firmPrefix || 'INV').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return `${prefix}${MARK[kind]}${fy}-${String(row.next - 1).padStart(4, '0')}`;
};
