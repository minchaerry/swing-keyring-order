// GET /api/admin/orders — 관리자용 전체 신청 내역 + KPI 요약
import { json, fail } from '../../../_lib/http.js';
import { requireAdmin } from '../../../_lib/auth.js';
import { ORDER_COLUMNS, mapFullOrder, computeKpis } from '../../../_lib/orders.js';

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }
  const admin = await requireAdmin(request, env);
  if (!admin) {
    return fail('관리자 로그인이 필요해요.', 401, { code: 'unauthorized' });
  }

  try {
    const query = await env.DB.prepare('SELECT ' + ORDER_COLUMNS + ' FROM orders ORDER BY created_at DESC, id DESC').all();
    const orders = ((query && query.results) || []).map(mapFullOrder);
    return json({ ok: true, orders: orders, kpis: computeKpis(orders), serverTime: new Date().toISOString() });
  } catch (err) {
    return fail('신청 내역을 불러오지 못했어요.', 500, { code: 'list_failed' });
  }
}
