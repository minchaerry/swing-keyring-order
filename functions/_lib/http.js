// 작은 HTTP 응답 도우미들 (Cloudflare Pages Functions 공통)

export function json(data, status, headers) {
  const base = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  };
  const merged = Object.assign(base, headers || {});
  return new Response(JSON.stringify(data), { status: status || 200, headers: merged });
}

export function fail(error, status, extra) {
  const body = Object.assign({ ok: false, error: error }, extra || {});
  return json(body, status || 400);
}

// 본문 JSON을 안전하게 읽습니다. 20KB 넘는 요청은 거절합니다.
export async function readJson(request) {
  let text;
  try {
    text = await request.text();
  } catch (e) {
    return { error: '요청을 읽지 못했어요.' };
  }
  if (!text) return { data: {} };
  if (text.length > 20000) return { error: '요청 내용이 너무 길어요.' };
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: '요청 형식이 올바르지 않아요.' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: '요청 형식이 올바르지 않아요.' };
  }
  return { data: data };
}

export function getCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  const parts = header.split(';');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i].trim();
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq) === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1));
      } catch (e) {
        return part.slice(eq + 1);
      }
    }
  }
  return null;
}

export function cleanText(value, max) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max);
}
