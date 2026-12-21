// PATCH /api/admin/orders/:id — 상태 변경 / 관리자 메모 저장
// DELETE /api/admin/orders/:id — 신청 삭제
import { json, fail, readJson } from '../../../_lib/http.js';
import { requireAdmin } from '../../../_lib/auth.js';
import { ORDER_COLUMNS, mapFullOrder } from '../../../_lib/orders.js';

const ALLOWED_STATUS = ['pending', 'paid', 'delivered', 'canceled'];

function parseId(params) {
  const raw = params && params.id;
  if (!/^\d+$/.test(String(raw || ''))) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }
  const admin = await requireAdmin(request, env);
  if (!admin) return fail('관리자 로그인이 필요해요.', 401, { code: 'unauthorized' });

  const id = parseId(params);
  if (!id) return fail('신청 번호가 올바르지 않아요.', 400);

  const parsed = await readJson(request);
  if (parsed.error) return fail(parsed.error, 400);
  const body = parsed.data;

  const sets = [];
  const binds = [];

  if (Object.prototype.hasOwnProperty.call(body, 'status')) {
    const status = String(body.status);
    if (ALLOWED_STATUS.indexOf(status) === -1) {
      return fail('상태 값은 pending / paid / delivered / canceled 중 하나여야 해요.', 400, { field: 'status' });
    }
    sets.push('status = ?');
    binds.push(status);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'adminNote')) {
    const note = body.adminNote === null || body.adminNote === undefined ? '' : String(body.adminNote).trim();
    if (note.length > 300) {
      return fail('관리자 메모는 300자까지 쓸 수 있어요.', 400, { field: 'adminNote' });
    }
    sets.push('admin_note = ?');
    binds.push(note);
  }
  if (sets.length === 0) {
    return fail('바꿀 내용이 없어요.', 400);
  }

  try {
    const existing = await env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first();
    if (!existing) return fail('신청 내역을 찾을 수 없어요.', 404, { code: 'not_found' });

    sets.push('updated_at = ?');
    binds.push(new Date().toISOString());

    const statement = env.DB.prepare('UPDATE orders SET ' + sets.join(', ') + ' WHERE id = ?');
    await statement.bind.apply(statement, binds.concat([id])).run();
    const row = await env.DB.prepare('SELECT ' + ORDER_COLUMNS + ' FROM orders WHERE id = ?').bind(id).first();
    return json({ ok: true, order: mapFullOrder(row) });
  } catch (err) {
    return fail('신청 내역을 수정하지 못했어요.', 500, { code: 'update_failed' });
  }
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB) {
    return fail('서버 설정 오류: D1 바인딩(DB)이 연결되지 않았어요.', 500, { code: 'db_not_bound' });
  }
  const admin = await requireAdmin(request, env);
  if (!admin) return fail('관리자 로그인이 필요해요.', 401, { code: 'unauthorized' });

  const id = parseId(params);
  if (!id) return fail('신청 번호가 올바르지 않아요.', 400);

  try {
    const existing = await env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first();
    if (!existing) return fail('신청 내역을 찾을 수 없어요.', 404, { code: 'not_found' });
    await env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(id).run();
    return json({ ok: true, id: id });
  } catch (err) {
    return fail('신청 내역을 삭제하지 못했어요.', 500, { code: 'delete_failed' });
  }
}
