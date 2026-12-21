// 주문 금액 계산 · 행 매핑 · KPI 계산 (관리자 API 공용)

export const ORDER_COLUMNS =
  'id, order_code, name, phone, phone_last4, qty, paid_qty, free_qty, unit_price, item_total, discount_amount, delivery_type, pickup_place, address, depositor_name, memo, shipping_fee, total_amount, status, admin_note, created_at, updated_at';

// 직접 수령 장소 (내부 토큰 → 저장·표시 이름)
export const PICKUP_PLACES = {
  seolleung: '선릉 타임빠',
  seoul: '서울 다른지역',
};
export const PICKUP_PLACE_ORDER = ['seolleung', 'seoul'];

// direct: 직접 수령 (선릉 타임빠 / 서울 다른지역 중 1곳 이상) · other: 타지역 배송
export const DELIVERY_TYPES = ['direct', 'other'];

// ['seolleung'] / ['seolleung','seoul'] → '선릉 타임빠' / '선릉 타임빠, 서울 다른지역'. 잘못된 값이면 null.
export function normalizePickupPlaces(input) {
  if (!Array.isArray(input) || input.length === 0) return null;
  const picked = [];
  for (let i = 0; i < input.length; i++) {
    const token = String(input[i] === null || input[i] === undefined ? '' : input[i])
      .trim()
      .toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(PICKUP_PLACES, token)) return null;
    if (picked.indexOf(token) === -1) picked.push(token);
  }
  if (picked.length === 0) return null;
  return PICKUP_PLACE_ORDER.filter(function (token) {
    return picked.indexOf(token) !== -1;
  })
    .map(function (token) {
      return PICKUP_PLACES[token];
    })
    .join(', ');
}

function promoOn(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

// 2+1 · 배송비 · 합계 금액 — 서버가 설정값으로만 계산합니다.
// · 2+1: 3개마다 1개 무료 → freeQty = floor(qty / 3), paidQty = qty - freeQty
// · 직접 수령(direct): 배송비 0원
// · 타지역 배송(other): 상품 금액(itemTotal)이 free_shipping_threshold 이상이면 무료, 아니면 shipping_fee
export function calcOrderAmounts(qty, deliveryType, settings) {
  const cfg = settings || {};
  const count = Math.max(0, Math.floor(Number(qty) || 0));
  const unitPrice = Math.max(0, Math.round(Number(cfg.price) || 0));
  const promo = promoOn(cfg.promo_buy_2_get_1);
  const freeQty = promo ? Math.floor(count / 3) : 0;
  const paidQty = count - freeQty;
  const itemTotal = paidQty * unitPrice;
  const discountAmount = freeQty * unitPrice;

  const fee = Math.max(0, Math.round(Number(cfg.shipping_fee) || 0));
  const threshold = Math.max(0, Math.round(Number(cfg.free_shipping_threshold) || 0));
  let shippingFee = 0;
  if (deliveryType === 'other' && fee > 0) {
    shippingFee = itemTotal >= threshold ? 0 : fee;
  }
  const totalAmount = itemTotal + shippingFee;

  return {
    qty: count,
    unitPrice: unitPrice,
    promoApplied: promo,
    paidQty: paidQty,
    freeQty: freeQty,
    itemTotal: itemTotal,
    discountAmount: discountAmount,
    shippingFee: shippingFee,
    totalAmount: totalAmount,
  };
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function mapFullOrder(row) {
  const qty = num(row.qty);
  const freeQty = num(row.free_qty);
  return {
    id: row.id,
    orderCode: row.order_code,
    name: row.name,
    phone: row.phone,
    phoneLast4: row.phone_last4,
    qty: qty,
    paidQty: row.paid_qty === undefined || row.paid_qty === null ? qty - freeQty : num(row.paid_qty),
    freeQty: freeQty,
    unitPrice: num(row.unit_price),
    itemTotal: num(row.item_total),
    discountAmount: num(row.discount_amount),
    deliveryType: row.delivery_type,
    pickupPlace: row.pickup_place || '',
    address: row.address || '',
    depositorName: row.depositor_name,
    memo: row.memo || '',
    shippingFee: num(row.shipping_fee),
    totalAmount: num(row.total_amount),
    status: row.status,
    adminNote: row.admin_note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function computeKpis(orders) {
  const kpis = {
    orderCount: 0,
    totalQty: 0, // 총 제작/필요 수량 (결제 + 증정)
    paidQty: 0, // 결제 수량
    freeQty: 0, // 2+1 증정 수량
    expectedRevenue: 0,
    discountTotal: 0,
    shippingTotal: 0,
    paidCount: 0,
    paidAmount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    deliveredCount: 0,
    canceledCount: 0,
  };
  orders.forEach(function (order) {
    const amount = num(order.totalAmount);
    if (order.status === 'canceled') {
      kpis.canceledCount += 1;
      return;
    }
    const qty = num(order.qty);
    const freeQty = num(order.freeQty);
    const paidQty =
      order.paidQty === undefined || order.paidQty === null ? qty - freeQty : num(order.paidQty);

    kpis.orderCount += 1;
    kpis.totalQty += qty;
    kpis.paidQty += paidQty;
    kpis.freeQty += freeQty;
    kpis.expectedRevenue += amount;
    kpis.discountTotal += num(order.discountAmount);
    kpis.shippingTotal += num(order.shippingFee);
    if (order.status === 'pending') {
      kpis.pendingCount += 1;
      kpis.pendingAmount += amount;
    } else {
      // paid, delivered → 입금 완료로 집계
      kpis.paidCount += 1;
      kpis.paidAmount += amount;
    }
    if (order.status === 'delivered') kpis.deliveredCount += 1;
  });
  return kpis;
}
