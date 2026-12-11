'use strict';

// 故意包含不安全用法的样例，仅用于测试与演示，请勿复制到生产代码。
import crypto from 'node:crypto';
import CryptoJS from 'crypto-js';

const API_KEY = 'sk-live-9f3a2b7c4d5e6f708192a3b4c5d6e7f8';
const JWT_SECRET = 'super-secret-value-2026';
const FIXED_IV = '0123456789abcdef';

export const PUBLIC_KEY_PEM = '-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAexampleexampleexample\n-----END PUBLIC KEY-----';

export function weakDigest(input) {
  return crypto.createHash('md5').update(input).digest('hex');
}

export function weakDigest2(input) {
  return CryptoJS.MD5(input).toString();
}

export function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

export function encryptWithEcb(key) {
  const cipher = crypto.createCipheriv('aes-128-ecb', key, null);
  return cipher.update('secret data', 'utf8', 'hex');
}

export function encryptWithStaticIv(key) {
  const cipher = crypto.createCipheriv('aes-256-gcm', key, FIXED_IV);
  return cipher.update('secret data', 'utf8', 'hex');
}

export function encryptWithoutAuth(key, iv) {
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  return cipher.update('secret data', 'utf8', 'hex');
}

export function decryptWithoutIv(key) {
  return crypto.createDecipheriv('aes-256-gcm', key);
}

export function legacyCipher(key, iv) {
  const cipher = crypto.createCipheriv('des-ede3-cbc', key, iv);
  return cipher.update('secret data', 'utf8', 'hex');
}

export function randomToken() {
  const token = Math.random().toString(36);
  return token;
}

export function randomSecret() {
  const secret = Math.random();
  return secret;
}

export function randomId() {
  const id = Math.random().toString(36);
  return id;
}

export function weakPbkdf2(password) {
  return crypto.pbkdf2Sync(password, 'static-salt-value', 1000, 32, 'sha256').toString('hex');
}

export function unsafeJwtOptions() {
  return { alg: 'none' };
}

export function verifyWithPublicKeyAsHmac(token) {
  return jwtVerify(token, PUBLIC_KEY_PEM, { algorithms: ['HS256'] });
}

export function comparePlaintext(password, inputPassword) {
  if (password === inputPassword) return true;
  return false;
}

export function insecureRequest(url) {
  return httpsRequest({ url: url, rejectUnauthorized: false });
}

function jwtVerify() { return null; }
function httpsRequest() { return null; }
