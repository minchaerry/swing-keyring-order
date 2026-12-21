// 공용 도우미 (구매자 페이지 · 관리자 페이지에서 함께 사용)
(function () {
  'use strict';

  var STATUS_META = {
    pending: {
      label: '입금 대기',
      className: 'is-pending',
      hint: '아직 입금이 확인되지 않았어요. 계좌로 입금하면 관리자가 확인한 뒤 ‘입금 확인’으로 바꿔 드려요.',
    },
    paid: {
      label: '입금 확인',
      className: 'is-paid',
      hint: '입금이 확인됐어요! 수령 일정은 공지에 맞춰 안내할게요.',
    },
    delivered: {
      label: '수령 완료',
      className: 'is-delivered',
      hint: '키링을 받으셨어요. 스윙 무대에서 만나요!',
    },
    canceled: {
      label: '취소',
      className: 'is-canceled',
      hint: '이 신청은 취소됐어요. 궁금한 점이 있으면 운영자에게 연락해 주세요.',
    },
  };

  // 직접 수령 장소 (내부 토큰 → 표시 이름)
  var PICKUP_PLACES = {
    seolleung: '선릉 타임빠',
    seoul: '서울 다른지역',
  };
  var PICKUP_PLACE_ORDER = ['seolleung', 'seoul'];

  // 공구 일정 (계약서 제1조: 2026년 12월 23일부터 1월 6일까지 15일간)
  var PERIOD_START = '2026-12-23T00:00:00+09:00';
  var DEFAULT_DEADLINE = '2027-01-06T23:59:00+09:00';

  function isLocal() {
    return (
      location.protocol === 'file:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1' ||
      location.hostname === '::1' ||
      location.hostname === '[::1]'
    );
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function won(amount) {
    var num = Number(amount);
    if (!Number.isFinite(num)) num = 0;
    return num.toLocaleString('ko-KR') + '원';
  }

  function formatPhone(digits) {
    var d = String(digits || '').replace(/\D/g, '');
    if (d.length === 11) return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d;
  }

  function kstParts(ms) {
    var formatter = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    var map = {};
    formatter.formatToParts(new Date(ms)).forEach(function (part) {
      map[part.type] = part.value;
    });
    return {
      year: Number(String(map.year).replace(/\D/g, '')),
      month: Number(String(map.month).replace(/\D/g, '')),
      day: Number(String(map.day).replace(/\D/g, '')),
      weekday: map.weekday || '',
      hour: map.hour || '00',
      minute: map.minute || '00',
    };
  }

  function toMs(iso) {
    var ms = typeof iso === 'number' ? iso : Date.parse(iso);
    return Number.isFinite(ms) ? ms : null;
  }

  // "12월 31일 (목) 23:59"
  function formatDeadline(iso) {
    var ms = toMs(iso);
    if (ms === null) return '일정 미정';
    var p = kstParts(ms);
    return p.month + '월 ' + p.day + '일 (' + p.weekday + ') ' + p.hour + ':' + p.minute;
  }

  // "12.31 (목) 23:59" / "1.6 (수) 23:59"
  function formatDeadlineShort(iso) {
    var ms = toMs(iso);
    if (ms === null) return '일정 미정';
    var p = kstParts(ms);
    return p.month + '.' + p.day + ' (' + p.weekday + ') ' + p.hour + ':' + p.minute;
  }

  // "12.23(수) ~ 1.6(수) · 15일간" (시작일 ~ 마감일, 양 끝 날 포함)
  function formatPeriod(deadlineIso, startIso) {
    var endMs = toMs(deadlineIso);
    var startMs = toMs(startIso || PERIOD_START);
    if (endMs === null || startMs === null) return '일정 미정';
    var s = kstParts(startMs);
    var e = kstParts(endMs);
    var days = Math.round((Date.UTC(e.year, e.month - 1, e.day) - Date.UTC(s.year, s.month - 1, s.day)) / 86400000) + 1;
    if (days < 1) return '일정 미정';
    var startLabel = s.month + '.' + s.day + (s.weekday ? '(' + s.weekday + ')' : '');
    var endLabel = e.month + '.' + e.day + (e.weekday ? '(' + e.weekday + ')' : '');
    return startLabel + ' ~ ' + endLabel + ' · ' + days + '일간';
  }

  // "12.20 14:02" (withYear: "2026.12.20 14:02")
  function formatDateTime(iso, withYear) {
    var ms = toMs(iso);
    if (ms === null) return '-';
    var p = kstParts(ms);
    var mm = p.month < 10 ? '0' + p.month : String(p.month);
    var dd = p.day < 10 ? '0' + p.day : String(p.day);
    var time = p.hour + ':' + p.minute;
    return withYear ? p.year + '.' + mm + '.' + dd + ' ' + time : mm + '.' + dd + ' ' + time;
  }

  function formatDateOnly(iso) {
    var ms = toMs(iso);
    if (ms === null) return '-';
    var p = kstParts(ms);
    var mm = p.month < 10 ? '0' + p.month : String(p.month);
    var dd = p.day < 10 ? '0' + p.day : String(p.day);
    return p.year + '.' + mm + '.' + dd;
  }

  function isPastDeadline(iso) {
    var ms = toMs(iso);
    return ms !== null && Date.now() > ms;
  }

  // 마감까지 남은 날 (한국 시간 달력 날짜 기준). 지났으면 null.
  function dday(iso) {
    var ms = toMs(iso);
    if (ms === null) return null;
    var now = kstParts(Date.now());
    var end = kstParts(ms);
    var today = Date.UTC(now.year, now.month - 1, now.day);
    var due = Date.UTC(end.year, end.month - 1, end.day);
    var days = Math.round((due - today) / 86400000);
    if (days < 0) return null;
    if (days === 0) return 'D-DAY';
    return 'D-' + days;
  }

  function isClosed(config) {
    if (!config) return true;
    if (config.open === false) return true;
    return isPastDeadline(config.deadline);
  }

  /* ---------- 가격 · 2+1 · 배송 규칙 (서버 functions/_lib/orders.js 와 동일) ---------- */

  function isPromoOn(flag) {
    return flag === true || flag === 'true' || flag === 1 || flag === '1';
  }

  // 2+1: 3개마다 1개 무료 (freeQty = floor(qty/3), paidQty = qty - freeQty)
  // 직접 수령(direct): 배송비 0원
  // 타지역 배송(other): 상품 금액(itemTotal)이 free_shipping_threshold 이상이면 무료, 아니면 shipping_fee
  function calcAmounts(qty, deliveryType, settings) {
    var cfg = settings || {};
    var count = Math.max(0, Math.floor(Number(qty) || 0));
    var unitPrice = Math.max(0, Math.round(Number(cfg.price) || 0));
    var promo = isPromoOn(cfg.promo_buy_2_get_1);
    var freeQty = promo ? Math.floor(count / 3) : 0;
    var paidQty = count - freeQty;
    var itemTotal = paidQty * unitPrice;
    var discountAmount = freeQty * unitPrice;
    var fee = Math.max(0, Math.round(Number(cfg.shipping_fee) || 0));
    var threshold = Math.max(0, Math.round(Number(cfg.free_shipping_threshold) || 0));
    var shippingFee = 0;
    if (deliveryType === 'other' && fee > 0) {
      shippingFee = itemTotal >= threshold ? 0 : fee;
    }
    var gap = shippingFee > 0 ? Math.max(0, threshold - itemTotal) : 0;
    return {
      qty: count,
      unitPrice: unitPrice,
      promoApplied: promo,
      paidQty: paidQty,
      freeQty: freeQty,
      itemTotal: itemTotal,
      discountAmount: discountAmount,
      shippingFee: shippingFee,
      totalAmount: itemTotal + shippingFee,
      freeShippingGap: gap,
    };
  }

  // ['seolleung','seoul'] → '선릉 타임빠, 서울 다른지역'. 잘못된 값이면 null.
  function normalizePickupPlaces(list) {
    if (!Array.isArray(list) || list.length === 0) return null;
    var picked = [];
    for (var i = 0; i < list.length; i++) {
      var token = String(list[i] === null || list[i] === undefined ? '' : list[i])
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

  function deliveryLabel(type) {
    return type === 'other' ? '타지역 배송' : '직접 수령';
  }

  // "직접 수령 · 선릉 타임빠" / "타지역 배송"
  function deliveryFullLabel(order) {
    if (!order) return '';
    if (order.deliveryType === 'other') return '타지역 배송';
    return order.pickupPlace ? '직접 수령 · ' + order.pickupPlace : '직접 수령';
  }

  function quantityBreakdown(order) {
    var qty = Number(order && order.qty) || 0;
    var freeQty = Number(order && order.freeQty) || 0;
    var paidQty =
      order && order.paidQty !== undefined && order.paidQty !== null ? Number(order.paidQty) || 0 : qty - freeQty;
    return { qty: qty, paidQty: paidQty, freeQty: freeQty };
  }

  // "총 3개 (결제 2개 + 증정 1개)" / "총 2개"
  function quantityText(order) {
    var q = quantityBreakdown(order);
    if (q.freeQty > 0) {
      return '총 ' + q.qty + '개 (결제 ' + q.paidQty + '개 + 증정 ' + q.freeQty + '개)';
    }
    return '총 ' + q.qty + '개';
  }

  function computeKpis(orders) {
    var kpis = {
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
    (orders || []).forEach(function (order) {
      var amount = Number(order.totalAmount) || 0;
      if (order.status === 'canceled') {
        kpis.canceledCount += 1;
        return;
      }
      var q = quantityBreakdown(order);
      kpis.orderCount += 1;
      kpis.totalQty += q.qty;
      kpis.paidQty += q.paidQty;
      kpis.freeQty += q.freeQty;
      kpis.expectedRevenue += amount;
      kpis.discountTotal += Number(order.discountAmount) || 0;
      kpis.shippingTotal += Number(order.shippingFee) || 0;
      if (order.status === 'pending') {
        kpis.pendingCount += 1;
        kpis.pendingAmount += amount;
      } else {
        kpis.paidCount += 1;
        kpis.paidAmount += amount;
      }
      if (order.status === 'delivered') kpis.deliveredCount += 1;
    });
    return kpis;
  }

  function copyText(text) {
    var value = String(text === null || text === undefined ? '' : text);
    if (!value) return Promise.resolve(false);

    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(value).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(value);
        }
      );
    }
    return Promise.resolve(legacyCopy(value));
  }

  function legacyCopy(value) {
    try {
      var area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (e) {
      return false;
    }
  }

  var toastTimer = null;
  function toast(message) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2400);
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(self, args);
      }, wait);
    };
  }

  window.SwingCommon = {
    STATUS_META: STATUS_META,
    PICKUP_PLACES: PICKUP_PLACES,
    PICKUP_PLACE_ORDER: PICKUP_PLACE_ORDER,
    isLocal: isLocal,
    escapeHtml: escapeHtml,
    won: won,
    formatPhone: formatPhone,
    PERIOD_START: PERIOD_START,
    DEFAULT_DEADLINE: DEFAULT_DEADLINE,
    formatDeadline: formatDeadline,
    formatDeadlineShort: formatDeadlineShort,
    formatPeriod: formatPeriod,
    formatDateTime: formatDateTime,
    formatDateOnly: formatDateOnly,
    isPastDeadline: isPastDeadline,
    dday: dday,
    isClosed: isClosed,
    isPromoOn: isPromoOn,
    calcAmounts: calcAmounts,
    normalizePickupPlaces: normalizePickupPlaces,
    deliveryLabel: deliveryLabel,
    deliveryFullLabel: deliveryFullLabel,
    quantityBreakdown: quantityBreakdown,
    quantityText: quantityText,
    computeKpis: computeKpis,
    copyText: copyText,
    toast: toast,
    debounce: debounce,
  };
})();
