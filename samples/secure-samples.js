'use strict';

// 与 insecure-samples.js 对照的安全写法样例。
import crypto from 'node:crypto';

export function strongDigest(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function deriveKey(passphrase) {
  return crypto.scryptSync(passphrase, crypto.randomBytes(16), 64).toString('hex');
}

export function encrypt(key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update('secret data', 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('hex');
}

export function randomToken() {
  return crypto.randomUUID();
}

export function strongPbkdf2(passphrase) {
  return crypto.pbkdf2Sync(passphrase, crypto.randomBytes(16), 200000, 32, 'sha256').toString('hex');
}

export function verifyJwt(token, pem) {
  return jwtVerify(token, pem, { algorithms: ['RS256'] });
}

export function compareSecret(a, b) {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

export function secureRequest(url) {
  return httpsRequest({ url: url, rejectUnauthorized: true });
}

function jwtVerify() { return null; }
function httpsRequest() { return null; }
