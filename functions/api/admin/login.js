// POST /api/admin/login — 관리자 비밀번호 확인 후 HttpOnly 서명 쿠키 발급
import { json, fail, readJson } from '../../_lib/http.js';
import { safeEqual, createToken, buildAuthCookie } from '../../_lib/auth.js';

function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD) {
    return fail('서버에 ADMIN_PASSWORD 비밀키가 설정되지 않았어요. Cloudflare Pages 설정에서 추가해 주세요.', 500, {
      code: 'admin_password_missing',
    });
  }
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, 400);
  const password = String(parsed.data.password === undefined || parsed.data.password === null ? '' : parsed.data.password);
  if (password.length < 1) {
    return fail('비밀번호를 입력해 주세요.', 400, { field: 'password' });
  }

  const matched = await safeEqual(password, env.ADMIN_PASSWORD);
  if (!matched) {
    await sleep(400); // 아주 단순한 무차별 대입 지연
    return fail('비밀번호가 맞지 않아요.', 401, { field: 'password' });
  }

  const tokenInfo = await createToken(env);
  return json(
    { ok: true, expiresAt: new Date(tokenInfo.exp * 1000).toISOString() },
    200,
    { 'set-cookie': buildAuthCookie(tokenInfo.token, tokenInfo.maxAge) }
  );
}
