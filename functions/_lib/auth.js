// 관리자 인증: 비밀번호 확인 + HMAC 서명 토큰(쿠키 또는 Bearer)

import { getCookie } from './http.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const COOKIE_NAME = 'sk_admin';
export const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12시간

function secretOf(env) {
  return env.TOKEN_SECRET || env.ADMIN_PASSWORD || '';
}

function b64urlFromBytes(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesFromB64url(text) {
  const normalized = String(text).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function sha256Bytes(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

// 길이가 달라도 항상 같은 시간이 걸리도록 해시값을 비교합니다.
export async function safeEqual(a, b) {
  const left = String(a === undefined || a === null ? '' : a);
  const right = String(b === undefined || b === null ? '' : b);
  const [ha, hb] = await Promise.all([sha256Bytes(left), sha256Bytes(right)]);
  let diff = ha.length ^ hb.length;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0 && left.length === right.length;
}

async function hmacSign(data, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return b64urlFromBytes(new Uint8Array(signature));
}

export async function createToken(env, ttlSeconds) {
  const secret = secretOf(env);
  const ttl = ttlSeconds || TOKEN_TTL_SECONDS;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = b64urlFromBytes(encoder.encode(JSON.stringify({ exp: exp, v: 1 })));
  const signature = await hmacSign(payload, secret);
  return { token: payload + '.' + signature, exp: exp, maxAge: ttl };
}

export async function verifyToken(env, token) {
  const secret = secretOf(env);
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = await hmacSign(parts[0], secret);
  const ok = await safeEqual(parts[1], expected);
  if (!ok) return null;
  try {
    const data = JSON.parse(decoder.decode(bytesFromB64url(parts[0])));
    if (!data || typeof data.exp !== 'number') return null;
    if (data.exp * 1000 <= Date.now()) return null;
    return data;
  } catch (e) {
    return null;
  }
}

export function readToken(request) {
  const cookieToken = getCookie(request, COOKIE_NAME);
  if (cookieToken) return cookieToken;
  const auth = request.headers.get('authorization') || '';
  if (auth.slice(0, 7).toLowerCase() === 'bearer ') return auth.slice(7).trim();
  return null;
}

export async function requireAdmin(request, env) {
  const token = readToken(request);
  if (!token) return null;
  return verifyToken(env, token);
}

export function buildAuthCookie(token, maxAge) {
  return COOKIE_NAME + '=' + encodeURIComponent(token) + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
}

export function buildClearCookie() {
  return COOKIE_NAME + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
}
