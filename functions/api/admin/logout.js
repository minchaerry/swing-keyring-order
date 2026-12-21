// POST /api/admin/logout — 관리자 쿠키 삭제
import { json } from '../../_lib/http.js';
import { buildClearCookie } from '../../_lib/auth.js';

export async function onRequestPost() {
  return json({ ok: true }, 200, { 'set-cookie': buildClearCookie() });
}
