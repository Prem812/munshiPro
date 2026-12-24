import { BadRequestException } from '@nestjs/common';
import type { Product } from '@prisma/client';
import { n, r2 } from './num.js';

/**
 * Hardware is bought by the box and sold by the piece, or bought by the length and sold by the foot.
 * Stock is always counted in `product.unit`; one `altUnit` holds `altFactor` of them.
 */
export const unitOf = (p: Product, wanted?: string | null) => {
  if (!wanted || wanted === p.unit) return { unit: p.unit, factor: 1 };
  if (wanted !== p.altUnit || !(n(p.altFactor) > 0)) throw new BadRequestException(`${p.name}: "${wanted}" is product ka unit nahi hai`);
  if (p.trackSerial) throw new BadRequestException(`${p.name}: serial/IMEI wala maal ${p.unit} me hi bikta hai`);
  return { unit: wanted, factor: n(p.altFactor) };
};

export interface Deal { rates: { productId: string; rate: unknown }[]; brandDiscounts: { brand: string; percent: unknown }[] }
export const dealInclude = { rates: true, brandDiscounts: true } as const;
/** What this customer pays for one unit: agreed rate first, else the shop's price less the discount on the brand. munshi-frontend/src/utils/units.js has the same rule. */
export const fairRate = (p: Product, factor: number, deal?: Deal | null) => {
  const agreed = deal?.rates.find(r => r.productId === p.id);
  if (agreed) return r2(n(agreed.rate) * factor);
  const list = factor !== 1 && n(p.altPrice) > 0 ? n(p.altPrice) : n(p.basePrice) * factor;
  const off = p.brand ? n(deal?.brandDiscounts.find(d => d.brand.toLowerCase() === p.brand!.trim().toLowerCase())?.percent) : 0;
  return r2(list * (1 - off / 100));
};
