import { Body, Controller, ForbiddenException, Get, HttpCode, Logger, NotFoundException, Post } from '@nestjs/common';
import { z } from 'zod';
import { n, r2, r3 } from '../common/num.js';
import { decrypt } from '../common/secrets.js';
import { addDays, istDate, istMonth, istStart, thisMonth } from '../common/time.js';
import { can, Feature, Me, MeParam, Perm, Roles, Zod } from '../core/http.js';
import { NotifyService } from '../core/notify.service.js';
import { PrismaService } from '../core/prisma.service.js';
import { StockService, suggestedQty } from '../stock/stock.service.js';

@Controller('ai')
export class AiController {
  private log = new Logger('AI');
  constructor(private db: PrismaService, private stock: StockService, private notify: NotifyService) {}

  private find(shopId: string, name: string) {
    const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 8);
    return this.db.product.findMany({ where: { adminId: shopId, isActive: true, AND: words.map(w => ({ name: { contains: w, mode: 'insensitive' as const } })) }, take: 6, orderBy: { name: 'asc' } });
  }
  /** Fixed sentences only. Nothing is guessed: more than one match asks back, a price change asks for a yes. */
  @Post('command') @HttpCode(200) @Perm('canManageInventory') @Feature('canUseAI')
  async command(@MeParam() me: Me, @Body(new Zod(z.object({ command: z.string().trim().min(2).max(300) }))) b: { command: string }) {
    const t = b.command.replace(/\s+/g, ' ').replace(/[?.!]+$/, '');
    const num = '(\\d+(?:\\.\\d+)?)', unit = '(?:units?|pcs|pieces?|kg|kilo|g|gm|ltr|litres?|box(?:es)?|packets?|pkt|nag)?';
    const move = t.match(new RegExp(`^(add|jodo|badhao|reduce|remove|ghatao|kam karo)\\s+${num}\\s*${unit}\\s*(?:of|ka|ki|ke)?\\s+(.+)$`, 'i'));
    const price = t.match(new RegExp(`^(?:set|change)\\s+(?:the\\s+)?(?:price|rate)\\s+(?:of\\s+)?(.+?)\\s+(?:to|=)\\s*₹?\\s*${num}$`, 'i')) ?? t.match(new RegExp(`^(.+?)\\s+ka\\s+(?:price|rate|daam)\\s+₹?\\s*${num}\\s*(?:karo|kar do|set karo)?$`, 'i'));
    const ask = t.match(/^(?:how much|how many|kitna|kitne|kitni)\s+(.+?)\s+(?:is\s+)?(?:in stock|left|stock|hai|bacha hai|bache hain).*$/i) ?? t.match(/^(?:stock of|check stock of)\s+(.+)$/i) ?? t.match(/^(.+?)\s+(?:ka stock|kitna hai|kitna bacha hai).*$/i);
    const name = move?.[3] ?? price?.[1] ?? ask?.[1];
    if (!name) return { success: false, message: 'Samajh nahi aaya. Aise likhein: "Add 10 units of Sugar", "Reduce 2 kg of Rice", "How much Soap is in stock?", "Set price of Biscuit to 30"' };
    const hits = await this.find(me.shopId, name), exact = hits.filter(p => p.name.toLowerCase() === name.trim().toLowerCase());
    const p = exact.length === 1 ? exact[0] : hits.length === 1 ? hits[0] : null;
    if (!p) return { success: false, message: hits.length ? `Kaunsa wala? ${hits.map(h => h.name).join(', ')}` : `"${name}" naam ka product nahi mila` };
    if (ask) return { success: true, action: 'STOCK_CHECK', message: `${p.name}: ${n(p.stock)} ${p.unit} stock me hai`, data: { product: p.name, stock: n(p.stock), unit: p.unit } };
    if (price) {
      if (!can(me, 'canEditRate')) throw new ForbiddenException('Rate badalne ki permission nahi hai');
      const newPrice = r2(Number(price[2]));
      return { success: true, action: 'PRICE_UPDATE', needsConfirm: true, message: `${p.name}: ₹${n(p.basePrice)} se ₹${newPrice} (GST alag) karna hai?`, data: { product: { id: p.id, name: p.name, basePrice: n(p.basePrice) }, newPrice } };
    }
    const qty = r3(Number(move![2])), add = /^(add|jodo|badhao)/i.test(move![1]);
    const left = await this.db.atomic(async tx => {
      const x = (await this.stock.lock(tx, me.shopId, [p.id])).get(p.id)!, why = { type: 'MANUAL_ADJUSTMENT', userId: me.id, reason: `Command: ${b.command}` };
      if (add) await this.stock.put(tx, x, qty, why); else await this.stock.take(tx, x, qty, { ...why, allowExpired: true });
      return n(x.stock);
    });
    return { success: true, action: add ? 'STOCK_ADD' : 'STOCK_REDUCE', message: `${p.name}: ${add ? '+' : '-'}${qty} ${p.unit}. Ab stock ${left}`, data: { product: p.name, stock: left } };
  }
  @Post('confirm-price') @HttpCode(200) @Perm('canEditRate') @Feature('canUseAI')
  async price(@MeParam() me: Me, @Body(new Zod(z.object({ productId: z.string(), newPrice: z.coerce.number().positive().max(1e9) }))) b: { productId: string; newPrice: number }) {
    const { count } = await this.db.product.updateMany({ where: { id: b.productId, adminId: me.shopId }, data: { basePrice: r2(b.newPrice) } });
    if (!count) throw new NotFoundException('Product nahi mila');
    return { success: true, message: `Naya price ₹${r2(b.newPrice)}` };
  }

  private sold(shopId: string, days: number) {
    return this.db.$queryRaw<{ productId: string; qty: unknown }[]>`SELECT i."productId", SUM((i.quantity - i."returnedQty") * i.factor) AS qty FROM "InvoiceItem" i JOIN "Invoice" v ON v.id = i."invoiceId" WHERE v."adminId" = ${shopId} AND v.date >= ${addDays(new Date(), -days)} GROUP BY 1`;
  }
  @Get('predictions') @Roles('ADMIN') @Feature('canUseAI')
  async predictions(@MeParam() me: Me) {
    const [sales, products] = await Promise.all([this.sold(me.shopId, 30), this.db.product.findMany({ where: { adminId: me.shopId, isActive: true } })]);
    const rows = products.flatMap(p => {
      const rate = n(sales.find(s => s.productId === p.id)?.qty) / 30;
      if (rate <= 0) return [];
      const days = Math.floor(n(p.stock) / rate);
      return [{ productId: p.id, productName: p.name, currentStock: n(p.stock), unit: p.unit, dailySalesRate: r2(rate), daysUntilEmpty: days, restockStatus: days <= 3 ? 'CRITICAL' : days <= 7 ? 'LOW' : 'OK', suggestedOrderQty: Math.max(suggestedQty(p), Math.ceil(rate * 15 - n(p.stock)), 0) }];
    }).sort((a, b) => a.daysUntilEmpty - b.daysUntilEmpty).slice(0, 50);
    const urgent = rows.filter(r => r.daysUntilEmpty <= 7);
    return { predictions: rows, message: rows.length ? undefined : 'Abhi 30 din me koi bikri nahi hai', aiInsight: rows.length ? (urgent.length ? `${urgent.length} item 7 din me khatam ho sakte hain: ${urgent.slice(0, 5).map(r => r.productName).join(', ')}.` : 'Agle 7 din tak kisi item ki kami nahi dikhti.') : null };
  }
  @Get('auto-marketing') @Roles('ADMIN') @Feature('canUseMarketing')
  async marketing(@MeParam() me: Me) {
    const [sales, products] = await Promise.all([this.sold(me.shopId, 60), this.db.product.findMany({ where: { adminId: me.shopId, isActive: true, stock: { gt: 0 }, createdAt: { lt: addDays(new Date(), -30) } } })]);
    const slow = products.filter(p => !sales.some(s => s.productId === p.id)).sort((a, b) => n(b.stock) * n(b.purchasePrice) - n(a.stock) * n(a.purchasePrice)).slice(0, 10);
    const campaigns = slow.map(p => {
      // Never below cost
      const room = n(p.basePrice) > 0 ? (n(p.basePrice) - n(p.purchasePrice)) / n(p.basePrice) * 100 : 0, suggestedDiscount = Math.max(0, Math.min(20, Math.floor(room / 2)));
      const price = Math.round(n(p.basePrice) * (1 + n(p.gstRate) / 100) * (1 - suggestedDiscount / 100));
      return { productId: p.id, productName: p.name, stock: n(p.stock), suggestedDiscount, waMessage: `🛍️ ${me.shop.firmName || 'Hamari dukaan'} par ${p.name}${suggestedDiscount ? ` ${suggestedDiscount}% OFF:` : ':'} sirf ₹${price}! Stock seemit hai.` };
    });
    return { campaigns, message: campaigns.length ? undefined : '60 din me har item bika hai, abhi campaign ki zarurat nahi' };
  }

  private async facts(me: Me) {
    const shop = { adminId: me.shopId }, [m0] = istMonth(thisMonth());
    const [today, month, due, low, out] = await Promise.all([
      this.db.invoice.aggregate({ where: { ...shop, date: { gte: istStart(istDate()) } }, _count: true, _sum: { grandTotal: true } }), this.db.invoice.aggregate({ where: { ...shop, date: { gte: m0 } }, _count: true, _sum: { grandTotal: true } }), this.db.invoice.aggregate({ where: { ...shop, dueAmount: { gt: 0 } }, _count: true, _sum: { dueAmount: true } }),
      this.db.product.findMany({ where: { ...shop, isActive: true, minQuantity: { gt: 0 }, stock: { lte: this.db.product.fields.minQuantity } }, orderBy: { stock: 'asc' }, take: 10 }), this.db.product.count({ where: { ...shop, isActive: true, stock: { lte: 0 } } }),
    ]);
    return { today: { bills: today._count, sales: n(today._sum.grandTotal) }, month: { bills: month._count, sales: n(month._sum.grandTotal) }, due: { bills: due._count, amount: n(due._sum.dueAmount) }, low: low.map(p => `${p.name} (${n(p.stock)} ${p.unit})`), out };
  }
  /** With the shop's Gemini key: a real assistant that is given the shop's numbers. Without it: answers about those numbers only. */
  @Post('chat') @HttpCode(200) @Roles('ADMIN') @Feature('canUseAI')
  async chat(@MeParam() me: Me, @Body(new Zod(z.object({ message: z.string().trim().min(1).max(2000), history: z.array(z.object({ role: z.string(), text: z.string().max(4000) })).max(10).default([]) }))) b: any) {
    const f = await this.facts(me), rs = (v: number) => `₹${v.toLocaleString('en-IN')}`;
    const key = decrypt((await this.notify.config(me.shopId))?.geminiApiKey);
    if (key) {
      const cfg = ((await this.db.platformSetting.findUnique({ where: { key: 'ai' } }))?.value ?? {}) as Record<string, string>;
      const system = `${cfg.AI_SYSTEM_PROMPT || 'You are a helpful assistant for an Indian shop using munshiPro. Answer in simple Hinglish, briefly.'}\n${cfg.AI_KNOWLEDGE_BASE || ''}\nTone: ${cfg.AI_TONE || 'friendly'}. Language: ${cfg.AI_LANGUAGE || 'hinglish'}.\nShop data right now (never invent numbers beyond this): ${JSON.stringify(f)}`;
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-flash-latest'}:generateContent`, {
          method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [...b.history.map((h: any) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text }] })), { role: 'user', parts: [{ text: b.message }] }], generationConfig: { maxOutputTokens: Number(cfg.AI_MAX_TOKENS) || 1000 } }),
        });
        const d: any = await r.json(), reply = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).filter(Boolean).join('');
        if (r.ok && reply) return { reply };
        this.log.warn(`Gemini ${r.status}: ${d?.error?.message ?? 'empty answer'}`);
      } catch (e: any) { this.log.warn(`Gemini: ${e.message}`); }
    }
    const q = b.message.toLowerCase();
    const reply = /udhaar|due|baaki|baki/.test(q) ? `Kul ${rs(f.due.amount)} udhaar baaki hai, ${f.due.bills} bill par. Poori list "Udhaar" page me hai.`
      : /stock|khatam|low|mangana|order/.test(q) ? (f.low.length ? `Ye item kam hain: ${f.low.join(', ')}. ${f.out} item bilkul khatam hain.` : `Koi item minimum se neeche nahi hai. ${f.out} item khatam hain.`)
      : /sale|bikri|bill|kamai|aaj|today|month|mahin/.test(q) ? `Aaj ${f.today.bills} bill, ${rs(f.today.sales)}. Is mahine ${f.month.bills} bill, ${rs(f.month.sales)}.`
      : 'Main abhi bikri, stock aur udhaar ke baare me bata sakta hoon. Baaki sawaalon ke liye Settings > Integrations me Gemini API key daalein.';
    return { reply };
  }
}
