// 공구 설정 기본값 · 읽기/쓰기 · 신청 수량 집계

export const DEFAULT_SETTINGS = {
  title: '나는 스윙댄스가 짱 조아 키링 공구',
  price: 6300,
  promo_buy_2_get_1: true,
  shipping_fee: 3000,
  free_shipping_threshold: 70000,
  deadline: '2027-01-06T23:59:00+09:00',
  minQty: 30,
  maxPerPerson: 20,
  bankName: '',
  bankAccount: '',
  bankHolder: '',
  pickupInfo: '선릉 타임빠 · 서울 다른지역 직접 수령 (시간은 마감 후 공지)',
  notice: '입금 확인은 보통 하루 안에 처리돼요. 수령 일정은 신청 마감 뒤 따로 공지할게요.',
  open: true,
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

function parseStored(value, fallback) {
  if (value === null || value === undefined) return fallback;
  try {
    const parsed = JSON.parse(value);
    if (parsed === null || parsed === undefined) return fallback;
    return parsed;
  } catch (e) {
    return value;
  }
}

function toBool(value, fallback) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

export function coerceSettings(raw) {
  const src = raw || {};
  const merged = {};
  SETTING_KEYS.forEach(function (key) {
    merged[key] = src[key] !== undefined && src[key] !== null ? src[key] : DEFAULT_SETTINGS[key];
  });
  // 이전 버전 설정 키(shippingFee) 호환
  if (
    (src.shipping_fee === undefined || src.shipping_fee === null) &&
    src.shippingFee !== undefined &&
    src.shippingFee !== null
  ) {
    merged.shipping_fee = src.shippingFee;
  }
  return {
    title: String(merged.title).slice(0, 80) || DEFAULT_SETTINGS.title,
    price: Math.max(0, Math.round(Number(merged.price) || 0)),
    promo_buy_2_get_1: toBool(merged.promo_buy_2_get_1, DEFAULT_SETTINGS.promo_buy_2_get_1),
    shipping_fee: Math.max(0, Math.round(Number(merged.shipping_fee) || 0)),
    free_shipping_threshold: Math.max(0, Math.round(Number(merged.free_shipping_threshold) || 0)),
    deadline: typeof merged.deadline === 'string' ? merged.deadline : DEFAULT_SETTINGS.deadline,
    minQty: Math.max(0, Math.round(Number(merged.minQty) || 0)),
    maxPerPerson: Math.min(100, Math.max(1, Math.round(Number(merged.maxPerPerson) || 1))),
    bankName: String(merged.bankName || '').slice(0, 40),
    bankAccount: String(merged.bankAccount || '').slice(0, 60),
    bankHolder: String(merged.bankHolder || '').slice(0, 40),
    pickupInfo: String(merged.pickupInfo || '').slice(0, 120),
    notice: String(merged.notice || '').slice(0, 500),
    open: toBool(merged.open, true),
  };
}

export async function getSettings(env) {
  const result = await env.DB.prepare('SELECT key, value FROM settings').all();
  const raw = {};
  const rows = (result && result.results) || [];
  rows.forEach(function (row) {
    raw[row.key] = parseStored(row.value, undefined);
  });
  return coerceSettings(raw);
}

export async function saveSettings(env, patch) {
  const nowIso = new Date().toISOString();
  const payload = Object.assign({}, patch, { updatedAt: nowIso });
  const statements = Object.keys(payload).map(function (key) {
    return env.DB
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .bind(key, JSON.stringify(payload[key]));
  });
  if (statements.length > 0) {
    await env.DB.batch(statements);
  }
  return getSettings(env);
}

export async function getStats(env) {
  const row = await env.DB
    .prepare(
      "SELECT COUNT(*) AS orderCount, COALESCE(SUM(qty), 0) AS totalQty, COALESCE(SUM(paid_qty), 0) AS paidQty, COALESCE(SUM(free_qty), 0) AS freeQty FROM orders WHERE status != 'canceled'"
    )
    .first();
  return {
    orderCount: row ? Number(row.orderCount) || 0 : 0,
    totalQty: row ? Number(row.totalQty) || 0 : 0,
    paidQty: row ? Number(row.paidQty) || 0 : 0,
    freeQty: row ? Number(row.freeQty) || 0 : 0,
  };
}
