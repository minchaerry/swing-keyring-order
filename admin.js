// 관리자 페이지 로직 (로그인 · 주문 관리 · 공구 설정 · CSV 내보내기)
(function () {
  'use strict';

  var C = window.SwingCommon;
  var D = window.SwingDemo;
  var DEMO_SESSION_KEY = 'swing-keyring-demo-admin';

  var state = {
    mode: 'live',
    authed: false,
    orders: [],
    kpis: null,
    settings: null,
    filter: 'all',
    query: '',
    noteDrafts: {},
    busyIds: {},
    tab: 'orders',
  };

  var savingSettings = false;
  var loggingIn = false;
  var els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function cacheEls() {
    [
      'previewBadge', 'loadError', 'loadErrorText', 'retryLoadBtn',
      'loginView', 'loginForm', 'passwordInput', 'passwordError', 'loginBtn', 'loginHint',
      'adminView', 'adminTitle', 'refreshBtn', 'logoutBtn',
      'adminTabOrders', 'adminTabSettings', 'ordersPanel', 'settingsPanel',
      'kpiTotalQty', 'kpiTotalQtySub', 'kpiOrderCount', 'kpiOrderCountSub',
      'kpiRevenue', 'kpiRevenueSub', 'kpiPaid', 'kpiPaidSub', 'kpiPending', 'kpiPendingSub',
      'filterChips', 'countAll', 'countPending', 'countPaid', 'countDelivered', 'countCanceled',
      'searchInput', 'csvBtn', 'listSummary', 'ordersList',
      'settingsForm', 'sTitle', 'sPromo', 'sPromoLabel', 'sPromoDesc', 'sPrice', 'sShippingFee', 'sFreeThreshold',
      'sMinQty', 'sMaxPerPerson', 'sDeadline', 'sPickupInfo', 'sNotice', 'sBankName', 'sBankHolder', 'sBankAccount',
      'sOpen', 'sOpenLabel', 'sOpenDesc', 'saveSettingsBtn', 'resetSettingsBtn',
    ].forEach(function (id) {
      els[id] = $(id);
    });
  }

  /* ---------- 네트워크 ---------- */

  function apiFetch(path, options) {
    var opts = Object.assign({ cache: 'no-store', credentials: 'same-origin' }, options || {});
    if (opts.body && typeof opts.body !== 'string') {
      opts.headers = Object.assign({ 'content-type': 'application/json' }, opts.headers || {});
      opts.body = JSON.stringify(opts.body);
    }
    return fetch(path, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch (e) {
          data = null;
        }
        if (!res.ok || !data) {
          var err = new Error((data && data.error) || '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
          err.status = res.status;
          err.field = data && data.field;
          err.code = data && data.code;
          throw err;
        }
        return data;
      });
    });
  }

  function detectMode() {
    if (!C.isLocal()) return Promise.resolve('live');
    return fetch('api/config', { cache: 'no-store' })
      .then(function (res) {
        return res.text().then(function (text) {
          if (res.ok) {
            try {
              JSON.parse(text);
              return 'live';
            } catch (e) {
              return 'demo';
            }
          }
          return 'demo';
        });
      })
      .catch(function () {
        return 'demo';
      });
  }

  /* ---------- 날짜 입력 변환 (한국 시간 고정) ---------- */

  function pad2(value) {
    var s = String(value).replace(/\D/g, '');
    return s.length === 1 ? '0' + s : s.slice(-2);
  }

  function isoToKstInput(iso) {
    var ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    var fmt = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    var map = {};
    fmt.formatToParts(new Date(ms)).forEach(function (part) {
      map[part.type] = part.value;
    });
    return (
      String(map.year).replace(/\D/g, '') +
      '-' +
      pad2(map.month) +
      '-' +
      pad2(map.day) +
      'T' +
      pad2(map.hour) +
      ':' +
      pad2(map.minute)
    );
  }

  function kstInputToIso(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value || ''))) return '';
    var iso = value + ':00+09:00';
    return Number.isFinite(Date.parse(iso)) ? iso : '';
  }

  /* ---------- 화면 전환 ---------- */

  function showLoadError(message) {
    els.loadErrorText.textContent = message || '';
    els.loadError.hidden = false;
  }

  function hideLoadError() {
    els.loadError.hidden = true;
  }

  function clearPasswordError() {
    els.passwordError.textContent = '';
    els.passwordError.hidden = true;
    var wrap = document.querySelector('#loginForm [data-field="password"]');
    if (wrap) wrap.classList.remove('has-error');
  }

  function showPasswordError(message) {
    els.passwordError.textContent = message;
    els.passwordError.hidden = false;
    var wrap = document.querySelector('#loginForm [data-field="password"]');
    if (wrap) wrap.classList.add('has-error');
  }

  function showLogin() {
    state.authed = false;
    els.adminView.hidden = true;
    els.loginView.hidden = false;
    hideLoadError();
    window.scrollTo(0, 0);
  }

  function enterDashboard() {
    els.loginView.hidden = true;
    els.adminView.hidden = false;
    switchAdminTab('orders');
    loadAll();
    window.scrollTo(0, 0);
  }

  /* ---------- 데이터 불러오기 ---------- */

  function loadAll(options) {
    var opts = options || {};
    els.refreshBtn.disabled = true;
    els.refreshBtn.textContent = '불러오는 중...';

    var ordersReq = state.mode === 'demo' ? D.listOrders() : apiFetch('/api/admin/orders');
    var configReq = state.mode === 'demo' ? D.getConfig() : apiFetch('/api/config');

    return Promise.all([ordersReq, configReq])
      .then(function (results) {
        state.noteDrafts = {};
        applyOrdersData(results[0]);
        state.settings = results[1];
        fillSettingsForm(results[1]);
        renderAll();
        hideLoadError();
        if (opts.toast) C.toast('최신 내용으로 새로 불러왔어요.');
      })
      .catch(function (err) {
        if (err && err.status === 401) {
          showLogin();
          C.toast('로그인이 만료됐어요. 다시 로그인해 주세요.');
        } else {
          showLoadError((err && err.message) || '신청 내역을 불러오지 못했어요.');
        }
      })
      .then(function () {
        els.refreshBtn.disabled = false;
        els.refreshBtn.textContent = '새로고침';
      });
  }

  function applyOrdersData(data) {
    state.orders = (data && data.orders) || [];
    state.kpis = (data && data.kpis) || C.computeKpis(state.orders);
  }

  function findOrder(id) {
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].id === Number(id)) return state.orders[i];
    }
    return null;
  }

  function replaceOrder(updated) {
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].id === updated.id) {
        state.orders[i] = updated;
        break;
      }
    }
    state.kpis = C.computeKpis(state.orders);
  }

  /* ---------- 렌더 ---------- */

  function renderAll() {
    renderKpis();
    renderChipCounts();
    renderOrders();
  }

  function renderKpis() {
    var k = state.kpis || C.computeKpis(state.orders);

    // 총 제작/필요 수량 (발주 수량): 총 N개 + 결제/증정 내역
    els.kpiTotalQty.innerHTML = '총 ' + k.totalQty + '<small>개</small>';
    els.kpiTotalQtySub.textContent = '결제 ' + k.paidQty + '개 · 2+1 증정 ' + k.freeQty + '개';

    els.kpiOrderCount.innerHTML = k.orderCount + '<small>건</small>';
    els.kpiOrderCountSub.textContent = k.canceledCount > 0 ? '취소 ' + k.canceledCount + '건 제외' : '취소 제외';

    els.kpiRevenue.textContent = C.won(k.expectedRevenue);
    els.kpiRevenueSub.textContent = '입금 완료 + 대기 합계';

    els.kpiPaid.innerHTML = k.paidCount + '<small>건</small>';
    els.kpiPaidSub.textContent = C.won(k.paidAmount);

    els.kpiPending.innerHTML = k.pendingCount + '<small>건</small>';
    els.kpiPendingSub.textContent = C.won(k.pendingAmount);
  }

  function countByStatus(status) {
    var count = 0;
    state.orders.forEach(function (order) {
      if (order.status === status) count += 1;
    });
    return count;
  }

  function renderChipCounts() {
    els.countAll.textContent = String(state.orders.length);
    els.countPending.textContent = String(countByStatus('pending'));
    els.countPaid.textContent = String(countByStatus('paid'));
    els.countDelivered.textContent = String(countByStatus('delivered'));
    els.countCanceled.textContent = String(countByStatus('canceled'));

    var chips = els.filterChips.querySelectorAll('.chip');
    Array.prototype.forEach.call(chips, function (chip) {
      var active = chip.getAttribute('data-filter') === state.filter;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function filteredOrders() {
    var query = state.query.trim().toLowerCase();
    return state.orders.filter(function (order) {
      if (state.filter !== 'all' && order.status !== state.filter) return false;
      if (!query) return true;
      var haystack = [
        order.orderCode,
        order.name,
        order.phone,
        order.phoneLast4,
        order.depositorName,
        order.memo,
        order.adminNote,
        order.address,
        order.pickupPlace,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
  }

  var FILTER_LABELS = {
    all: '전체',
    pending: '입금 대기',
    paid: '입금 확인',
    delivered: '수령 완료',
    canceled: '취소',
  };

  function orderMoneyText(order) {
    var q = C.quantityBreakdown(order);
    var unitPrice = Number(order.unitPrice) || 0;
    var itemTotal = Number(order.itemTotal) || 0;
    var parts = ['결제 ' + q.paidQty + '개 × ' + C.won(unitPrice) + ' = ' + C.won(itemTotal)];
    if (q.freeQty > 0) {
      parts.push('2+1 증정 ' + q.freeQty + '개 무료 (-' + C.won(order.discountAmount || 0) + ')');
    }
    if (Number(order.shippingFee) > 0) parts.push('배송비 ' + C.won(order.shippingFee));
    else if (order.deliveryType === 'other') parts.push('배송비 무료');
    return parts.join(' · ');
  }

  function orderCardHtml(order) {
    var meta = C.STATUS_META[order.status] || C.STATUS_META.pending;
    var busy = !!state.busyIds[order.id];
    var hasDraft = Object.prototype.hasOwnProperty.call(state.noteDrafts, order.id);
    var noteValue = hasDraft ? state.noteDrafts[order.id] : order.adminNote || '';
    var noteUnchanged = noteValue.trim() === (order.adminNote || '');
    var depositorDiff = order.depositorName !== order.name;
    var q = C.quantityBreakdown(order);
    var isOther = order.deliveryType === 'other';

    function statusButton(status, label, extraClass) {
      var current = order.status === status;
      return (
        '<button type="button" class="status-btn ' +
        extraClass +
        (current ? ' is-current' : '') +
        (busy && !current ? ' is-busy' : '') +
        '" data-action="status" data-id="' +
        order.id +
        '" data-status="' +
        status +
        '"' +
        (current || busy ? ' disabled' : '') +
        '>' +
        (current ? '✓ ' : '') +
        label +
        '</button>'
      );
    }

    var html =
      '<article class="admin-order" data-id="' +
      order.id +
      '">' +
      '<div class="ao-top">' +
      '<div class="ao-id">' +
      '<span class="order-code">' +
      C.escapeHtml(order.orderCode) +
      '</span>' +
      '<span class="ao-time">신청 ' +
      C.escapeHtml(C.formatDateTime(order.createdAt)) +
      '</span>' +
      '</div>' +
      '<span class="status-badge ' +
      meta.className +
      '">' +
      C.escapeHtml(meta.label) +
      '</span>' +
      '</div>' +
      '<div class="ao-person">' +
      '<strong class="ao-name">' +
      C.escapeHtml(order.name) +
      '</strong>' +
      '<a class="ao-phone" href="tel:' +
      C.escapeHtml(order.phone) +
      '">' +
      C.escapeHtml(C.formatPhone(order.phone)) +
      '</a>' +
      '</div>' +
      '<div class="ao-tags">' +
      '<span class="ao-tag is-qty">총 ' +
      C.escapeHtml(q.qty) +
      '개</span>' +
      (q.freeQty > 0
        ? '<span class="ao-tag is-free">결제 ' + C.escapeHtml(q.paidQty) + '개 + 증정 ' + C.escapeHtml(q.freeQty) + '개</span>'
        : '') +
      '<span class="ao-tag ' +
      (isOther ? 'is-other' : 'is-direct') +
      '">' +
      C.deliveryLabel(order.deliveryType) +
      '</span>' +
      (!isOther && order.pickupPlace
        ? '<span class="ao-tag is-place">' + C.escapeHtml(order.pickupPlace) + '</span>'
        : '') +
      '<span class="ao-tag is-total">' +
      C.escapeHtml(C.won(order.totalAmount)) +
      '</span>' +
      '</div>' +
      '<dl class="ao-info">' +
      '<div><dt>입금자명</dt><dd>' +
      C.escapeHtml(order.depositorName || '-') +
      (depositorDiff ? ' <em>신청자와 다름</em>' : '') +
      '</dd></div>' +
      '<div><dt>금액</dt><dd>' +
      C.escapeHtml(orderMoneyText(order)) +
      '</dd></div>';

    if (isOther && order.address) {
      html +=
        '<div><dt>배송 주소</dt><dd>' +
        C.escapeHtml(order.address) +
        ' <button type="button" class="btn-inline" data-action="copy-address" data-id="' +
        order.id +
        '">복사</button></dd></div>';
    }

    html += '</dl>';

    if (order.memo) {
      html += '<p class="ao-memo"><span>메모</span>' + C.escapeHtml(order.memo) + '</p>';
    }

    html +=
      '<div class="ao-actions">' +
      statusButton('paid', '입금 확인', 'is-paid') +
      statusButton('delivered', '수령 완료', 'is-delivered') +
      statusButton('pending', '대기로 되돌리기', 'is-pending') +
      statusButton('canceled', '취소', 'is-canceled') +
      '</div>' +
      '<div class="ao-note">' +
      '<label for="note-' +
      order.id +
      '">관리자 메모</label>' +
      '<div class="ao-note-row">' +
      '<input id="note-' +
      order.id +
      '" type="text" maxlength="300" data-note-id="' +
      order.id +
      '" placeholder="예: 입금 확인 문자 보냄" value="' +
      C.escapeHtml(noteValue) +
      '" />' +
      '<button type="button" class="btn btn-ghost btn-small" data-action="save-note" data-id="' +
      order.id +
      '"' +
      (noteUnchanged ? ' disabled' : '') +
      '>메모 저장</button>' +
      '</div>' +
      '</div>' +
      '<div class="ao-foot">' +
      '<span class="ao-updated">수정 ' +
      C.escapeHtml(C.formatDateTime(order.updatedAt || order.createdAt)) +
      '</span>' +
      '<button type="button" class="btn-link-danger" data-action="delete" data-id="' +
      order.id +
      '">삭제</button>' +
      '</div>' +
      '</article>';

    return html;
  }

  function renderOrders() {
    var list = filteredOrders();

    if (!state.orders.length) {
      els.listSummary.textContent = '아직 신청이 없어요.';
      els.ordersList.innerHTML =
        '<div class="empty-orders"><strong>아직 신청 내역이 없어요</strong>신청이 들어오면 여기에 바로 표시돼요.</div>';
      return;
    }

    var summary = FILTER_LABELS[state.filter] + ' 신청 ' + list.length + '건';
    if (state.query.trim()) summary += ' · 검색어 “' + state.query.trim() + '”';
    summary += ' · 최신 신청이 위에 있어요';
    els.listSummary.textContent = summary;

    if (!list.length) {
      els.ordersList.innerHTML =
        '<div class="empty-orders"><strong>조건에 맞는 신청이 없어요</strong>다른 상태 필터를 고르거나 검색어를 지워 보세요.</div>';
      return;
    }

    els.ordersList.innerHTML = list.map(orderCardHtml).join('');
  }

  /* ---------- 주문 상태 변경 · 메모 · 삭제 ---------- */

  function handleActionError(err) {
    if (err && err.status === 401) {
      showLogin();
      C.toast('로그인이 만료됐어요. 다시 로그인해 주세요.');
      return;
    }
    C.toast((err && err.message) || '처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  function changeStatus(id, status) {
    if (state.busyIds[id]) return;
    var order = findOrder(id);
    if (!order || order.status === status) return;
    var meta = C.STATUS_META[status] || { label: status };

    state.busyIds[id] = true;
    renderOrders();

    var request =
      state.mode === 'demo'
        ? D.updateOrder(id, { status: status })
        : apiFetch('/api/admin/orders/' + id, { method: 'PATCH', body: { status: status } });

    request
      .then(function (res) {
        replaceOrder(res.order);
        delete state.busyIds[id];
        renderAll();
        C.toast(res.order.orderCode + ' → ' + meta.label);
      })
      .catch(function (err) {
        delete state.busyIds[id];
        renderOrders();
        handleActionError(err);
      });
  }

  function saveNote(id) {
    var order = findOrder(id);
    if (!order) return;
    var input = els.ordersList.querySelector('input[data-note-id="' + id + '"]');
    var value = input ? input.value.trim() : '';
    if (value.length > 300) {
      C.toast('관리자 메모는 300자까지 쓸 수 있어요.');
      return;
    }
    if (value === (order.adminNote || '')) return;

    var btn = els.ordersList.querySelector('button[data-action="save-note"][data-id="' + id + '"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '저장 중...';
    }

    var request =
      state.mode === 'demo'
        ? D.updateOrder(id, { adminNote: value })
        : apiFetch('/api/admin/orders/' + id, { method: 'PATCH', body: { adminNote: value } });

    request
      .then(function (res) {
        replaceOrder(res.order);
        delete state.noteDrafts[id];
        renderAll();
        C.toast('관리자 메모를 저장했어요.');
      })
      .catch(function (err) {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '메모 저장';
        }
        handleActionError(err);
      });
  }

  function removeOrder(id) {
    var order = findOrder(id);
    if (!order) return;
    var ok = window.confirm(
      '신청 ' + order.orderCode + ' (' + order.name + ')을(를) 삭제할까요?\n삭제한 내역은 되돌릴 수 없어요.'
    );
    if (!ok) return;

    state.busyIds[id] = true;
    var request = state.mode === 'demo' ? D.deleteOrder(id) : apiFetch('/api/admin/orders/' + id, { method: 'DELETE' });

    request
      .then(function () {
        state.orders = state.orders.filter(function (row) {
          return row.id !== Number(id);
        });
        delete state.busyIds[id];
        delete state.noteDrafts[id];
        state.kpis = C.computeKpis(state.orders);
        renderAll();
        C.toast('신청을 삭제했어요.');
      })
      .catch(function (err) {
        delete state.busyIds[id];
        renderOrders();
        handleActionError(err);
      });
  }

  function copyAddress(id) {
    var order = findOrder(id);
    if (!order || !order.address) return;
    C.copyText(order.address).then(function (ok) {
      C.toast(ok ? '배송 주소를 복사했어요.' : '복사가 안 됐어요. 주소를 길게 눌러 복사해 주세요.');
    });
  }

  /* ---------- CSV 내보내기 ---------- */

  function csvEscape(value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function buildCsv(list) {
    var header = [
      '신청번호',
      '닉네임',
      '연락처',
      '총수량(제작)',
      '결제수량',
      '증정수량(2+1)',
      '수령방법',
      '수령장소',
      '주소',
      '입금자명',
      '단가',
      '상품금액',
      '2+1할인금액',
      '배송비',
      '합계금액',
      '상태',
      '메모',
      '관리자메모',
      '신청일시',
    ];
    var rows = list.map(function (order) {
      var meta = C.STATUS_META[order.status] || { label: order.status };
      var q = C.quantityBreakdown(order);
      return [
        order.orderCode,
        order.name,
        C.formatPhone(order.phone),
        q.qty,
        q.paidQty,
        q.freeQty,
        C.deliveryLabel(order.deliveryType),
        order.pickupPlace || '',
        order.address || '',
        order.depositorName,
        order.unitPrice,
        order.itemTotal,
        order.discountAmount,
        order.shippingFee,
        order.totalAmount,
        meta.label,
        order.memo || '',
        order.adminNote || '',
        C.formatDateTime(order.createdAt, true),
      ];
    });
    var lines = [header].concat(rows).map(function (row) {
      return row.map(csvEscape).join(',');
    });
    // UTF-8 BOM을 붙여야 Excel에서 한글이 깨지지 않아요.
    return '\uFEFF' + lines.join('\r\n');
  }

  function buildCsvFilename() {
    var dateStr = C.formatDateOnly(new Date().toISOString()).replace(/\./g, '-');
    var suffix = state.filter === 'all' ? '' : '_' + state.filter;
    return '스윙키링공구_신청내역_' + dateStr + suffix + '.csv';
  }

  function downloadCsv() {
    var list = filteredOrders();
    if (!list.length) {
      C.toast('내려받을 신청 내역이 없어요.');
      return;
    }
    var csv = buildCsv(list);
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = buildCsvFilename();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1500);
    C.toast(list.length + '건을 CSV로 내려받았어요.');
  }

  /* ---------- 공구 설정 ---------- */

  function fillSettingsForm(settings) {
    if (!settings) return;
    els.sTitle.value = settings.title || '';
    els.sPromo.checked = settings.promo_buy_2_get_1 === true;
    els.sPrice.value = settings.price !== undefined && settings.price !== null ? String(settings.price) : '';
    els.sShippingFee.value =
      settings.shipping_fee !== undefined && settings.shipping_fee !== null ? String(settings.shipping_fee) : '';
    els.sFreeThreshold.value =
      settings.free_shipping_threshold !== undefined && settings.free_shipping_threshold !== null
        ? String(settings.free_shipping_threshold)
        : '';
    els.sMinQty.value = settings.minQty !== undefined && settings.minQty !== null ? String(settings.minQty) : '';
    els.sMaxPerPerson.value =
      settings.maxPerPerson !== undefined && settings.maxPerPerson !== null ? String(settings.maxPerPerson) : '';
    els.sDeadline.value = isoToKstInput(settings.deadline);
    els.sPickupInfo.value = settings.pickupInfo || '';
    els.sNotice.value = settings.notice || '';
    els.sBankName.value = settings.bankName || '';
    els.sBankAccount.value = settings.bankAccount || '';
    els.sBankHolder.value = settings.bankHolder || '';
    els.sOpen.checked = settings.open === true;
    updatePromoLabel();
    updateOpenLabel();
  }

  function updatePromoLabel() {
    if (els.sPromo.checked) {
      els.sPromoLabel.textContent = '2+1 적용';
      els.sPromoDesc.textContent = '3개 신청마다 1개 무료 (결제 2개 + 증정 1개)';
    } else {
      els.sPromoLabel.textContent = '2+1 미적용';
      els.sPromoDesc.textContent = '수량 × 가격 그대로 결제 (증정 없음)';
    }
  }

  function updateOpenLabel() {
    if (els.sOpen.checked) {
      els.sOpenLabel.textContent = '진행중';
      els.sOpenDesc.textContent = '공구 신청을 받고 있어요.';
    } else {
      els.sOpenLabel.textContent = '마감 (신청 닫기)';
      els.sOpenDesc.textContent = '공구 페이지에서 신청 폼이 닫혀요.';
    }
  }

  function isNonNegativeInt(value) {
    return /^\d+$/.test(String(value).trim());
  }

  function saveSettings(event) {
    if (event) event.preventDefault();
    if (savingSettings) return;

    var title = els.sTitle.value.trim();
    var priceRaw = els.sPrice.value.trim();
    var shippingRaw = els.sShippingFee.value.trim();
    var thresholdRaw = els.sFreeThreshold.value.trim();
    var minQtyRaw = els.sMinQty.value.trim();
    var maxRaw = els.sMaxPerPerson.value.trim();
    var deadlineIso = kstInputToIso(els.sDeadline.value);

    if (!title) {
      C.toast('공구 제목을 입력해 주세요.');
      els.sTitle.focus();
      return;
    }
    if (!isNonNegativeInt(priceRaw) || Number(priceRaw) > 1000000) {
      C.toast('가격은 0원 이상 1,000,000원 이하의 정수로 입력해 주세요.');
      els.sPrice.focus();
      return;
    }
    if (!isNonNegativeInt(shippingRaw) || Number(shippingRaw) > 1000000) {
      C.toast('배송비는 0원 이상 1,000,000원 이하의 정수로 입력해 주세요.');
      els.sShippingFee.focus();
      return;
    }
    if (!isNonNegativeInt(thresholdRaw) || Number(thresholdRaw) > 10000000) {
      C.toast('무료배송 기준 금액은 0원 이상 10,000,000원 이하의 정수로 입력해 주세요.');
      els.sFreeThreshold.focus();
      return;
    }
    if (!isNonNegativeInt(minQtyRaw) || Number(minQtyRaw) > 100000) {
      C.toast('최소 수량은 0~100,000 사이의 정수로 입력해 주세요.');
      els.sMinQty.focus();
      return;
    }
    if (!isNonNegativeInt(maxRaw) || Number(maxRaw) < 1 || Number(maxRaw) > 100) {
      C.toast('1인 최대 수량은 1~100 사이의 정수로 입력해 주세요.');
      els.sMaxPerPerson.focus();
      return;
    }
    if (!deadlineIso) {
      C.toast('신청 마감 일시를 입력해 주세요.');
      els.sDeadline.focus();
      return;
    }

    var payload = {
      title: title,
      price: Number(priceRaw),
      promo_buy_2_get_1: els.sPromo.checked,
      shipping_fee: Number(shippingRaw),
      free_shipping_threshold: Number(thresholdRaw),
      deadline: deadlineIso,
      minQty: Number(minQtyRaw),
      maxPerPerson: Number(maxRaw),
      bankName: els.sBankName.value.trim(),
      bankAccount: els.sBankAccount.value.trim(),
      bankHolder: els.sBankHolder.value.trim(),
      pickupInfo: els.sPickupInfo.value.trim(),
      notice: els.sNotice.value.trim(),
      open: els.sOpen.checked,
    };

    savingSettings = true;
    els.saveSettingsBtn.disabled = true;
    els.saveSettingsBtn.textContent = '저장 중...';

    var request =
      state.mode === 'demo'
        ? D.saveSettings(payload)
        : apiFetch('/api/admin/config', { method: 'PUT', body: payload });

    request
      .then(function (res) {
        state.settings = res.settings || Object.assign({}, state.settings, payload);
        fillSettingsForm(state.settings);
        C.toast('공구 설정을 저장했어요. 공구 페이지에 바로 반영돼요.');
      })
      .catch(function (err) {
        handleActionError(err);
      })
      .then(function () {
        savingSettings = false;
        els.saveSettingsBtn.disabled = false;
        els.saveSettingsBtn.textContent = '설정 저장';
      });
  }

  /* ---------- 탭 ---------- */

  function switchAdminTab(name) {
    state.tab = name === 'settings' ? 'settings' : 'orders';
    var isOrders = state.tab === 'orders';

    els.adminTabOrders.classList.toggle('is-active', isOrders);
    els.adminTabSettings.classList.toggle('is-active', !isOrders);
    els.adminTabOrders.setAttribute('aria-selected', isOrders ? 'true' : 'false');
    els.adminTabSettings.setAttribute('aria-selected', isOrders ? 'false' : 'true');
    els.adminTabOrders.setAttribute('tabindex', isOrders ? '0' : '-1');
    els.adminTabSettings.setAttribute('tabindex', isOrders ? '-1' : '0');

    els.ordersPanel.hidden = !isOrders;
    els.settingsPanel.hidden = isOrders;
    els.adminTitle.textContent = isOrders ? '신청 내역 관리' : '공구 설정';
  }

  /* ---------- 로그인 · 로그아웃 ---------- */

  function login(event) {
    if (event) event.preventDefault();
    if (loggingIn) return;
    var password = els.passwordInput.value;
    if (!password) {
      showPasswordError('비밀번호를 입력해 주세요.');
      els.passwordInput.focus();
      return;
    }
    clearPasswordError();
    hideLoadError();
    loggingIn = true;
    els.loginBtn.disabled = true;
    els.loginBtn.textContent = '로그인 중...';

    var request =
      state.mode === 'demo'
        ? D.adminLogin(password)
        : apiFetch('/api/admin/login', { method: 'POST', body: { password: password } });

    request
      .then(function () {
        state.authed = true;
        if (state.mode === 'demo') {
          try {
            sessionStorage.setItem(DEMO_SESSION_KEY, '1');
          } catch (e) {
            // 세션 저장이 막혀 있으면 이번 방문 동안만 로그인 상태를 유지
          }
        }
        els.passwordInput.value = '';
        enterDashboard();
      })
      .catch(function (err) {
        if (err && err.status === 401) {
          showPasswordError(err.message || '비밀번호가 맞지 않아요.');
          els.passwordInput.select();
        } else if (err && err.field === 'password') {
          showPasswordError(err.message);
        } else {
          showLoadError((err && err.message) || '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.');
        }
      })
      .then(function () {
        loggingIn = false;
        els.loginBtn.disabled = false;
        els.loginBtn.textContent = '로그인';
      });
  }

  function logout() {
    function done() {
      if (state.mode === 'demo') {
        try {
          sessionStorage.removeItem(DEMO_SESSION_KEY);
        } catch (e) {
          // 무시
        }
      }
      state.orders = [];
      state.kpis = null;
      state.settings = null;
      state.noteDrafts = {};
      state.busyIds = {};
      state.filter = 'all';
      state.query = '';
      els.searchInput.value = '';
      showLogin();
      C.toast('로그아웃했어요.');
    }
    if (state.mode === 'demo') {
      done();
      return;
    }
    apiFetch('/api/admin/logout', { method: 'POST' })
      .then(done)
      .catch(done);
  }

  /* ---------- 세션 확인 ---------- */

  function bootstrapSession() {
    hideLoadError();
    if (state.mode === 'demo') {
      var saved = null;
      try {
        saved = sessionStorage.getItem(DEMO_SESSION_KEY);
      } catch (e) {
        saved = null;
      }
      if (saved === '1') {
        state.authed = true;
        enterDashboard();
      } else {
        showLogin();
      }
      return;
    }
    apiFetch('/api/admin/orders')
      .then(function (data) {
        state.authed = true;
        applyOrdersData(data);
        enterDashboard();
      })
      .catch(function (err) {
        showLogin();
        if (err && err.status && err.status !== 401) {
          showLoadError((err && err.message) || '서버 상태를 확인하지 못했어요.');
        }
      });
  }

  /* ---------- 이벤트 ---------- */

  function bindEvents() {
    els.loginForm.addEventListener('submit', login);
    els.passwordInput.addEventListener('input', clearPasswordError);

    els.retryLoadBtn.addEventListener('click', function () {
      if (state.authed) loadAll();
      else bootstrapSession();
    });

    els.refreshBtn.addEventListener('click', function () {
      loadAll({ toast: true });
    });
    els.logoutBtn.addEventListener('click', logout);

    els.adminTabOrders.addEventListener('click', function () {
      switchAdminTab('orders');
    });
    els.adminTabSettings.addEventListener('click', function () {
      switchAdminTab('settings');
    });
    [els.adminTabOrders, els.adminTabSettings].forEach(function (btn) {
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        switchAdminTab(btn === els.adminTabOrders ? 'settings' : 'orders');
        (btn === els.adminTabOrders ? els.adminTabSettings : els.adminTabOrders).focus();
      });
    });

    els.filterChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var filter = chip.getAttribute('data-filter') || 'all';
      if (filter === state.filter) return;
      state.filter = filter;
      renderChipCounts();
      renderOrders();
    });

    els.searchInput.addEventListener(
      'input',
      C.debounce(function () {
        state.query = els.searchInput.value || '';
        renderOrders();
      }, 120)
    );

    els.csvBtn.addEventListener('click', downloadCsv);

    els.ordersList.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var id = Number(btn.getAttribute('data-id'));
      if (action === 'status') changeStatus(id, btn.getAttribute('data-status'));
      else if (action === 'save-note') saveNote(id);
      else if (action === 'delete') removeOrder(id);
      else if (action === 'copy-address') copyAddress(id);
    });

    els.ordersList.addEventListener('input', function (e) {
      var input = e.target;
      if (!input || !input.getAttribute) return;
      var noteId = input.getAttribute('data-note-id');
      if (!noteId) return;
      var id = Number(noteId);
      state.noteDrafts[id] = input.value;
      var order = findOrder(id);
      var saveBtn = els.ordersList.querySelector('button[data-action="save-note"][data-id="' + id + '"]');
      if (saveBtn && order) {
        saveBtn.disabled = input.value.trim() === (order.adminNote || '');
      }
    });

    els.settingsForm.addEventListener('submit', saveSettings);
    els.sOpen.addEventListener('change', updateOpenLabel);
    els.sPromo.addEventListener('change', updatePromoLabel);
    els.resetSettingsBtn.addEventListener('click', function () {
      fillSettingsForm(state.settings);
      C.toast('저장된 설정 값으로 되돌렸어요.');
    });
  }

  function init() {
    cacheEls();
    bindEvents();
    detectMode().then(function (mode) {
      state.mode = mode;
      els.previewBadge.hidden = mode !== 'demo';
      els.loginHint.hidden = mode !== 'demo';
      bootstrapSession();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
