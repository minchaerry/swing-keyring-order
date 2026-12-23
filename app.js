// 구매자 페이지 로직 (공구 신청 · 2+1 계산기 · 내 신청 확인)
(function () {
  'use strict';

  var C = window.SwingCommon;
  var D = window.SwingDemo;

  var state = {
    mode: 'live', // 'live' | 'demo'
    config: null,
    tab: 'order',
    qty: 1,
    delivery: 'direct', // 'direct' 직접 수령 | 'other' 타지역 배송
    submitting: false,
    lastOrder: null,
    lastPhoneLast4: '',
  };

  function $(id) {
    return document.getElementById(id);
  }

  var els = {};

  function cacheEls() {
    [
      'previewBadge', 'loadError', 'loadErrorText', 'retryLoadBtn',
      'heroStatus', 'heroStatusText', 'heroDday', 'heroTitle', 'heroPhotoImg',
      'infoPrice', 'infoPromo', 'infoShipping', 'infoPeriod', 'infoDeadline', 'infoMin',
      'progressTrack', 'progressFill', 'progressCount', 'progressNote',
      'noticeStrip', 'noticeText',
      'tabBtnOrder', 'tabBtnLookup', 'panelOrder', 'panelLookup',
      'orderForm', 'formClosedNotice', 'closedNoticeText', 'orderFieldset',
      'nameInput', 'nameError', 'depositorInput', 'sameAsName', 'depositorError',
      'phoneInput', 'phoneError',
      'qtyMinus', 'qtyPlus', 'qtyInput', 'qtyChips', 'qtyMaxHint',
      'calcPromoBadge', 'calcPaidExpr', 'calcPaidAmount', 'calcFreeRow', 'calcFreeQtyText', 'calcFreeAmount',
      'calcShipExpr', 'calcShipAmount', 'calcPromoNudge', 'calcPromoNudgeSolo', 'calcShipNudge', 'totalAmount',
      'choiceDirect', 'choiceOther', 'shippingTag', 'shippingSub',
      'pickupPlacesRow', 'placeSeolleung', 'placeSeoul', 'pickupInfoText', 'pickupError',
      'addressField', 'addressInput', 'addressError',
      'memoInput', 'memoError', 'privacyCheck', 'privacyError',
      'submitBtn', 'submitLabel', 'submitAmount',
      'orderComplete', 'completeCode', 'copyCodeBtn', 'completeSummary', 'bankBox', 'completeAmount',
      'bankName', 'bankAccount', 'bankHolder', 'bankDepositor', 'copyAccountBtn',
      'goLookupBtn', 'newOrderBtn',
      'lookupForm', 'lookupName', 'lookupLast4', 'lookupError', 'lookupBtn', 'lookupBtnLabel', 'lookupResult',
    ].forEach(function (id) {
      els[id] = $(id);
    });
  }

  // 70000 → "7만원", 65000 → "65,000원"
  function shortWon(amount) {
    var n = Number(amount) || 0;
    if (n >= 10000 && n % 10000 === 0) return n / 10000 + '만원';
    return C.won(n);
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

  // 로컬(localhost / 127.0.0.1 / file:)에서 /api 가 없을 때만 미리보기 모드를 켭니다.
  // 배포된 사이트(live)에서는 서버 오류가 나도 절대 데모 데이터로 바꾸지 않습니다.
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

  function fetchConfig() {
    return state.mode === 'demo' ? D.getConfig() : apiFetch('/api/config');
  }

  function loadConfig() {
    els.loadError.hidden = true;
    return fetchConfig()
      .then(function (config) {
        state.config = config;
        renderConfig();
        updateTotals(false);
        return config;
      })
      .catch(function (err) {
        els.loadErrorText.textContent = (err && err.message) || '잠시 후 다시 시도해 주세요.';
        els.loadError.hidden = false;
      });
  }

  function refreshConfigSilently() {
    return fetchConfig()
      .then(function (config) {
        state.config = config;
        renderConfig();
        updateTotals(false);
      })
      .catch(function () {});
  }

  /* ---------- 히어로 · 설정 렌더 ---------- */

  function heroShippingText(config) {
    var fee = Number(config.shipping_fee) || 0;
    var threshold = Number(config.free_shipping_threshold) || 0;
    if (fee <= 0) return '선릉 타임빠·서울 다른지역 직접 수령 무료 · 타지역 배송도 무료';
    if (threshold > 0) {
      return '선릉 타임빠·서울 다른지역 직접 수령 무료 · 타지역 ' + shortWon(threshold) + '↑ 무료 / 미만 +' + C.won(fee);
    }
    return '선릉 타임빠·서울 다른지역 직접 수령 무료 · 타지역 +' + C.won(fee);
  }

  function renderConfig() {
    var config = state.config;
    if (!config) return;

    document.title = config.title + ' · 공구 신청';

    els.heroTitle.textContent = config.title;

    var closed = C.isClosed(config);
    els.heroStatus.className = 'status-badge ' + (closed ? 'is-closed' : 'is-open');
    els.heroStatusText.textContent = closed ? '공구 마감' : '공구 진행중';

    if (closed) {
      els.heroDday.textContent = config.open === false ? '신청 닫힘' : '마감';
      els.heroDday.className = 'dday-chip is-closed';
    } else {
      var dd = C.dday(config.deadline) || '마감';
      els.heroDday.textContent = dd;
      els.heroDday.className = 'dday-chip' + (dd === 'D-DAY' || dd === 'D-1' ? ' is-urgent' : '');
    }

    els.infoPrice.textContent = C.won(config.price);
    var promoOn = C.isPromoOn(config.promo_buy_2_get_1);
    els.infoPromo.hidden = !promoOn;
    els.calcPromoBadge.textContent = promoOn ? '2+1 적용중' : '2+1 미적용';
    els.calcPromoBadge.classList.toggle('is-off', !promoOn);

    els.infoShipping.textContent = heroShippingText(config);
    els.infoPeriod.textContent = C.formatPeriod(config.deadline);
    els.infoDeadline.textContent = C.formatDeadlineShort(config.deadline);
    els.infoMin.textContent = config.minQty > 0 ? config.minQty.toLocaleString('ko-KR') + '개' : '제한 없음';

    // 타지역 배송 태그
    var fee = Number(config.shipping_fee) || 0;
    var threshold = Number(config.free_shipping_threshold) || 0;
    if (fee <= 0) {
      els.shippingTag.textContent = '무료';
      els.shippingTag.className = 'price-tag is-free';
      els.shippingSub.textContent = '7만원 조건 없이 무료';
    } else if (threshold > 0) {
      els.shippingTag.textContent = shortWon(threshold) + '↑ 무료';
      els.shippingTag.className = 'price-tag';
      els.shippingSub.textContent = '미만 +' + C.won(fee);
    } else {
      els.shippingTag.textContent = '+' + C.won(fee);
      els.shippingTag.className = 'price-tag';
      els.shippingSub.textContent = '주소로 배송';
    }

    els.pickupInfoText.textContent = (config.pickupInfo || '').trim();
    els.pickupInfoText.hidden = !(config.pickupInfo || '').trim();

    els.qtyMaxHint.textContent = '최대 ' + config.maxPerPerson + '개';

    if (config.notice && config.notice.trim()) {
      els.noticeText.textContent = config.notice.trim();
      els.noticeStrip.hidden = false;
    } else {
      els.noticeStrip.hidden = true;
    }

    // 진행률 (총 신청 수량 = 제작 수량)
    var totalQty = Number(config.totalQty) || 0;
    var orderCount = Number(config.orderCount) || 0;
    var minQty = Number(config.minQty) || 0;
    var achieved = minQty > 0 ? totalQty >= minQty : totalQty > 0;
    var percent = minQty > 0 ? Math.min(100, (totalQty / minQty) * 100) : achieved ? 100 : 0;

    els.progressFill.style.width = percent + '%';
    els.progressTrack.classList.toggle('is-achieved', achieved);
    els.progressTrack.setAttribute('aria-valuenow', String(totalQty));
    els.progressTrack.setAttribute('aria-valuemax', String(Math.max(minQty, totalQty, 1)));

    if (minQty > 0) {
      els.progressCount.innerHTML = totalQty + '개 <small>/ 최소 ' + minQty + '개</small>';
    } else {
      els.progressCount.textContent = totalQty + '개';
    }

    var block = els.progressTrack.parentNode;
    if (block) block.classList.toggle('is-achieved', achieved);

    var note = '';
    if (achieved) {
      note = '최소 수량 달성! 공구 확정이에요 🎉 ' + orderCount + '명 신청';
    } else if (orderCount === 0) {
      note = '아직 신청이 없어요 · 목표까지 ' + Math.max(0, minQty - totalQty) + '개 남았어요.';
    } else {
      note = orderCount + '명 신청 · 목표까지 ' + Math.max(0, minQty - totalQty) + '개 남았어요.';
    }
    els.progressNote.textContent = note;

    // 신청 가능 여부
    if (closed) {
      els.formClosedNotice.hidden = false;
      els.closedNoticeText.textContent =
        config.open === false
          ? '운영자가 신청을 잠시 닫았어요. 다시 열리면 이 페이지에서 신청할 수 있어요.'
          : '신청 마감 시간(' + C.formatDeadline(config.deadline) + ')이 지났어요.';
      els.orderFieldset.disabled = true;
      els.submitBtn.disabled = true;
      els.submitLabel.textContent = '신청 마감';
    } else {
      els.formClosedNotice.hidden = true;
      els.orderFieldset.disabled = false;
      els.submitBtn.disabled = false;
      els.submitLabel.textContent = '신청하기';
    }

    // 수량 범위 보정
    if (state.qty > config.maxPerPerson) state.qty = config.maxPerPerson;
    if (state.qty < 1) state.qty = 1;

    // 빠른 선택 칩: 최대 수량 넘는 칩은 비활성화
    var chips = els.qtyChips.querySelectorAll('.qty-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      var chipQty = Number(chip.getAttribute('data-qty'));
      chip.disabled = chipQty > config.maxPerPerson;
    });
  }

  function updateTotals(animate) {
    var config = state.config;
    if (!config) return;
    var qty = state.qty;
    var max = config.maxPerPerson;
    var a = C.calcAmounts(qty, state.delivery, config);

    // 수량 입력 · 스테퍼
    els.qtyInput.value = String(qty);
    els.qtyInput.max = String(max);
    els.qtyMinus.disabled = qty <= 1;
    els.qtyPlus.disabled = qty >= max;

    var chips = els.qtyChips.querySelectorAll('.qty-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      var active = Number(chip.getAttribute('data-qty')) === qty;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    // 계산기 — 결제 수량
    els.calcPaidExpr.textContent = a.paidQty + '개 × ' + C.won(a.unitPrice) + ' =';
    els.calcPaidAmount.textContent = C.won(a.itemTotal);

    // 계산기 — 2+1 증정 (무료가 생길 때만 강조 표시)
    if (a.freeQty > 0) {
      els.calcFreeRow.hidden = false;
      els.calcFreeQtyText.textContent = a.freeQty + '개 무료';
      els.calcFreeAmount.textContent = '-' + C.won(a.discountAmount);
    } else {
      els.calcFreeRow.hidden = true;
    }

    // 계산기 — 배송비
    if (state.delivery === 'other') {
      if (a.shippingFee > 0) {
        els.calcShipExpr.textContent = '타지역 배송';
        els.calcShipAmount.textContent = C.won(a.shippingFee);
      } else {
        els.calcShipExpr.textContent =
          a.unitPrice > 0 && qty > 0
            ? '타지역 배송 · ' + (Number(config.free_shipping_threshold) > 0 ? shortWon(config.free_shipping_threshold) + '↑ 무료' : '무료')
            : '타지역 배송';
        els.calcShipAmount.textContent = '무료';
      }
    } else {
      els.calcShipExpr.textContent = '직접 수령';
      els.calcShipAmount.textContent = '무료';
    }

    // 2+1 넛지: 1개 더 담으면 무료 — 배송비가 아니라 2+1 영역에 붙여 표시
    // · 증정이 이미 생긴 수량(5개·8개…): 2+1 증정 행 안에 인라인 칩
    // · 아직 2+1 전인 수량(2개): 결제 수량 바로 아래(배송비 위) 칩
    var promoNext = a.promoApplied && qty % 3 === 2 && qty + 1 <= max;
    if (promoNext && a.freeQty > 0) {
      els.calcPromoNudge.textContent = '1개 더 담으면 1개 무료!';
      els.calcPromoNudge.hidden = false;
      els.calcPromoNudgeSolo.hidden = true;
    } else if (promoNext) {
      els.calcPromoNudgeSolo.textContent = '1개 더 담으면 1개 무료!';
      els.calcPromoNudgeSolo.hidden = false;
      els.calcPromoNudge.hidden = true;
    } else {
      els.calcPromoNudge.hidden = true;
      els.calcPromoNudgeSolo.hidden = true;
    }

    // 무료배송 넛지
    if (state.delivery === 'other' && a.shippingFee > 0 && a.freeShippingGap > 0) {
      els.calcShipNudge.hidden = false;
      els.calcShipNudge.textContent = C.won(a.freeShippingGap) + ' 더 담으면 무료배송';
    } else {
      els.calcShipNudge.hidden = true;
    }

    // 입금할 금액
    els.totalAmount.textContent = C.won(a.totalAmount);
    els.submitAmount.textContent = C.won(a.totalAmount);

    if (animate !== false) {
      var totalEl = els.totalAmount;
      totalEl.classList.remove('is-bumped');
      // 강제로 리플로우시켜 애니메이션을 다시 재생
      void totalEl.offsetWidth;
      totalEl.classList.add('is-bumped');
    }
  }

  function setQty(value, animate) {
    if (!state.config) return;
    var max = state.config.maxPerPerson;
    var n = Math.floor(Number(value) || 0);
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > max) n = max;
    state.qty = n;
    updateTotals(animate !== false);
  }

  function handleQtyInput() {
    if (!state.config) return;
    var raw = String(els.qtyInput.value).replace(/[^\d]/g, '');
    if (raw === '') return; // 타이핑 중 비어 있을 때는 기다렸다가 blur에서 보정
    var n = parseInt(raw, 10);
    if (!Number.isFinite(n)) return;
    setQty(n, true);
  }

  function handleQtyBlur() {
    if (!state.config) return;
    setQty(state.qty, false);
  }

  /* ---------- 수령 방법 ---------- */

  function applyDelivery(value) {
    state.delivery = value === 'other' ? 'other' : 'direct';
    var isOther = state.delivery === 'other';
    els.choiceDirect.classList.toggle('is-selected', !isOther);
    els.choiceOther.classList.toggle('is-selected', isOther);
    els.pickupPlacesRow.hidden = isOther;
    els.addressField.hidden = !isOther;
    if (isOther) {
      clearFieldError('pickupPlaces');
    } else {
      clearFieldError('address');
    }
    updateTotals(true);
  }

  function getPickupPlaces() {
    var list = [];
    if (els.placeSeolleung.checked) list.push('seolleung');
    if (els.placeSeoul.checked) list.push('seoul');
    return list;
  }

  /* ---------- 오류 표시 ---------- */

  var errorEls = {
    name: 'nameError',
    phone: 'phoneError',
    pickupPlaces: 'pickupError',
    address: 'addressError',
    depositorName: 'depositorError',
    memo: 'memoError',
    privacyAgreed: 'privacyError',
  };

  function clearFieldError(field) {
    var errId = errorEls[field];
    if (!errId) return;
    var errEl = $(errId);
    if (errEl) {
      errEl.textContent = '';
      errEl.hidden = true;
    }
    var wrap = document.querySelector('[data-field="' + field + '"]');
    if (wrap) wrap.classList.remove('has-error');
  }

  function showFieldError(field, message) {
    var errId = errorEls[field];
    if (errId) {
      var errEl = $(errId);
      if (errEl) {
        errEl.textContent = message;
        errEl.hidden = false;
      }
    }
    var wrap = document.querySelector('[data-field="' + field + '"]');
    if (wrap) wrap.classList.add('has-error');
  }

  function clearOrderErrors() {
    Object.keys(errorEls).forEach(clearFieldError);
  }

  function focusField(field) {
    var map = {
      name: els.nameInput,
      phone: els.phoneInput,
      pickupPlaces: els.placeSeolleung,
      address: els.addressInput,
      depositorName: els.depositorInput,
      memo: els.memoInput,
      privacyAgreed: els.privacyCheck,
      qty: els.qtyInput,
      deliveryType: els.choiceDirect,
    };
    var target = map[field];
    if (target && typeof target.focus === 'function') {
      try {
        target.focus({ preventScroll: false });
      } catch (e) {
        target.focus();
      }
    }
  }

  /* ---------- 신청 폼 ---------- */

  function formatPhoneInput(raw) {
    var d = String(raw || '').replace(/\D/g, '').slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
    if (d.length === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7, 11);
  }

  function getDepositorName() {
    if (els.sameAsName.checked) return els.nameInput.value.trim().replace(/\s+/g, ' ');
    return els.depositorInput.value.trim().replace(/\s+/g, ' ');
  }

  function validateOrder() {
    clearOrderErrors();
    var errors = {};
    var first = null;

    var name = els.nameInput.value.trim().replace(/\s+/g, ' ');
    var digits = els.phoneInput.value.replace(/\D/g, '');
    var address = els.addressInput.value.trim().replace(/\s+/g, ' ');
    var depositor = getDepositorName();
    var places = getPickupPlaces();

    if (!name) errors.name = '닉네임을 입력해 주세요.';
    else if (name.length > 30) errors.name = '닉네임은 30자까지 쓸 수 있어요.';

    if (!depositor) errors.depositorName = '입금자명을 입력해 주세요.';
    else if (depositor.length > 30) errors.depositorName = '입금자명은 30자까지 쓸 수 있어요.';

    if (!digits) errors.phone = '연락처를 입력해 주세요.';
    else if (!/^01[016789]\d{7,8}$/.test(digits)) errors.phone = '연락처를 정확히 입력해 주세요. (예: 010-1234-5678)';

    if (state.delivery === 'direct' && places.length < 1) {
      errors.pickupPlaces = '선릉 타임빠 또는 서울 다른지역 중 하나 이상 선택해 주세요.';
    }
    if (state.delivery === 'other' && address.length < 5) {
      errors.address = '받을 주소를 5자 이상 입력해 주세요.';
    }
    if (els.memoInput.value.trim().length > 200) errors.memo = '메모는 200자까지 쓸 수 있어요.';
    if (!els.privacyCheck.checked) errors.privacyAgreed = '개인정보 수집·이용에 동의해 주세요.';

    var order = ['name', 'depositorName', 'phone', 'pickupPlaces', 'address', 'memo', 'privacyAgreed'];
    order.forEach(function (field) {
      if (errors[field]) {
        if (!first) first = field;
        showFieldError(field, errors[field]);
      }
    });

    return {
      first: first,
      payload: {
        name: name,
        phone: digits,
        qty: state.qty,
        deliveryType: state.delivery,
        pickupPlaces: state.delivery === 'direct' ? places : [],
        address: state.delivery === 'other' ? address : '',
        depositorName: depositor,
        memo: els.memoInput.value.trim(),
        privacyAgreed: els.privacyCheck.checked,
      },
      phoneLast4: digits.slice(-4),
    };
  }

  function submitOrder(event) {
    if (event) event.preventDefault();
    if (state.submitting) return;
    if (!state.config) {
      C.toast('공구 정보를 불러오는 중이에요. 잠시만 기다려 주세요.');
      return;
    }
    if (C.isClosed(state.config)) {
      C.toast('지금은 신청을 받고 있지 않아요.');
      return;
    }

    var checked = validateOrder();
    if (checked.first) {
      focusField(checked.first);
      C.toast('입력 내용을 다시 확인해 주세요.');
      return;
    }

    state.submitting = true;
    els.submitBtn.classList.add('is-loading');
    els.submitBtn.disabled = true;
    els.submitLabel.innerHTML = '<span class="spinner" aria-hidden="true"></span>신청 중...';

    var request =
      state.mode === 'demo'
        ? D.createOrder(checked.payload)
        : apiFetch('/api/orders', { method: 'POST', body: checked.payload });

    request
      .then(function (res) {
        state.lastOrder = res.order;
        state.lastPhoneLast4 = checked.phoneLast4;
        showComplete(res.order);
        refreshConfigSilently();
        scrollToPanel(els.panelOrder);
      })
      .catch(function (err) {
        if (err && err.code === 'closed') {
          C.toast(err.message || '신청이 마감됐어요.');
          refreshConfigSilently();
          return;
        }
        if (err && err.field) {
          showFieldError(err.field, err.message);
          focusField(err.field);
        }
        C.toast((err && err.message) || '신청을 접수하지 못했어요. 잠시 후 다시 시도해 주세요.');
      })
      .then(function () {
        state.submitting = false;
        els.submitBtn.classList.remove('is-loading');
        if (state.config && !C.isClosed(state.config)) {
          els.submitBtn.disabled = false;
        }
        els.submitLabel.textContent = state.config && C.isClosed(state.config) ? '신청 마감' : '신청하기';
      });
  }

  function scrollToPanel(el) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      el.scrollIntoView();
    }
  }

  function summaryRow(label, value, extraClass) {
    return (
      '<div class="summary-row' +
      (extraClass ? ' ' + extraClass : '') +
      '"><dt>' +
      C.escapeHtml(label) +
      '</dt><dd>' +
      C.escapeHtml(value) +
      '</dd></div>'
    );
  }

  function showComplete(order) {
    var config = state.config || {};
    els.completeCode.textContent = order.orderCode;
    els.completeAmount.textContent = C.won(order.totalAmount);

    var q = C.quantityBreakdown(order);
    var unitPrice = Number(order.unitPrice) || Number(config.price) || 0;
    var itemTotal = order.itemTotal !== undefined && order.itemTotal !== null ? Number(order.itemTotal) : q.paidQty * unitPrice;
    var discountAmount = Number(order.discountAmount) || 0;
    var shippingFee = Number(order.shippingFee) || 0;

    els.completeSummary.innerHTML =
      summaryRow('닉네임', order.name) +
      summaryRow('수량', C.quantityText(order), 'is-qty') +
      summaryRow('수령 방법', C.deliveryFullLabel(order)) +
      summaryRow('상품 금액', q.paidQty + '개 × ' + C.won(unitPrice) + ' = ' + C.won(itemTotal)) +
      (q.freeQty > 0 ? summaryRow('2+1 증정', q.freeQty + '개 무료 (-' + C.won(discountAmount) + ')', 'is-free') : '') +
      summaryRow('배송비', shippingFee > 0 ? C.won(shippingFee) : '무료') +
      summaryRow('입금할 금액', C.won(order.totalAmount), 'is-amount') +
      summaryRow('신청 일시', C.formatDateTime(order.createdAt, true));

    var bankName = (config.bankName || '').trim();
    var bankAccount = (config.bankAccount || '').trim();
    var bankHolder = (config.bankHolder || '').trim();

    setTextOrPlaceholder(els.bankName, bankName, '-');
    setTextOrPlaceholder(els.bankAccount, bankAccount, '계좌 정보는 관리자 설정에서 입력해 주세요');
    setTextOrPlaceholder(els.bankHolder, bankHolder, '-');
    els.bankDepositor.textContent = order.depositorName || order.name;

    if (!bankAccount) {
      els.copyAccountBtn.disabled = true;
      els.copyAccountBtn.textContent = '계좌번호 준비 중';
    } else {
      els.copyAccountBtn.disabled = false;
      els.copyAccountBtn.textContent = '계좌번호 복사';
    }

    els.orderForm.hidden = true;
    els.orderComplete.hidden = false;
  }

  function setTextOrPlaceholder(el, value, placeholder) {
    if (value) {
      el.textContent = value;
      el.classList.remove('is-placeholder');
    } else {
      el.textContent = placeholder;
      el.classList.add('is-placeholder');
    }
  }

  function showOrderForm() {
    els.orderComplete.hidden = true;
    els.orderForm.hidden = false;
    if (state.config) renderConfig();
    updateTotals(false);
    scrollToPanel(els.panelOrder);
  }

  /* ---------- 탭 ---------- */

  function switchTab(name, focusTab) {
    state.tab = name === 'lookup' ? 'lookup' : 'order';
    var isOrder = state.tab === 'order';

    els.tabBtnOrder.classList.toggle('is-active', isOrder);
    els.tabBtnLookup.classList.toggle('is-active', !isOrder);
    els.tabBtnOrder.setAttribute('aria-selected', isOrder ? 'true' : 'false');
    els.tabBtnLookup.setAttribute('aria-selected', isOrder ? 'false' : 'true');
    els.tabBtnOrder.setAttribute('tabindex', isOrder ? '0' : '-1');
    els.tabBtnLookup.setAttribute('tabindex', isOrder ? '-1' : '0');

    els.panelOrder.hidden = !isOrder;
    els.panelLookup.hidden = isOrder;

    if (focusTab) (isOrder ? els.tabBtnOrder : els.tabBtnLookup).focus();
  }

  /* ---------- 내 신청 확인 ---------- */

  function clearLookupError() {
    els.lookupError.textContent = '';
    els.lookupError.hidden = true;
    var wrap = document.querySelector('[data-field="lookupName"]');
    if (wrap) wrap.classList.remove('has-error');
    var wrap2 = document.querySelector('[data-field="lookupLast4"]');
    if (wrap2) wrap2.classList.remove('has-error');
  }

  function lookupRun(event) {
    if (event) event.preventDefault();
    clearLookupError();

    var name = els.lookupName.value.trim().replace(/\s+/g, ' ');
    var last4 = els.lookupLast4.value.replace(/\D/g, '').slice(0, 4);

    if (!name) {
      els.lookupError.textContent = '닉네임을 입력해 주세요.';
      els.lookupError.hidden = false;
      els.lookupName.focus();
      return;
    }
    if (!/^\d{4}$/.test(last4)) {
      els.lookupError.textContent = '연락처 뒷자리 4자리를 입력해 주세요.';
      els.lookupError.hidden = false;
      els.lookupLast4.focus();
      return;
    }

    els.lookupBtn.disabled = true;
    els.lookupBtnLabel.innerHTML = '<span class="spinner" aria-hidden="true"></span>조회 중...';
    els.lookupResult.innerHTML = '<p class="lookup-loading">신청 내역을 찾고 있어요...</p>';

    var request =
      state.mode === 'demo'
        ? D.lookup(name, last4)
        : apiFetch('/api/lookup', { method: 'POST', body: { name: name, phoneLast4: last4 } });

    // 설정(입금 계좌 포함)은 비공개 D1에서만 가져옵니다. 아직 못 불러왔으면 조회와 함께 다시 시도해요.
    var configReady = state.config
      ? Promise.resolve(state.config)
      : fetchConfig()
          .then(function (config) {
            state.config = config;
            renderConfig();
            updateTotals(false);
            return config;
          })
          .catch(function () {
            return null;
          });

    Promise.all([request, configReady])
      .then(function (results) {
        var res = results[0];
        renderLookupResults(name, res.orders || []);
      })
      .catch(function (err) {
        els.lookupResult.innerHTML = '';
        els.lookupError.textContent = (err && err.message) || '조회하지 못했어요. 잠시 후 다시 시도해 주세요.';
        els.lookupError.hidden = false;
        if (err && err.field === 'phoneLast4') {
          var wrap = document.querySelector('[data-field="lookupLast4"]');
          if (wrap) wrap.classList.add('has-error');
        } else if (err && err.field === 'name') {
          var wrap2 = document.querySelector('[data-field="lookupName"]');
          if (wrap2) wrap2.classList.add('has-error');
        }
      })
      .then(function () {
        els.lookupBtn.disabled = false;
        els.lookupBtnLabel.textContent = '신청 내역 조회';
      });
  }

  function orderCalcText(order) {
    var q = C.quantityBreakdown(order);
    var unitPrice = Number(order.unitPrice) || Number(state.config && state.config.price) || 0;
    var itemTotal = order.itemTotal !== undefined && order.itemTotal !== null ? Number(order.itemTotal) : q.paidQty * unitPrice;
    var parts = ['결제 ' + q.paidQty + '개 × ' + C.won(unitPrice) + ' = ' + C.won(itemTotal)];
    if (q.freeQty > 0) parts.push('2+1 증정 ' + q.freeQty + '개 무료 (-' + C.won(order.discountAmount || 0) + ')');
    if (Number(order.shippingFee) > 0) parts.push('배송비 ' + C.won(order.shippingFee));
    else if (order.deliveryType === 'other') parts.push('배송비 무료');
    return parts.join(' · ');
  }

  // 입금 대기 주문 카드에만 표시하는 입금 계좌 박스 (계좌 정보는 /api/config → D1 settings)
  function orderBankHtml(order) {
    if (order.status !== 'pending') return '';
    var config = state.config || {};
    var bankName = String(config.bankName || '').trim();
    var bankAccount = String(config.bankAccount || '').trim();
    var bankHolder = String(config.bankHolder || '').trim();
    if (!bankAccount) return '';

    var depositor = order.depositorName || order.name || '';
    return (
      '<div class="order-bank">' +
      '<div class="order-bank-head">' +
      '<span>입금 계좌</span>' +
      '<button type="button" class="btn-copy order-bank-copy" data-copy-account="' +
      C.escapeHtml(bankAccount) +
      '">복사</button>' +
      '</div>' +
      '<div class="order-bank-line">' +
      (bankName ? '<span class="order-bank-name">' + C.escapeHtml(bankName) + '</span>' : '') +
      '<strong class="order-bank-account">' +
      C.escapeHtml(bankAccount) +
      '</strong>' +
      (bankHolder ? '<span class="order-bank-holder">예금주 ' + C.escapeHtml(bankHolder) + '</span>' : '') +
      '</div>' +
      '<p class="order-bank-amount">입금 금액 <strong>' +
      C.escapeHtml(C.won(order.totalAmount)) +
      '</strong>' +
      (depositor ? ' · 입금자명 <span class="order-bank-depositor">' + C.escapeHtml(depositor) + '</span>' : '') +
      '</p>' +
      '</div>'
    );
  }

  function renderLookupResults(name, orders) {
    if (!orders.length) {
      els.lookupResult.innerHTML =
        '<div class="empty-state">' +
        '<span class="empty-emoji" aria-hidden="true">🔎</span>' +
        '<strong>일치하는 신청 내역이 없어요</strong>' +
        '닉네임과 연락처 뒷자리 4자리를 다시 확인해 주세요.<br />닉네임은 신청할 때 적은 그대로 입력해요.' +
        '</div>';
      return;
    }

    var html =
      '<p class="lookup-summary">🔎 <strong>' +
      C.escapeHtml(name) +
      '</strong> 님의 신청 내역 <strong>' +
      orders.length +
      '건</strong></p>';

    orders.forEach(function (order) {
      var meta = C.STATUS_META[order.status] || C.STATUS_META.pending;
      html +=
        '<article class="order-card">' +
        '<div class="order-card-top">' +
        '<span class="order-code">' +
        C.escapeHtml(order.orderCode) +
        '</span>' +
        '<span class="status-badge ' +
        meta.className +
        '">' +
        C.escapeHtml(meta.label) +
        '</span>' +
        '</div>' +
        '<dl class="order-meta">' +
        '<div class="meta-wide"><dt>수량</dt><dd>' +
        C.escapeHtml(C.quantityText(order)) +
        '</dd></div>' +
        '<div class="meta-wide"><dt>수령 방법</dt><dd>' +
        C.escapeHtml(C.deliveryFullLabel(order)) +
        '</dd></div>' +
        '<div><dt>합계 금액</dt><dd>' +
        C.escapeHtml(C.won(order.totalAmount)) +
        '</dd></div>' +
        '<div><dt>입금자명</dt><dd>' +
        C.escapeHtml(order.depositorName || '-') +
        '</dd></div>' +
        '<div><dt>신청 일시</dt><dd>' +
        C.escapeHtml(C.formatDateTime(order.createdAt)) +
        '</dd></div>' +
        '</dl>' +
        '<p class="order-calc">' +
        C.escapeHtml(orderCalcText(order)) +
        '</p>' +
        orderBankHtml(order) +
        (order.memo ? '<p class="order-memo">메모 · ' + C.escapeHtml(order.memo) + '</p>' : '') +
        '<p class="order-help">' +
        C.escapeHtml(meta.hint) +
        '</p>' +
        '</article>';
    });

    els.lookupResult.innerHTML = html;
  }

  /* ---------- 사진 갤러리 ---------- */

  function bindGallery() {
    var main = els.heroPhotoImg;
    if (!main) return;
    var thumbs = document.querySelectorAll('.photo-thumb');
    Array.prototype.forEach.call(thumbs, function (thumb) {
      thumb.addEventListener('click', function () {
        if (thumb.classList.contains('is-active')) return;
        var src = thumb.getAttribute('data-src');
        var alt = thumb.getAttribute('data-alt') || '';
        Array.prototype.forEach.call(thumbs, function (t) {
          var active = t === thumb;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        main.classList.add('is-swapping');
        var preloader = new Image();
        var swap = function () {
          main.src = src;
          main.alt = alt;
          main.classList.remove('is-swapping');
        };
        preloader.onload = swap;
        preloader.onerror = swap;
        preloader.src = src;
      });
    });
  }

  /* ---------- 이벤트 연결 ---------- */

  function bindEvents() {
    els.tabBtnOrder.addEventListener('click', function () {
      switchTab('order');
    });
    els.tabBtnLookup.addEventListener('click', function () {
      switchTab('lookup');
    });
    [els.tabBtnOrder, els.tabBtnLookup].forEach(function (btn) {
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        var next = btn === els.tabBtnOrder ? 'lookup' : 'order';
        switchTab(next, true);
      });
    });

    els.retryLoadBtn.addEventListener('click', function () {
      detectMode().then(function (mode) {
        state.mode = mode;
        els.previewBadge.hidden = mode !== 'demo';
        loadConfig();
      });
    });

    // 수량: − / 직접 입력 / + / 빠른 선택 칩
    els.qtyMinus.addEventListener('click', function () {
      setQty(state.qty - 1, true);
    });
    els.qtyPlus.addEventListener('click', function () {
      setQty(state.qty + 1, true);
    });
    els.qtyInput.addEventListener('input', handleQtyInput);
    els.qtyInput.addEventListener('blur', handleQtyBlur);
    els.qtyInput.addEventListener('change', handleQtyBlur);
    els.qtyChips.addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.qty-chip') : null;
      if (!chip || chip.disabled) return;
      setQty(Number(chip.getAttribute('data-qty')), true);
    });

    var radios = document.querySelectorAll('input[name="deliveryType"]');
    Array.prototype.forEach.call(radios, function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) applyDelivery(radio.value);
      });
    });

    els.placeSeolleung.addEventListener('change', function () {
      clearFieldError('pickupPlaces');
    });
    els.placeSeoul.addEventListener('change', function () {
      clearFieldError('pickupPlaces');
    });

    els.nameInput.addEventListener('input', function () {
      clearFieldError('name');
      if (els.sameAsName.checked) {
        els.depositorInput.value = els.nameInput.value.trim();
      }
    });
    els.phoneInput.addEventListener('input', function () {
      clearFieldError('phone');
      var formatted = formatPhoneInput(els.phoneInput.value);
      if (els.phoneInput.value !== formatted) els.phoneInput.value = formatted;
    });
    els.addressInput.addEventListener('input', function () {
      clearFieldError('address');
    });
    els.depositorInput.addEventListener('input', function () {
      clearFieldError('depositorName');
    });
    els.memoInput.addEventListener('input', function () {
      clearFieldError('memo');
    });
    els.privacyCheck.addEventListener('change', function () {
      clearFieldError('privacyAgreed');
    });

    els.sameAsName.addEventListener('change', function () {
      if (els.sameAsName.checked) {
        els.depositorInput.value = els.nameInput.value.trim();
        els.depositorInput.readOnly = true;
      } else {
        els.depositorInput.readOnly = false;
        els.depositorInput.focus();
      }
      clearFieldError('depositorName');
    });

    els.orderForm.addEventListener('submit', submitOrder);

    els.lookupLast4.addEventListener('input', function () {
      var digits = els.lookupLast4.value.replace(/\D/g, '').slice(0, 4);
      if (els.lookupLast4.value !== digits) els.lookupLast4.value = digits;
      clearLookupError();
    });
    els.lookupName.addEventListener('input', clearLookupError);
    els.lookupForm.addEventListener('submit', lookupRun);

    // 조회 결과 카드의 '복사' 버튼 (이벤트 위임)
    els.lookupResult.addEventListener('click', function (event) {
      var target = event.target;
      while (target && target !== els.lookupResult && !(target.getAttribute && target.getAttribute('data-copy-account'))) {
        target = target.parentNode;
      }
      if (!target || target === els.lookupResult) return;
      var account = target.getAttribute('data-copy-account') || '';
      if (!account) return;
      C.copyText(account).then(function (ok) {
        if (!ok) {
          C.toast('복사가 안 됐어요. 계좌번호를 길게 눌러 복사해 주세요.');
          return;
        }
        C.toast('계좌번호를 복사했어요: ' + account);
        if (target.classList) {
          var label = target.textContent;
          target.textContent = '복사됨!';
          target.classList.add('is-copied');
          setTimeout(function () {
            if (target.isConnected) {
              target.textContent = label;
              target.classList.remove('is-copied');
            }
          }, 1600);
        }
      });
    });

    els.copyCodeBtn.addEventListener('click', function () {
      var code = els.completeCode.textContent;
      C.copyText(code).then(function (ok) {
        C.toast(ok ? '신청번호를 복사했어요: ' + code : '복사가 안 됐어요. 신청번호를 길게 눌러 복사해 주세요.');
      });
    });
    els.copyAccountBtn.addEventListener('click', function () {
      var account = (state.config && state.config.bankAccount) || '';
      if (!account) return;
      C.copyText(account).then(function (ok) {
        C.toast(ok ? '계좌번호를 복사했어요: ' + account : '복사가 안 됐어요. 계좌번호를 길게 눌러 복사해 주세요.');
      });
    });

    els.goLookupBtn.addEventListener('click', function () {
      if (state.lastOrder) {
        els.lookupName.value = state.lastOrder.name;
        els.lookupLast4.value = state.lastPhoneLast4 || '';
      }
      switchTab('lookup');
      scrollToPanel(els.panelLookup);
      if (els.lookupName.value && els.lookupLast4.value.length === 4) {
        lookupRun();
      }
    });
    els.newOrderBtn.addEventListener('click', function () {
      els.orderForm.reset();
      state.qty = 1;
      els.sameAsName.checked = false;
      els.depositorInput.readOnly = false;
      els.placeSeolleung.checked = true;
      els.placeSeoul.checked = false;
      applyDelivery('direct');
      clearOrderErrors();
      showOrderForm();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.config) {
        refreshConfigSilently();
      }
    });
  }

  function init() {
    cacheEls();
    bindGallery();
    bindEvents();
    detectMode().then(function (mode) {
      state.mode = mode;
      if (mode === 'demo') els.previewBadge.hidden = false;
      loadConfig();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
