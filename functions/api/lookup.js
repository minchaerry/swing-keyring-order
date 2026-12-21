// POST /api/lookup — 닉네임 + 연락처 뒤 4자리로 본인 신청 내역 조회
// 개인정보 보호: 연락처 전체, 주소, 다른 사람의 정보는 돌려주지 않습니다.
import { json, fail, readJson, cleanText } from '../_lib/http.js';

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }
  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, 400);
  const body = parsed.data;

  const name = cleanText(body.name, 60);
  const last4Raw = String(body.phoneLast4 === undefined || body.phoneLast4 === null ? '' : body.phoneLast4).replace(/\D/g, '');

  if (name.length < 1 || name.length > 30) {
    return fail('닉네임을 입력해 주세요.', 400, { field: 'name' });
  }
  if (!/^\d{4}$/.test(last4Raw)) {
    return fail('연락처 뒷자리 4자리를 입력해 주세요.', 400, { field: 'phoneLast4' });
  }

  let results;
  try {
    const query = await env.DB
      .prepare(
        'SELECT order_code, name, qty, paid_qty, free_qty, unit_price, item_total, discount_amount, delivery_type, pickup_place, shipping_fee, total_amount, status, depositor_name, created_at, memo ' +
          'FROM orders WHERE phone_last4 = ? AND lower(trim(name)) = lower(?) ORDER BY created_at DESC, id DESC LIMIT 20'
      )
      .bind(last4Raw, name)
      .all();
    results = (query && query.results) || [];
  } catch (err) {
    return fail('신청 내역을 조회하지 못했어요. 잠시 후 다시 시도해 주세요.', 500);
  }

  const orders = results.map(function (row) {
    const qty = Number(row.qty) || 0;
    const freeQty = Number(row.free_qty) || 0;
    return {
      orderCode: row.order_code,
      name: row.name,
      qty: qty,
      paidQty: row.paid_qty === undefined || row.paid_qty === null ? qty - freeQty : Number(row.paid_qty) || 0,
      freeQty: freeQty,
      unitPrice: Number(row.unit_price) || 0,
      itemTotal: Number(row.item_total) || 0,
      discountAmount: Number(row.discount_amount) || 0,
      deliveryType: row.delivery_type,
      pickupPlace: row.pickup_place || '',
      shippingFee: Number(row.shipping_fee) || 0,
      totalAmount: Number(row.total_amount) || 0,
      status: row.status,
      depositorName: row.depositor_name,
      createdAt: row.created_at,
      memo: row.memo || '',
    };
  });

  return json({ ok: true, count: orders.length, orders: orders });
}
