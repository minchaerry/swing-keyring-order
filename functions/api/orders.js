// POST /api/orders — 새 공구 신청 접수
import { json, fail, readJson, cleanText } from '../_lib/http.js';
import { getSettings } from '../_lib/settings.js';
import { calcOrderAmounts, normalizePickupPlaces } from '../_lib/orders.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0/O, 1/I 제외

function makeOrderCode() {
  const random = crypto.getRandomValues(new Uint8Array(4));
  let tail = '';
  for (let i = 0; i < random.length; i++) {
    tail += CODE_ALPHABET[random[i] % CODE_ALPHABET.length];
  }
  return 'SW-' + tail;
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }

  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, 400);
  const body = parsed.data;

  let settings;
  try {
    settings = await getSettings(env);
  } catch (err) {
    return fail('공구 설정을 읽지 못했어요. 잠시 후 다시 시도해 주세요.', 500);
  }

  if (!settings.open) {
    return fail('지금은 공구 신청을 받지 않고 있어요.', 403, { code: 'closed' });
  }
  const deadlineMs = Date.parse(settings.deadline);
  if (Number.isFinite(deadlineMs) && Date.now() > deadlineMs) {
    return fail('공구 신청 마감 시간이 지났어요.', 403, { code: 'closed' });
  }

  const name = cleanText(body.name, 60);
  const phoneDigits = String(body.phone === undefined || body.phone === null ? '' : body.phone).replace(/\D/g, '');
  const qty = Number(body.qty);
  const deliveryType = body.deliveryType === 'direct' ? 'direct' : body.deliveryType === 'other' ? 'other' : null;
  let address = cleanText(body.address, 220);
  let pickupPlace = '';
  const depositorName = cleanText(body.depositorName, 60);
  const memo = cleanText(body.memo, 400);
  const privacyAgreed = body.privacyAgreed === true;

  if (name.length < 1 || name.length > 30) {
    return fail('닉네임을 1~30자로 입력해 주세요.', 400, { field: 'name' });
  }
  if (!/^01[016789]\d{7,8}$/.test(phoneDigits)) {
    return fail('연락처를 정확히 입력해 주세요. (예: 010-1234-5678)', 400, { field: 'phone' });
  }
  if (!Number.isInteger(qty) || qty < 1) {
    return fail('수량을 1개 이상 입력해 주세요.', 400, { field: 'qty' });
  }
  if (qty > settings.maxPerPerson) {
    return fail('한 사람당 최대 ' + settings.maxPerPerson + '개까지 신청할 수 있어요.', 400, { field: 'qty' });
  }
  if (!deliveryType) {
    return fail('수령 방법을 선택해 주세요.', 400, { field: 'deliveryType' });
  }
  if (deliveryType === 'direct') {
    // 직접 수령: 선릉 타임빠 / 서울 다른지역 중 1곳 이상 (둘 다 선택 가능)
    const normalized = normalizePickupPlaces(body.pickupPlaces);
    if (!normalized) {
      return fail(
        '직접 수령은 선릉 타임빠 또는 서울 다른지역 중 하나 이상 선택해 주세요.',
        400,
        { field: 'pickupPlaces' }
      );
    }
    pickupPlace = normalized;
    address = '';
  } else {
    pickupPlace = '';
    if (address.length < 5 || address.length > 200) {
      return fail('타지역 배송은 받을 주소를 5자 이상 200자 이하로 입력해 주세요.', 400, { field: 'address' });
    }
  }
  if (depositorName.length < 1 || depositorName.length > 30) {
    return fail('입금자명을 1~30자로 입력해 주세요.', 400, { field: 'depositorName' });
  }
  if (memo.length > 200) {
    return fail('메모는 200자까지 쓸 수 있어요.', 400, { field: 'memo' });
  }
  if (!privacyAgreed) {
    return fail('개인정보 수집·이용 동의가 필요해요.', 400, { field: 'privacyAgreed' });
  }

  // 금액은 클라이언트가 보낸 값이 아니라 서버 설정값으로만 계산합니다.
  // (클라이언트가 totalAmount · discountAmount · shippingFee 등을 보내도 무시)
  const amounts = calcOrderAmounts(qty, deliveryType, settings);
  const paidQty = amounts.paidQty;
  const freeQty = amounts.freeQty;
  const unitPrice = amounts.unitPrice;
  const itemTotal = amounts.itemTotal;
  const discountAmount = amounts.discountAmount;
  const shippingFee = amounts.shippingFee;
  const totalAmount = amounts.totalAmount;
  const phoneLast4 = phoneDigits.slice(-4);
  const nowIso = new Date().toISOString();

  let orderCode = null;
  for (let attempt = 0; attempt < 6 && !orderCode; attempt++) {
    const candidate = makeOrderCode();
    const existing = await env.DB.prepare('SELECT 1 AS found FROM orders WHERE order_code = ?').bind(candidate).first();
    if (existing) continue;
    try {
      await env.DB
        .prepare(
          'INSERT INTO orders (order_code, name, phone, phone_last4, qty, paid_qty, free_qty, unit_price, item_total, discount_amount, delivery_type, pickup_place, address, depositor_name, memo, shipping_fee, total_amount, status, created_at, updated_at) ' +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)"
        )
        .bind(
          candidate,
          name,
          phoneDigits,
          phoneLast4,
          qty,
          paidQty,
          freeQty,
          unitPrice,
          itemTotal,
          discountAmount,
          deliveryType,
          pickupPlace,
          address,
          depositorName,
          memo,
          shippingFee,
          totalAmount,
          nowIso,
          nowIso
        )
        .run();
      orderCode = candidate;
    } catch (err) {
      const message = String((err && err.message) || err);
      if (message.indexOf('UNIQUE') !== -1) continue;
      return fail('신청을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 500, { code: 'insert_failed' });
    }
  }
  if (!orderCode) {
    return fail('신청번호를 만들지 못했어요. 잠시 후 다시 시도해 주세요.', 500, { code: 'code_failed' });
  }

  return json(
    {
      ok: true,
      order: {
        orderCode: orderCode,
        name: name,
        qty: qty,
        paidQty: paidQty,
        freeQty: freeQty,
        unitPrice: unitPrice,
        itemTotal: itemTotal,
        discountAmount: discountAmount,
        deliveryType: deliveryType,
        pickupPlace: pickupPlace,
        shippingFee: shippingFee,
        totalAmount: totalAmount,
        status: 'pending',
        depositorName: depositorName,
        memo: memo,
        createdAt: nowIso,
      },
    },
    201
  );
}
