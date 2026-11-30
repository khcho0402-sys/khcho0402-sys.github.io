/* ============================================================
   LUDEN AUCTION — 앱 로직 (app.js) v2
   ============================================================ */
(function () {
  'use strict';

  var DB = window.LudenDB;
  var CFG = DB.config;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var KRW = new Intl.NumberFormat('ko-KR');
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  var money = function (n) { return KRW.format(Math.round(n || 0)); };

  var state = {
    auctions: [],
    bids: {},
    filter: 'all',
    activeLot: null,
    identity: loadIdentity(),
    myBids: loadMyBids(),
    lastBidAt: 0,
    timer: null,
    pollTimer: null
  };

  /* ---------------- identity / my bids memory ---------------- */
  function loadIdentity() {
    try {
      var raw = localStorage.getItem('luden.identity');
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { name: '', contact: '', type: 'phone' };
  }
  function saveIdentity(id) {
    state.identity = id;
    try { localStorage.setItem('luden.identity', JSON.stringify(id)); } catch (e) {}
  }
  function loadMyBids() {
    try {
      var raw = localStorage.getItem('luden.mybids');
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function rememberMyBid(id) {
    state.myBids = (state.myBids || []).concat([id]).slice(-40);
    try { localStorage.setItem('luden.mybids', JSON.stringify(state.myBids)); } catch (e) {}
  }
  function isMine(b) {
    return !!(b && (b.mine || (state.myBids || []).indexOf(b.id) !== -1));
  }

  /* ---------------- time ---------------- */
  function remainMs(endAt) { return new Date(endAt).getTime() - Date.now(); }

  function fmtRemain(ms) {
    if (ms <= 0) return { text: '마감', ended: true };
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400);
    var h = Math.floor((s % 86400) / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    if (d > 0) return { text: d + '일 ' + pad(h) + ':' + pad(m) + ':' + pad(sec), ended: false };
    return { text: pad(h) + ':' + pad(m) + ':' + pad(sec), ended: false };
  }

  function timeAgo(iso) {
    var diff = Math.max(0, Date.now() - new Date(iso).getTime());
    var m = Math.floor(diff / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    var h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    return Math.floor(h / 24) + '일 전';
  }

  /* ---------------- data helpers ---------------- */
  function bidsOf(id) { return state.bids[id] || []; }

  // 운영자가 수동 마감한 매물(status='ended')도 마감으로 본다.
  function remainOf(a) {
    if (a.ended || a.status === 'ended') return { text: '마감', ended: true };
    return fmtRemain(remainMs(a.endAt));
  }

  function endAttr(a) {
    return (a.ended || a.status === 'ended') ? '' : ' data-end="' + a.endAt + '"';
  }

  function decorate(a) {
    var bids = bidsOf(a.id);
    var current = bids.length ? bids[bids.length - 1].amount : a.currentPrice;
    return Object.assign({}, a, {
      bidCount: Math.max(a.bidCount || 0, bids.length),
      currentPrice: current,
      ended: a.status === 'ended' || new Date(a.endAt).getTime() <= Date.now()
    });
  }

  function lotById(id) {
    var a = state.auctions.filter(function (x) { return x.id === id; })[0];
    return a ? decorate(a) : null;
  }

  async function reloadAll() {
    var auctions = await DB.listAuctions();
    var allBids = await DB.listAllBids();
    var byLot = {};
    auctions.forEach(function (a) { byLot[a.id] = []; });
    allBids.forEach(function (b) {
      if (!byLot[b.auctionId]) byLot[b.auctionId] = [];
      byLot[b.auctionId].push(b);
    });
    Object.keys(byLot).forEach(function (k) {
      byLot[k].sort(function (x, y) { return new Date(x.createdAt) - new Date(y.createdAt); });
    });
    state.auctions = auctions;
    state.bids = byLot;
  }

  /* ---------------- card rendering ---------------- */
  function lotNoOf(a) {
    if (a && a.lotNo) return pad(a.lotNo);
    for (var i = 0; i < state.auctions.length; i++) {
      if (state.auctions[i].id === a.id) return pad(i + 1);
    }
    return '01';
  }

  function cardHTML(a) {
    var r = remainOf(a);
    var urgent = !r.ended && remainMs(a.endAt) < 1000 * 60 * 60 * 3;
    return [
      '<button class="card' + (r.ended ? ' is-ended' : '') + '" type="button" data-open-lot="' + a.id + '" aria-label="' + esc(a.brand + ' ' + a.title) + ' 상세 보기">',
        '<div class="card-head">',
          '<span class="lot-no"><span>LOT</span>' + lotNoOf(a) + '</span>',
          '<span class="grade">등급 <b>' + esc(a.condition) + '</b></span>',
        '</div>',
        '<div class="card-media">',
          '<img src="' + esc(a.image || 'assets/item-01.jpg') + '" alt="' + esc(a.brand + ' ' + a.title) + ' 상품 사진" loading="lazy" width="1200" height="900">',
          a.isDemo ? '<span class="demo-flag">예시</span>' : '',
        '</div>',
        '<div class="card-body">',
          '<p class="card-brand">' + esc(a.brand) + '</p>',
          '<h3 class="card-name">' + esc(a.title) + '</h3>',
          '<div class="card-price-row">',
            '<div>',
              '<p class="card-price-label">' + (r.ended ? '낙찰가' : '현재 호가') + '</p>',
              '<p class="card-price">' + money(a.currentPrice) + '<small>원</small></p>',
            '</div>',
            '<div class="card-clock' + (urgent ? ' urgent' : '') + '">',
              '<p class="clock-label">남은 시간</p>',
              '<span class="t"' + endAttr(a) + '>' + r.text + '</span>',
            '</div>',
          '</div>',
        '</div>',
        '<div class="card-foot">',
          '<span class="bids">입찰 <b>' + a.bidCount + '</b>회</span>',
          '<span class="card-cta">' + (r.ended ? '마감' : '입찰 참여') + '<span class="arrow">→</span></span>',
        '</div>',
      '</button>'
    ].join('');
  }

  function renderGrid() {
    var grid = $('#auctionGrid');
    var list = state.auctions.map(decorate).filter(function (a) {
      return state.filter === 'all' || a.category === state.filter;
    });
    if (!list.length) {
      grid.innerHTML = '<p class="history-empty">지금은 이 카테고리에 진행 중인 경매가 없습니다. 새 매물이 승인되면 바로 표시됩니다.</p>';
      return;
    }
    grid.innerHTML = list.map(cardHTML).join('');
  }

  /* ---------------- hero board & stats ---------------- */
  function renderHero() {
    var list = state.auctions.map(decorate);
    if (!list.length) {
      $('#heroBoard').innerHTML = '<div class="board-skeleton">지금은 진행 중인 경매가 없습니다.<br>새 매물이 승인되면 이 자리에 표시됩니다.</div>';
      $('#statLive').textContent = '0건';
      $('#statBids').textContent = '0회';
      $('#statTop').textContent = '0원';
      $('#headLiveCount').textContent = '0';
      return;
    }
    var live = list.filter(function (a) { return !a.ended; });
    var featured = (live.length ? live : list).slice().sort(function (x, y) { return y.currentPrice - x.currentPrice; })[0];
    var r = remainOf(featured);

    $('#heroBoard').innerHTML = [
      '<div class="board-img">',
        '<img src="' + esc(featured.image || 'assets/item-01.jpg') + '" alt="' + esc(featured.brand + ' ' + featured.title) + '" width="1200" height="900">',
      '</div>',
      '<div class="board-body">',
        '<div class="board-eyebrow">',
          '<span>Featured · Lot ' + lotNoOf(featured) + '</span>',
          '<span class="board-live"><span class="live-dot"></span>' + (r.ended ? 'Closed' : 'Live') + '</span>',
        '</div>',
        '<p class="board-brand">' + esc(featured.brand) + '</p>',
        '<p class="board-name">' + esc(featured.title) + '</p>',
        '<div class="board-meta">',
          '<div>',
            '<p class="board-price-label">' + (r.ended ? '낙찰가' : '현재 호가') + '</p>',
            '<p class="board-price">' + money(featured.currentPrice) + '<small>원</small></p>',
          '</div>',
          '<div class="board-clock">',
            '<p class="clock-label">남은 시간</p>',
            '<p class="clock-val"' + endAttr(featured) + '>' + r.text + '</p>',
          '</div>',
        '</div>',
        '<div class="board-foot">',
          '<span>입찰 <b>' + featured.bidCount + '</b>회 · ' + esc(featured.condition) + ' 등급</span>',
          '<a class="board-cta" href="#auctions" data-open-lot="' + featured.id + '">상세 보기 →</a>',
        '</div>',
      '</div>'
    ].join('');

    $('#statLive').textContent = live.length + '건';
    var totalBids = 0, top = 0;
    list.forEach(function (a) { totalBids += a.bidCount; top = Math.max(top, a.currentPrice); });
    $('#statBids').textContent = totalBids + '회';
    $('#statTop').textContent = money(top) + '원';
    $('#headLiveCount').textContent = live.length;
  }

  /* ---------------- countdown ticker ---------------- */
  function tick() {
    var nodes = $$('[data-end]');
    var now = Date.now();
    nodes.forEach(function (el) {
      var end = new Date(el.getAttribute('data-end')).getTime();
      var r = fmtRemain(end - now);
      if (el.textContent !== r.text) el.textContent = r.text;
      var clock = el.closest('.card-clock, .detail-clock');
      if (clock) clock.classList.toggle('urgent', !r.ended && end - now < 1000 * 60 * 60 * 3);
    });
    if (now - (tick._lastCheck || 0) > 60000) {
      tick._lastCheck = now;
      var anyEnded = state.auctions.some(function (a) { return remainMs(a.endAt) <= 0; });
      if (anyEnded) renderGrid();
    }
  }

  /* ---------------- detail modal ---------------- */
  function specRow(k, v) { return '<div><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>'; }

  function detailHTML(a, opts) {
    opts = opts || {};
    var bids = bidsOf(a.id).slice().reverse();
    var r = remainOf(a);
    var range = DB.bidRange(a.currentPrice);
    var id = state.identity;

    var history = bids.length
      ? bids.map(function (b) {
          var mine = isMine(b);
          return [
            '<li class="' + (mine ? 'is-mine' : '') + '">',
              '<span class="history-who"><span class="dotmark"></span>' + esc(b.name) + (mine ? ' <span class="history-mine-tag">내 입찰</span>' : '') + '</span>',
              '<span class="history-amount">' + money(b.amount) + '원</span>',
              '<span class="history-time">' + timeAgo(b.createdAt) + '</span>',
            '</li>'
          ].join('');
        }).join('')
      : '<li class="history-empty">아직 입찰이 없습니다. 첫 입찰자가 되어보세요.</li>';

    var bidBlock = r.ended
      ? '<div class="bid-done"><b>마감된 경매입니다</b><p>낙찰자에게는 판매자가 등록한 연락처로 거래 안내가 전달됩니다.</p></div>'
      : [
          '<div class="bid-box">',
            '<div class="bid-title">',
              '<h4>입찰하기</h4>',
              '<span class="bid-range-hint">가능 범위 <b>' + money(range.min) + '</b> ~ <b>' + money(range.max) + '</b>원</span>',
            '</div>',
            '<p class="bid-range-hint">현재가 ' + money(a.currentPrice) + '원 기준 · 최소 +1% / 최대 +10%</p>',
            '<div class="bid-amount-wrap">',
              '<input type="text" inputmode="numeric" id="bidAmount" value="' + money(range.min) + '" aria-label="입찰 금액" autocomplete="off">',
              '<span class="unit">원</span>',
            '</div>',
            '<div class="quick">',
              '<button type="button" data-quick="0.01">최소 +1% <b>' + money(range.min) + '</b></button>',
              '<button type="button" data-quick="0.05">+5% <b>' + money(quickValue(a.currentPrice, 0.05, range)) + '</b></button>',
              '<button type="button" data-quick="0.10">+10% <b>' + money(range.max) + '</b></button>',
            '</div>',
            '<p class="bid-error" id="bidError" role="alert" hidden></p>',
            '<div class="who">',
              '<label class="field">',
                '<span class="field-label">실명 <i>*</i></span>',
                '<input type="text" id="bidName" maxlength="20" placeholder="입찰자 실명" value="' + esc(id.name) + '" autocomplete="name">',
              '</label>',
              '<label class="field">',
                '<span class="field-label" id="contactLabel">' + (id.type === 'kakao' ? '카카오톡 ID' : '휴대폰 번호') + ' <i>*</i></span>',
                '<input type="' + (id.type === 'kakao' ? 'text' : 'tel') + '" id="bidContact" maxlength="20" placeholder="' + (id.type === 'kakao' ? 'kakao id' : '010-0000-0000') + '" value="' + esc(id.contact) + '" autocomplete="tel">',
              '</label>',
              '<div class="contact-toggle" role="group" aria-label="연락 수단 선택">',
                '<button type="button" data-contact="phone" class="' + (id.type !== 'kakao' ? 'is-on' : '') + '">휴대폰 번호</button>',
                '<button type="button" data-contact="kakao" class="' + (id.type === 'kakao' ? 'is-on' : '') + '">카카오톡 ID</button>',
              '</div>',
            '</div>',
            '<label class="check">',
              '<input type="checkbox" id="bidAgree">',
              '<span>루덴 옥션은 <b>개인 간 명품 경매 게시판 중개 서비스</b>이며, 정품 감정·에스크로·대금 결제를 대행하지 않습니다. 입찰은 취소할 수 없고, 낙찰 후 연락 두절 시 이용이 제한될 수 있음에 동의합니다.</span>',
            '</label>',
            '<button type="button" class="btn btn-gold btn-block btn-lg bid-submit" id="bidSubmit">' + money(range.min) + '원으로 입찰하기</button>',
            '<p class="bid-foot">입찰 시 실명·연락처가 판매자에게 전달되며, 공개 화면에는 마스킹되어 표시됩니다.</p>',
          '</div>'
        ].join('');

    var badge = a.isDemo
      ? '<span class="badge badge-demo">예시 매물 · 실제 거래 아님</span>'
      : '<span class="badge badge-live">' + (r.ended ? '마감' : '진행 중') + '</span>';

    return [
      '<div class="detail-grid">',
        '<div class="detail-media">',
          badge,
          '<img src="' + esc(a.image || 'assets/item-01.jpg') + '" alt="' + esc(a.brand + ' ' + a.title) + '">',
          a.isDemo ? '<div class="detail-media-note">사이트 구조를 보여드리기 위한 예시 연출컷입니다.</div>' : '',
        '</div>',
        '<div class="detail-main">',
          '<div class="detail-head">',
            '<p class="detail-lot">Lot ' + lotNoOf(a) + '</p>',
            '<p class="board-brand">' + esc(a.brand) + '</p>',
            '<h3 id="detailTitle">' + esc(a.title) + '</h3>',
            '<p class="detail-sub">' + esc(a.subtitle || '') + (a.subtitle ? ' · ' : '') + '판매자 ' + esc(a.sellerLabel || '루덴 옥션') + '</p>',
          '</div>',
          '<div class="detail-price-box">',
            '<div class="detail-price-top">',
              '<div>',
                '<p class="label">' + (r.ended ? '낙찰가' : '현재 호가') + '</p>',
                '<p class="detail-price">' + money(a.currentPrice) + '<small>원</small></p>',
              '</div>',
              '<div class="detail-clock' + (!r.ended && remainMs(a.endAt) < 10800000 ? ' urgent' : '') + '">',
                '<p class="clock-label">남은 시간</p>',
                '<p class="clock-val"' + endAttr(a) + '>' + r.text + '</p>',
              '</div>',
            '</div>',
            '<div class="detail-sub-line">',
              '<span>시작가 <b>' + money(a.startPrice) + '원</b></span>',
              '<span>입찰 <b>' + a.bidCount + '회</b></span>',
              r.ended ? '' : '<span>최소 입찰 <b>' + money(range.min) + '원</b></span>',
            '</div>',
          '</div>',
          '<dl class="detail-spec">',
            specRow('컨디션', esc(a.condition) + ' <span class="muted-2">' + esc(a.conditionNote || '') + '</span>'),
            specRow('규격', esc(a.sizeSpec || '—')),
            specRow('구매처', esc(a.purchase || '—')),
            specRow('영수증', a.receipt ? '있음' : '없음'),
            specRow('개런티카드', a.guarantee ? '있음' : '없음'),
            specRow('구성품', esc(a.extras || '—')),
            specRow('거래 방식', esc(a.trade || '—')),
            specRow('마감', new Date(a.endAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })),
          '</dl>',
          opts.success ? '<div class="bid-done"><b>입찰이 등록되었습니다.</b><p>' + esc(opts.success.name) + ' · ' + money(opts.success.amount) + '원 · ' + (opts.success.contactType === 'kakao' ? '카카오톡' : '휴대폰') + ' 인증. 마감 시 최고가라면 낙찰자로 안내드립니다.</p></div>' : '',
          bidBlock,
          '<div class="history">',
            '<div class="history-head"><h4>입찰 히스토리</h4><span>' + a.bidCount + '건 · 최신순</span></div>',
            '<ul class="history-list">' + history + '</ul>',
          '</div>',
        '</div>',
        '<div class="detail-aside">',
          '<p class="detail-desc">' + esc(a.desc || '') + '</p>',
          '<div class="detail-aside-note">',
            '<p class="eyebrow">Notice</p>',
            '<p>루덴 옥션은 개인 간 명품 경매 <b>게시판 중개 서비스</b>입니다. 정품 감정·에스크로·대금 결제를 대행하지 않으며, 낙찰 후 거래는 판매자와 낙찰자가 직접 진행합니다.</p>',
          '</div>',
        '</div>',
      '</div>'
    ].join('');
  }

  function quickValue(current, rate, range) {
    var v = Math.round((current * (1 + rate)) / 1000) * 1000;
    return Math.max(range.min, Math.min(range.max, v));
  }

  function openDetail(id, opts) {
    var a = lotById(id);
    if (!a) return;
    state.activeLot = id;
    $('#detailBody').innerHTML = detailHTML(a, opts);
    openModal('#detailModal');
    bindBidForm(a);
    if (location.search.indexOf('lot=') === -1) {
      try { history.replaceState(null, '', location.pathname + '?lot=' + encodeURIComponent(id)); } catch (e) {}
    }
  }

  function bindBidForm(a) {
    var amount = $('#bidAmount');
    var errorEl = $('#bidError');
    var submit = $('#bidSubmit');
    if (!amount || !submit) return;

    function parseAmount() {
      return Number(String(amount.value || '').replace(/[^0-9]/g, '')) || 0;
    }
    function updateSubmitLabel() {
      var v = parseAmount();
      submit.textContent = (v ? money(v) + '원으로 입찰하기' : '입찰 금액을 입력해 주세요');
    }
    function showError(msg) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    function clearError() { errorEl.hidden = true; }

    amount.addEventListener('input', function () {
      var raw = parseAmount();
      amount.value = raw ? money(raw) : '';
      amount.dataset.raw = String(raw);
      clearError();
      updateSubmitLabel();
    });
    amount.addEventListener('focus', function () { amount.select(); });

    $$('[data-quick]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var lot = lotById(a.id);
        var range = DB.bidRange(lot.currentPrice);
        var rate = Number(btn.getAttribute('data-quick'));
        var v = rate >= 0.10 ? range.max : (rate <= 0.011 ? range.min : quickValue(lot.currentPrice, rate, range));
        amount.value = money(v);
        clearError();
        updateSubmitLabel();
        amount.focus();
      });
    });

    var contactType = state.identity.type || 'phone';
    $$('[data-contact]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        contactType = btn.getAttribute('data-contact');
        $$('[data-contact]').forEach(function (b) { b.classList.toggle('is-on', b === btn); });
        var label = $('#contactLabel');
        var input = $('#bidContact');
        label.innerHTML = (contactType === 'kakao' ? '카카오톡 ID' : '휴대폰 번호') + ' <i>*</i>';
        input.type = contactType === 'kakao' ? 'text' : 'tel';
        input.placeholder = contactType === 'kakao' ? 'kakao id' : '010-0000-0000';
        input.value = '';
        input.focus();
      });
    });

    submit.addEventListener('click', async function () {
      var lot = lotById(a.id);
      if (!lot || lot.ended) { showError('이미 마감된 경매입니다.'); return; }
      var range = DB.bidRange(lot.currentPrice);
      var v = parseAmount();
      var name = ($('#bidName').value || '').trim();
      var contact = ($('#bidContact').value || '').trim();
      var agree = $('#bidAgree').checked;

      if (!v) return showError('입찰 금액을 입력해 주세요.');
      if (v < range.min) return showError('현재가 ' + money(lot.currentPrice) + '원 기준 최소 입찰가는 ' + money(range.min) + '원(+1%)입니다.');
      if (v > range.max) return showError('현재가 ' + money(lot.currentPrice) + '원 기준 최대 입찰가는 ' + money(range.max) + '원(+10%)입니다. 한 번에 10%를 넘길 수 없습니다.');
      if (name.length < 2) return showError('실명을 2자 이상 입력해 주세요.');
      if (contactType === 'kakao') {
        if (!DB.isKakao(contact)) return showError('카카오톡 ID를 4~20자 영문·숫자로 입력해 주세요.');
      } else if (!DB.isPhone(contact)) {
        return showError('휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)');
      }
      if (!agree) return showError('중개 서비스·거래 책임 안내에 동의해 주세요.');

      submit.disabled = true;
      submit.textContent = '입찰 처리 중…';
      try {
        var bid = await DB.placeBid(a.id, { amount: v, name: name, contact: contact, contactType: contactType });
        rememberMyBid(bid.id);
        saveIdentity({ name: name, contact: contactType === 'phone' ? contact : '', type: contactType });
        state.lastBidAt = Date.now();
        await reloadAll();
        renderGrid();
        renderHero();
        openDetail(a.id, { success: bid });
        toast(money(v) + '원 입찰이 등록되었습니다.');
      } catch (err) {
        submit.disabled = false;
        updateSubmitLabel();
        showError((err && err.message) || '입찰 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      }
    });

    updateSubmitLabel();
  }

  /* ---------------- modal plumbing ---------------- */
  var lastFocus = null;

  function openModal(sel) {
    var m = $(sel);
    if (!m) return;
    lastFocus = document.activeElement;
    m.hidden = false;
    document.body.classList.add('modal-open');
    var panel = $('.modal-panel', m);
    if (panel) panel.scrollTop = 0;
    setTimeout(function () {
      var focusable = $('.modal-x', m) || panel;
      if (focusable) focusable.focus({ preventScroll: true });
    }, 40);
  }

  function closeModal(sel) {
    var m = typeof sel === 'string' ? $(sel) : sel;
    if (!m || m.hidden) return;
    m.hidden = true;
    if (m.id === 'detailModal') {
      state.activeLot = null;
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }
    if (!$$('.modal:not([hidden])').length) document.body.classList.remove('modal-open');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
  }

  function openRegister() {
    closeModal('#detailModal');
    $('#regFormView').hidden = false;
    $('#regDoneView').hidden = true;
    openModal('#registerModal');
  }

  /* ---------------- registration ---------------- */
  var photoFile = null;
  var photoData = null;
  var photoName = '';

  function bindRegister() {
    var form = $('#registerForm');
    var photoInput = $('#regPhoto');
    var priceInput = $('#regStart');
    var brandSelect = $('#regBrand');
    var brandCustomWrap = $('#regBrandCustomWrap');
    var brandCustom = $('#regBrandCustom');

    // 등록비 안내 문구/링크
    var feeNote = $('#feeAccount');
    if (feeNote) {
      feeNote.innerHTML = (CFG.FEE_ACCOUNT
        ? '입금 계좌 : ' + esc(CFG.FEE_ACCOUNT)
        : '입금 계좌 : ' + esc(CFG.FEE_ACCOUNT_NOTE));
    }
    var doneAccount = $('#doneAccount');
    if (doneAccount) {
      doneAccount.innerHTML = (CFG.FEE_ACCOUNT
        ? '입금 계좌 : ' + esc(CFG.FEE_ACCOUNT)
        : '등록비 입금 계좌는 접수 후 문자로 안내드립니다.') +
        '<br>문의 : ' + esc(CFG.CONTACT_PHONE) + ' (문자 가능) · ' + esc(CFG.CONTACT_EMAIL);
    }
    var contactBox = $('#doneContact');
    if (contactBox) {
      var links = [];
      links.push('<a class="done-link" href="sms:' + esc(CFG.CONTACT_PHONE.replace(/[^0-9+]/g, '')) + '">문자 보내기</a>');
      links.push('<a class="done-link" href="mailto:' + esc(CFG.CONTACT_EMAIL) + '">메일 보내기</a>');
      if (CFG.CONTACT_KAKAO) links.push('<a class="done-link" href="' + esc(CFG.CONTACT_KAKAO) + '" target="_blank" rel="noopener">카카오톡 문의</a>');
      if (CFG.LITTLY_URL) links.push('<a class="done-link" href="' + esc(CFG.LITTLY_URL) + '" target="_blank" rel="noopener">카드 결제로 등록비 내기</a>');
      contactBox.innerHTML = links.join('');
    }

    brandSelect.addEventListener('change', function () {
      var isCustom = brandSelect.value === '__custom__';
      brandCustomWrap.hidden = !isCustom;
      if (isCustom) brandCustom.focus();
      else brandCustom.value = '';
    });

    photoInput.addEventListener('change', function () {
      var file = photoInput.files && photoInput.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) { regError('이미지 파일만 올릴 수 있습니다.'); return; }
      if (file.size > CFG.MAX_PHOTO_MB * 1024 * 1024) { regError('사진은 ' + CFG.MAX_PHOTO_MB + 'MB 이하로 올려주세요.'); return; }
      photoFile = file;
      photoName = file.name;
      var reader = new FileReader();
      reader.onload = function (e) {
        photoData = e.target.result;
        $('#uploadImg').src = photoData;
        $('#uploadEmpty').hidden = true;
        $('#uploadPreview').hidden = false;
        regError('');
      };
      reader.readAsDataURL(file);
    });

    $('#uploadChange').addEventListener('click', function () { photoInput.click(); });

    priceInput.addEventListener('input', function () {
      var raw = Number(String(priceInput.value).replace(/[^0-9]/g, '')) || 0;
      priceInput.value = raw ? money(raw) : '';
    });

    var phoneInput = $('#regPhone');
    phoneInput.addEventListener('input', function () {
      var d = String(phoneInput.value).replace(/[^0-9]/g, '').slice(0, 11);
      if (d.length > 7) phoneInput.value = d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
      else if (d.length > 3) phoneInput.value = d.slice(0, 3) + '-' + d.slice(3);
      else phoneInput.value = d;
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      regError('');
      var brand = $('#regBrand').value;
      if (brand === '__custom__') brand = ($('#regBrandCustom').value || '').trim();
      var title = $('#regName').value.trim();
      var category = ($('#regCategory') && $('#regCategory').value) || 'bag';
      var grade = $('#regGrade').value;
      var start = Number(String($('#regStart').value).replace(/[^0-9]/g, '')) || 0;
      var payer = $('#regPayer').value.trim();
      var phone = $('#regPhone').value.replace(/[^0-9]/g, '');
      var agree = $('#regAgree').checked;

      if (!photoFile) return regError('상품 사진을 올려주세요.');
      if (!brand) return regError('브랜드를 선택하거나 직접 입력해 주세요.');
      if (title.length < 2) return regError('상품명을 입력해 주세요.');
      if (!grade) return regError('컨디션 등급을 선택해 주세요.');
      if (start < 10000) return regError('시작가는 10,000원 이상으로 입력해 주세요.');
      if (start > 500000000) return regError('시작가는 5억 원 이하로 입력해 주세요.');
      if (payer.length < 1) return regError('입금자명을 입력해 주세요.');
      if (!DB.isPhone(phone)) return regError('연락처를 정확히 입력해 주세요. (예: 010-1234-5678)');
      if (!agree) return regError('중개 서비스·거래 책임 안내에 동의해 주세요.');

      var btn = $('#regSubmit');
      btn.disabled = true;
      btn.textContent = '사진 업로드 중…';

      var payload = {
        brand: brand,
        title: title,
        category: category,
        sizeSpec: $('#regSize').value.trim(),
        condition: grade,
        purchase: $('#regStore').value.trim(),
        receipt: $('#regReceipt').value === '있음',
        guarantee: $('#regWarranty').value === '있음',
        trade: $('#regTrade').value,
        startPrice: start,
        durationHours: Number($('#regDuration').value),
        desc: $('#regDesc').value.trim(),
        sellerName: payer,
        sellerContact: $('#regPhone').value
      };

      try {
        payload.imageUrl = await DB.uploadPhoto(photoFile);
        btn.textContent = '접수 중…';
        var saved = await DB.submitListing(payload);
        renderDone(payload, saved);
        $('#regFormView').hidden = true;
        $('#regDoneView').hidden = false;
        $('#registerModal .modal-panel').scrollTop = 0;
        form.reset();
        $('#regBrandCustomWrap').hidden = true;
        photoFile = null; photoData = null; photoName = '';
        $('#uploadPreview').hidden = true;
        $('#uploadEmpty').hidden = false;
        toast('등록 접수가 완료되었습니다.');
      } catch (err) {
        regError((err && err.message) || '신청 접수에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      } finally {
        btn.disabled = false;
        btn.textContent = '등록 신청하기 · ' + money(CFG.FEE_KRW) + '원';
      }
    });

    function regError(msg) {
      var el = $('#regError');
      el.textContent = msg;
      el.hidden = !msg;
      if (msg) $('#registerModal .modal-panel').scrollTop = $('#registerModal .modal-panel').scrollHeight;
    }
  }

  function renderDone(payload, saved) {
    var rows = [
      ['브랜드', payload.brand],
      ['상품명', payload.title],
      ['컨디션', payload.condition + ' 등급'],
      ['시작가', money(payload.startPrice) + '원'],
      ['경매 기간', payload.durationHours + '시간'],
      ['거래 방식', payload.trade],
      ['입금자명', payload.sellerName],
      ['연락처', payload.sellerContact],
      ['등록비', money(CFG.FEE_KRW) + '원 (오픈 특가)'],
      ['접수번호', (saved && saved.receipt_no) || '—']
    ];
    $('#regReceiptBox').innerHTML = rows.map(function (r) {
      return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
    }).join('');
  }

  /* ---------------- toast ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('is-on'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-on');
      setTimeout(function () { el.hidden = true; }, 260);
    }, 3200);
  }

  /* ---------------- events ---------------- */
  function bindGlobal() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      var lotTrigger = t.closest('[data-open-lot]');
      if (lotTrigger) {
        e.preventDefault();
        openDetail(lotTrigger.getAttribute('data-open-lot'));
        return;
      }
      if (t.closest('[data-open-register]')) {
        e.preventDefault();
        openRegister();
        return;
      }
      if (t.closest('[data-close-modal]')) {
        e.preventDefault();
        var modal = t.closest('.modal');
        if (modal) closeModal(modal);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var open = $$('.modal:not([hidden])');
        if (open.length) closeModal(open[open.length - 1]);
      }
      if (e.key === 'Tab') {
        var open = $$('.modal:not([hidden])');
        if (!open.length) return;
        var panel = $('.modal-panel', open[open.length - 1]);
        var f = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', panel)
          .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    $$('#filters .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.filter = chip.getAttribute('data-filter');
        $$('#filters .chip').forEach(function (c) {
          var on = c === chip;
          c.classList.toggle('is-on', on);
          c.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderGrid();
      });
    });

    window.addEventListener('scroll', function () {
      $('#siteHead').classList.toggle('is-scrolled', window.scrollY > 8);
    }, { passive: true });

    // 다른 탭/기기에서 입찰이 들어오면 반영
    DB.subscribe(async function (msg) {
      if (msg && (msg.type === 'listing' || msg.type === 'reset')) return;
      if (state.lastBidAt && Date.now() - state.lastBidAt < 4000) return;
      await reloadAll();
      renderGrid();
      renderHero();
      var detail = $('#detailModal');
      var register = $('#registerModal');
      if (state.activeLot && detail && !detail.hidden && (!register || register.hidden)) {
        openDetail(state.activeLot);
      }
    });
  }

  /* ---------------- auto refresh (Supabase 모드) ---------------- */
  function startPolling() {
    if (!DB.isSupabase) return;
    var busy = false;
    state.pollTimer = setInterval(async function () {
      if (document.hidden || busy) return;
      if ($$('.modal:not([hidden])').length) return; // 입력 중 모달은 건드리지 않음
      busy = true;
      try {
        await reloadAll();
        renderGrid();
        renderHero();
      } catch (e) { /* 조용히 무시 */ }
      busy = false;
    }, Math.max(8000, Number(CFG.REFRESH_MS) || 15000));
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { reloadAll().then(function () { renderGrid(); renderHero(); }).catch(function () {}); }
    });
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    try {
      await DB.init();
      await reloadAll();
      renderGrid();
      renderHero();
      tick();
      state.timer = setInterval(tick, 1000);
      bindGlobal();
      bindRegister();
      startPolling();
      var params = new URLSearchParams(location.search);
      var lotParam = params.get('lot');
      if (lotParam) openDetail(lotParam);
      if (params.get('sell') === '1') openRegister();
      if (DB.isSupabase) {
        console.info('[LUDEN] Supabase 모드로 동작 중입니다.');
      } else {
        console.info('[LUDEN] 데모(LocalStorage) 모드입니다. js/config.js에 SUPABASE_URL/KEY를 채우면 DB로 전환됩니다.');
      }
    } catch (err) {
      console.error(err);
      $('#auctionGrid').innerHTML = '<p class="history-empty">경매 정보를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</p>';
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.LudenApp = {
    state: state,
    resetDemo: async function () { await DB.resetDemo(); await reloadAll(); renderGrid(); renderHero(); },
    openDetail: openDetail,
    openRegister: openRegister
  };
})();
