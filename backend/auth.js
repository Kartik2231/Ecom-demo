import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const passwordKeyLength = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, passwordKeyLength);
  return `scrypt$${salt.toString('hex')}$${Buffer.from(key).toString('hex')}`;
}

export async function verifyPassword(password, passwordHash) {
  const [algorithm, saltHex, keyHex] = String(passwordHash || '').split('$');
  if (algorithm !== 'scrypt' || !/^[a-f\d]{32}$/i.test(saltHex || '') || !/^[a-f\d]{128}$/i.test(keyHex || '')) {
    return false;
  }

  const expectedKey = Buffer.from(keyHex, 'hex');
  const actualKey = Buffer.from(await scrypt(password, Buffer.from(saltHex, 'hex'), passwordKeyLength));
  return timingSafeEqual(actualKey, expectedKey);
}

export function createSessionToken() {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}
