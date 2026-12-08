import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

export const maxPasswordBytes = 1024;
export const minNewPasswordCharacters = 15;
const derive = promisify(scrypt);
const parameters = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = /^scrypt\$1\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
const dummySalt = Buffer.alloc(16);
const dummyKey = Buffer.alloc(32);

export function isPasswordInput(password) {
  return typeof password === 'string' && password.length > 0
    && Buffer.byteLength(password, 'utf8') <= maxPasswordBytes;
}

export function isNewPassword(password) {
  return isPasswordInput(password) && [...password].length >= minNewPasswordCharacters;
}

export async function hashPassword(password) {
  if (!isPasswordInput(password)) throw new Error('Password length is invalid.');
  const salt = randomBytes(16);
  const key = await derive(password, salt, 32, parameters);
  return ['scrypt', 1, parameters.N, parameters.r, parameters.p, salt.toString('hex'), key.toString('hex')].join('$');
}

export async function verifyPassword(password, storedHash) {
  if (!isPasswordInput(password)) return false;
  const parsed = typeof storedHash === 'string' && storedHash.length <= 160
    ? format.exec(storedHash)
    : null;
  // Run the same bounded scrypt work for missing and malformed hashes.
  const salt = parsed ? Buffer.from(parsed[1], 'hex') : dummySalt;
  const expected = parsed ? Buffer.from(parsed[2], 'hex') : dummyKey;
  const key = await derive(password, salt, expected.length, parameters);
  const matches = timingSafeEqual(key, expected);
  return parsed !== null && parsed[0] === storedHash && matches;
}
