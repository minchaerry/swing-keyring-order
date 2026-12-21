// 로컬 미리보기 전용 저장소 (localhost / 127.0.0.1 / file: 에서만 쓰입니다)
// 배포된 사이트에서는 서버(Cloudflare D1) 오류 시에도 절대 이 데모 모드로 넘어가지 않습니다.
(function () {
  'use strict';

  var STORE_KEY = 'swing-keyring-demo-v2';
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  var DEFAULT_SETTINGS = {
    title: '나는 스윙댄스가 짱 조아 키링 공구',
    price: 6300,
    promo_buy_2_get_1: true,
    shipping_fee: 3000,
    free_shipping_threshold: 70000,
    deadline: '2027-01-06T23:59:00+09:00',
    minQty: 30,
    maxPerPerson: 20,
    bankName: '카카오뱅크',
    bankAccount: '3333-01-0000000',
    bankHolder: '공구 운영자',
    pickupInfo: '선릉 타임빠 · 서울 다른지역 직접 수령 (시간은 마감 후 공지)',
    notice: '입금 확인은 보통 하루 안에 처리돼요. 수령 일정은 신청 마감 뒤 따로 공지할게요.',
    open: true,
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function hoursAgo(hours) {
    return new Date(Date.now() - hours * 3600 * 1000).toISOString();
  }

  function buildSeedOrder(id, settings, base) {
    var amounts = window.SwingCommon.calcAmounts(base.qty, base.delivery_type, settings);
    var row = {
      id: id,
      order_code: base.order_code,
      name: base.name,
      phone: base.phone,
      phone_last4: base.phone.slice(-4),
      qty: base.qty,
      paid_qty: amounts.paidQty,
      free_qty: amounts.freeQty,
      unit_price: amounts.unitPrice,
      item_total: amounts.itemTotal,
      discount_amount: amounts.discountAmount,
      delivery_type: base.delivery_type,
      pickup_place: base.pickup_place || '',
      address: base.address || '',
      depositor_name: base.depositor_name,
      memo: base.memo || '',
      shipping_fee: amounts.shippingFee,
      total_amount: amounts.totalAmount,
      status: base.status,
      admin_note: '',
      created_at: base.created_at,
      updated_at: base.created_at,
    };
    return row;
  }

  function makeSeed() {
    var settings = clone(DEFAULT_SETTINGS);
    var seed = [
      buildSeedOrder(1, settings, {
        order_code: 'SW-8KQ2',
        name: '이채린',
        phone: '01055732094',
        qty: 3,
        delivery_type: 'direct',
        pickup_place: '선릉 타임빠',
        address: '',
        depositor_name: '이채린',
        memo: '스윙팀 단체로 신청해요!',
        status: 'delivered',
        created_at: hoursAgo(47),
      }),
      buildSeedOrder(2, settings, {
        order_code: 'SW-3M7D',
        name: '김서윤',
        phone: '01028417735',
        qty: 6,
        delivery_type: 'other',
        pickup_place: '',
        address: '서울특별시 관악구 봉천로 12길 34, 101동 1004호',
        depositor_name: '김서윤',
        memo: '선물용으로 여섯 개 부탁드려요',
        status: 'paid',
        created_at: hoursAgo(22),
      }),
      buildSeedOrder(3, settings, {
        order_code: 'SW-5X2A',
        name: '준호',
        phone: '01091024821',
        qty: 2,
        delivery_type: 'direct',
        pickup_place: '서울 다른지역',
        address: '',
        depositor_name: '박준호',
        memo: '서울 다른지역에서 받을게요',
        status: 'pending',
        created_at: hoursAgo(3),
      }),
      buildSeedOrder(4, settings, {
        order_code: 'SW-9F4H',
        name: '스윙걸',
        phone: '01033157208',
        qty: 17,
        delivery_type: 'other',
        pickup_place: '',
        address: '경기도 성남시 분당구 판교역로 235, 502호',
        depositor_name: '박하늘',
        memo: '팀 단체 주문이라 7만원 이상 무료배송 확인해요',
        status: 'paid',
        created_at: hoursAgo(9),
      }),
    ];
    return { settings: settings, orders: seed, nextId: 5 };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.orders)) return parsed;
      }
    } catch (e) {
      // 손상된 값이면 새로 시드합니다.
    }
    var fresh = makeSeed();
    save(fresh);
    return fresh;
  }

  function save(state) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      // 저장 공간이 막혀 있으면 메모리 상태만 유지합니다.
    }
  }

  function mapSummary(row) {
    var qty = Number(row.qty) || 0;
    var freeQty = Number(row.free_qty) || 0;
    return {
      id: row.id,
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
  }

  function mapFull(row) {
    var qty = Number(row.qty) || 0;
    var freeQty = Number(row.free_qty) || 0;
    return {
      id: row.id,
      orderCode: row.order_code,
      name: row.name,
      phone: row.phone,
      phoneLast4: row.phone_last4,
      qty: qty,
      paidQty: row.paid_qty === undefined || row.paid_qty === null ? qty - freeQty : Number(row.paid_qty) || 0,
      freeQty: freeQty,
      unitPrice: Number(row.unit_price) || 0,
      itemTotal: Number(row.item_total) || 0,
      discountAmount: Number(row.discount_amount) || 0,
      deliveryType: row.delivery_type,
      pickupPlace: row.pickup_place || '',
      address: row.address || '',
      depositorName: row.depositor_name,
      memo: row.memo || '',
      shippingFee: Number(row.shipping_fee) || 0,
      totalAmount: Number(row.total_amount) || 0,
      status: row.status,
      adminNote: row.admin_note || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at || row.created_at,
    };
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function getConfig() {
    var state = load();
    var stats = window.SwingCommon.computeKpis(state.orders.map(mapFull));
    var config = clone(state.settings);
    config.totalQty = stats.totalQty;
    config.paidQty = stats.paidQty;
    config.freeQty = stats.freeQty;
    config.orderCount = stats.orderCount;
    config.serverTime = new Date().toISOString();
    return wait(120).then(function () {
      return Object.assign({ ok: true }, config);
    });
  }

  function makeCode(state) {
    for (var attempt = 0; attempt < 20; attempt++) {
      var tail = '';
      for (var i = 0; i < 4; i++) {
        tail += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      var code = 'SW-' + tail;
      var dup = state.orders.some(function (o) {
        return o.order_code === code;
      });
      if (!dup) return code;
    }
    return 'SW-' + Date.now().toString(36).toUpperCase().slice(-4);
  }

  function demoError(message, field) {
    var err = new Error(message);
    err.field = field || null;
    return err;
  }

  function createOrder(payload) {
    var state = load();
    var settings = state.settings;
    var name = String(payload.name || '').replace(/\s+/g, ' ').trim();
    var phoneDigits = String(payload.phone || '').replace(/\D/g, '');
    var qty = Number(payload.qty);
    var deliveryType = payload.deliveryType === 'direct' ? 'direct' : payload.deliveryType === 'other' ? 'other' : null;
    var address = deliveryType === 'other' ? String(payload.address || '').replace(/\s+/g, ' ').trim() : '';
    var pickupPlace = '';
    var depositorName = String(payload.depositorName || '').replace(/\s+/g, ' ').trim();
    var memo = String(payload.memo || '').trim();

    if (!settings.open || window.SwingCommon.isPastDeadline(settings.deadline)) {
      return wait(150).then(function () {
        var e = demoError('지금은 공구 신청을 받지 않고 있어요.');
        e.code = 'closed';
        throw e;
      });
    }
    if (name.length < 1 || name.length > 30) return Promise.reject(demoError('닉네임을 1~30자로 입력해 주세요.', 'name'));
    if (!/^01[016789]\d{7,8}$/.test(phoneDigits))
      return Promise.reject(demoError('연락처를 정확히 입력해 주세요. (예: 010-1234-5678)', 'phone'));
    if (!Number.isInteger(qty) || qty < 1) return Promise.reject(demoError('수량을 1개 이상 입력해 주세요.', 'qty'));
    if (qty > settings.maxPerPerson)
      return Promise.reject(demoError('한 사람당 최대 ' + settings.maxPerPerson + '개까지 신청할 수 있어요.', 'qty'));
    if (!deliveryType) return Promise.reject(demoError('수령 방법을 선택해 주세요.', 'deliveryType'));
    if (deliveryType === 'direct') {
      var normalized = window.SwingCommon.normalizePickupPlaces(payload.pickupPlaces);
      if (!normalized) {
        return Promise.reject(
          demoError('직접 수령은 선릉 타임빠 또는 서울 다른지역 중 하나 이상 선택해 주세요.', 'pickupPlaces')
        );
      }
      pickupPlace = normalized;
    } else if (address.length < 5 || address.length > 200) {
      return Promise.reject(demoError('타지역 배송은 받을 주소를 5자 이상 200자 이하로 입력해 주세요.', 'address'));
    }
    if (depositorName.length < 1 || depositorName.length > 30)
      return Promise.reject(demoError('입금자명을 1~30자로 입력해 주세요.', 'depositorName'));
    if (memo.length > 200) return Promise.reject(demoError('메모는 200자까지 쓸 수 있어요.', 'memo'));
    if (payload.privacyAgreed !== true)
      return Promise.reject(demoError('개인정보 수집·이용 동의가 필요해요.', 'privacyAgreed'));

    var amounts = window.SwingCommon.calcAmounts(qty, deliveryType, settings);
    var nowIso = new Date().toISOString();
    var row = {
      id: state.nextId++,
      order_code: makeCode(state),
      name: name,
      phone: phoneDigits,
      phone_last4: phoneDigits.slice(-4),
      qty: qty,
      paid_qty: amounts.paidQty,
      free_qty: amounts.freeQty,
      unit_price: amounts.unitPrice,
      item_total: amounts.itemTotal,
      discount_amount: amounts.discountAmount,
      delivery_type: deliveryType,
      pickup_place: pickupPlace,
      address: deliveryType === 'other' ? address : '',
      depositor_name: depositorName,
      memo: memo,
      shipping_fee: amounts.shippingFee,
      total_amount: amounts.totalAmount,
      status: 'pending',
      admin_note: '',
      created_at: nowIso,
      updated_at: nowIso,
    };
    state.orders.push(row);
    save(state);

    return wait(220).then(function () {
      return {
        ok: true,
        order: {
          orderCode: row.order_code,
          name: row.name,
          qty: row.qty,
          paidQty: row.paid_qty,
          freeQty: row.free_qty,
          unitPrice: row.unit_price,
          itemTotal: row.item_total,
          discountAmount: row.discount_amount,
          deliveryType: row.delivery_type,
          pickupPlace: row.pickup_place,
          shippingFee: row.shipping_fee,
          totalAmount: row.total_amount,
          status: 'pending',
          depositorName: row.depositor_name,
          memo: row.memo,
          createdAt: row.created_at,
        },
      };
    });
  }

  function lookup(name, phoneLast4) {
    var state = load();
    var trimmed = String(name || '').replace(/\s+/g, ' ').trim().toLowerCase();
    var last4 = String(phoneLast4 || '').replace(/\D/g, '');
    if (trimmed.length < 1) return Promise.reject(demoError('닉네임을 입력해 주세요.', 'name'));
    if (!/^\d{4}$/.test(last4)) return Promise.reject(demoError('연락처 뒷자리 4자리를 입력해 주세요.', 'phoneLast4'));
    var matches = state.orders
      .filter(function (row) {
        return row.phone_last4 === last4 && String(row.name).trim().toLowerCase() === trimmed;
      })
      .sort(function (a, b) {
        return a.created_at < b.created_at ? 1 : -1;
      })
      .slice(0, 20)
      .map(mapSummary);
    return wait(200).then(function () {
      return { ok: true, count: matches.length, orders: matches };
    });
  }

  function adminLogin(password) {
    if (!password || String(password).length < 1) {
      return Promise.reject(demoError('비밀번호를 입력해 주세요.', 'password'));
    }
    return wait(200).then(function () {
      return { ok: true, demo: true };
    });
  }

  function listOrders() {
    var state = load();
    var orders = state.orders
      .slice()
      .sort(function (a, b) {
        if (a.created_at === b.created_at) return b.id - a.id;
        return a.created_at < b.created_at ? 1 : -1;
      })
      .map(mapFull);
    return wait(160).then(function () {
      return { ok: true, orders: orders, kpis: window.SwingCommon.computeKpis(orders) };
    });
  }

  function updateOrder(id, patch) {
    var state = load();
    var row = null;
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].id === Number(id)) {
        row = state.orders[i];
        break;
      }
    }
    if (!row) return Promise.reject(demoError('신청 내역을 찾을 수 없어요.'));
    if (patch.status !== undefined) {
      if (['pending', 'paid', 'delivered', 'canceled'].indexOf(patch.status) === -1) {
        return Promise.reject(demoError('상태 값이 올바르지 않아요.', 'status'));
      }
      row.status = patch.status;
    }
    if (patch.adminNote !== undefined) {
      row.admin_note = String(patch.adminNote || '').trim().slice(0, 300);
    }
    row.updated_at = new Date().toISOString();
    save(state);
    return wait(120).then(function () {
      return { ok: true, order: mapFull(row) };
    });
  }

  function deleteOrder(id) {
    var state = load();
    var before = state.orders.length;
    state.orders = state.orders.filter(function (row) {
      return row.id !== Number(id);
    });
    if (state.orders.length === before) return Promise.reject(demoError('신청 내역을 찾을 수 없어요.'));
    save(state);
    return wait(120).then(function () {
      return { ok: true, id: Number(id) };
    });
  }

  function saveSettings(patch) {
    var state = load();
    state.settings = Object.assign({}, state.settings, patch);
    state.settings.updatedAt = new Date().toISOString();
    save(state);
    var stats = window.SwingCommon.computeKpis(state.orders.map(mapFull));
    return wait(180).then(function () {
      return {
        ok: true,
        settings: clone(state.settings),
        totalQty: stats.totalQty,
        paidQty: stats.paidQty,
        freeQty: stats.freeQty,
        orderCount: stats.orderCount,
      };
    });
  }

  function reset() {
    localStorage.removeItem(STORE_KEY);
    return load();
  }

  window.SwingDemo = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    getConfig: getConfig,
    createOrder: createOrder,
    lookup: lookup,
    adminLogin: adminLogin,
    listOrders: listOrders,
    updateOrder: updateOrder,
    deleteOrder: deleteOrder,
    saveSettings: saveSettings,
    reset: reset,
  };
})();
