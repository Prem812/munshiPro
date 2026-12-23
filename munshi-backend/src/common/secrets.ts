import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const key = () => createHash('sha256').update(process.env.APP_SECRET!).digest();

/** Keys and mail passwords of a shop are kept encrypted in the database */
export const encrypt = (plain: string) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), body]).toString('base64')}`;
};
export const decrypt = (stored?: string | null): string | null => {
  if (!stored?.startsWith('v1:')) return null;
  try {
    const b = Buffer.from(stored.slice(3), 'base64');
    const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }   // APP_SECRET was changed: the shop has to enter the key again
};
export const MASK = '••••••••';

export const newOtp = () => String(randomInt(100000, 1000000));
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export const newPassword = (len = 10) => Array.from({ length: len }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const hmac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');
export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
