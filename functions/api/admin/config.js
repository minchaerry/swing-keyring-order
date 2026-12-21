// PUT /api/admin/config — 공구 설정 변경 (관리자 전용)
import { json, fail, readJson } from '../../_lib/http.js';
import { requireAdmin } from '../../_lib/auth.js';
import { getSettings, saveSettings, coerceSettings, SETTING_KEYS, getStats } from '../../_lib/settings.js';

function validateSettings(raw) {
  const textFields = {
    title: 80,
    bankName: 40,
    bankAccount: 60,
    bankHolder: 40,
    pickupInfo: 120,
    notice: 500,
  };
  const patch = {};

  for (let i = 0; i < SETTING_KEYS.length; i++) {
    const key = SETTING_KEYS[i];
    if (!Object.prototype.hasOwnProperty.call(raw, key)) continue;
    const value = raw[key];

    if (key in textFields) {
      if (typeof value !== 'string' && typeof value !== 'number') {
        return { error: key + ' 값이 올바르지 않아요.', field: key };
      }
      const text = String(value).trim();
      if (text.length > textFields[key]) {
        return { error: '입력값이 너무 길어요. (' + key + ' 최대 ' + textFields[key] + '자)', field: key };
      }
      if (key === 'title' && text.length < 1) {
        return { error: '공구 제목을 입력해 주세요.', field: key };
      }
      patch[key] = text;
    } else if (key === 'price' || key === 'shipping_fee') {
      const num = Number(value);
      if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 1000000) {
        return { error: '가격·배송비는 0원 이상 1,000,000원 이하의 정수로 입력해 주세요.', field: key };
      }
      patch[key] = num;
    } else if (key === 'free_shipping_threshold') {
      const num = Number(value);
      if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 10000000) {
        return { error: '무료배송 기준 금액은 0원 이상 10,000,000원 이하의 정수로 입력해 주세요.', field: key };
      }
      patch[key] = num;
    } else if (key === 'promo_buy_2_get_1') {
      if (typeof value !== 'boolean') {
        return { error: '2+1 적용 값이 올바르지 않아요.', field: key };
      }
      patch[key] = value;
    } else if (key === 'minQty') {
      const num = Number(value);
      if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 100000) {
        return { error: '최소 수량은 0~100,000 사이의 정수로 입력해 주세요.', field: key };
      }
      patch[key] = num;
    } else if (key === 'maxPerPerson') {
      const num = Number(value);
      if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1 || num > 100) {
        return { error: '1인 최대 수량은 1~100 사이의 정수로 입력해 주세요.', field: key };
      }
      patch[key] = num;
    } else if (key === 'deadline') {
      if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
        return { error: '마감 일시를 올바르게 입력해 주세요.', field: key };
      }
      patch[key] = value;
    } else if (key === 'open') {
      if (typeof value !== 'boolean') {
        return { error: '진행 상태 값이 올바르지 않아요.', field: key };
      }
      patch[key] = value;
    }
  }

  if (Object.keys(patch).length === 0) return { error: '바꿀 설정이 없어요.' };
  return { patch: patch };
}

export async function onRequestPut({ request, env }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }
  const admin = await requireAdmin(request, env);
  if (!admin) return fail('관리자 로그인이 필요해요.', 401, { code: 'unauthorized' });

  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, 400);

  const checked = validateSettings(parsed.data);
  if (checked.error) return fail(checked.error, 400, { field: checked.field });

  try {
    const current = await getSettings(env);
    const next = coerceSettings(Object.assign({}, current, checked.patch));
    const saved = await saveSettings(env, next);
    const stats = await getStats(env);
    return json({
      ok: true,
      settings: saved,
      totalQty: stats.totalQty,
      paidQty: stats.paidQty,
      freeQty: stats.freeQty,
      orderCount: stats.orderCount,
    });
  } catch (err) {
    return fail('설정을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 500, { code: 'save_failed' });
  }
}
