// GET /api/config — 공개 공구 설정 + 누적 신청 수량
import { json, fail } from '../_lib/http.js';
import { getSettings, getStats } from '../_lib/settings.js';

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }
  try {
    const settings = await getSettings(env);
    const stats = await getStats(env);
    return json(Object.assign({ ok: true }, settings, {
      totalQty: stats.totalQty,
      paidQty: stats.paidQty,
      freeQty: stats.freeQty,
      orderCount: stats.orderCount,
      serverTime: new Date().toISOString(),
    }));
  } catch (err) {
    return fail('공구 정보를 불러오지 못했어요. schema.sql이 D1에 적용됐는지 확인해 주세요.', 500, { code: 'config_failed' });
  }
}
