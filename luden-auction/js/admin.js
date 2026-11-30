/* ============================================================
   LUDEN AUCTION — 운영자(admin) 스크립트
   비밀번호는 서버 RPC(admin_*)에서 검증됩니다. 브라우저에 저장소를 남기지 않습니다.
   ============================================================ */
(function () {
  'use strict';

  var DB = window.LudenDB;
  var CFG = DB.config;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var KRW = new Intl.NumberFormat('ko-KR');
  var money = function (n) { return KRW.format(Math.round(n || 0)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };

  var state = { pw: '', data: null, busy: false };

  /* ---------------- utils ---------------- */
  function toast(msg) {
    var el = $('#adminToast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 2800);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return d.toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }

  function remainText(iso) {
    var ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return '마감';
    var h = Math.floor(ms / 3600000);
    var m = Math.floor((ms % 3600000) / 60000);
    if (h >= 24) return Math.floor(h / 24) + '일 ' + (h % 24) + '시간';
    return h + '시간 ' + m + '분';
  }

  function setBusy(on) {
    state.busy = on;
    $$('.admin-btn').forEach(function (b) { if (b.tagName === 'BUTTON') b.disabled = on && b.dataset.notbusy !== '1'; });
  }

  /* ---------------- 로그인 ---------------- */
  function showLoggedOut(msg) {
    $('#dash').hidden = true;
    $('#loginCard').hidden = false;
    $('#refreshBtn').hidden = true;
    $('#pwBtn').hidden = true;
    $('#logoutBtn').hidden = true;
    if (msg) {
      var el = $('#loginError');
      el.textContent = msg;
      el.hidden = false;
    }
  }

  async function login(pw) {
    var errEl = $('#loginError');
    errEl.hidden = true;
    var btn = $('#loginBtn');
    btn.disabled = true;
    btn.textContent = '확인 중…';
    try {
      var res = await DB.adminLogin(pw);
      state.pw = pw;
      $('#loginCard').hidden = true;
      $('#dash').hidden = false;
      $('#refreshBtn').hidden = false;
      $('#pwBtn').hidden = false;
      $('#logoutBtn').hidden = false;
      await load();
      toast('로그인되었습니다.');
      return res;
    } catch (e) {
      showLoggedOut((e && e.message) || '로그인에 실패했습니다.');
      throw e;
    } finally {
      btn.disabled = false;
      btn.textContent = '로그인';
    }
  }

  /* ---------------- 데이터 로드/렌더 ---------------- */
  async function load() {
    if (!state.pw) return;
    try {
      try { await DB.closeExpired(); } catch (e) {}
      var data = await DB.adminOverview(state.pw);
      state.data = data;
      render();
    } catch (e) {
      if (e && /비밀번호/.test(e.message || '')) showLoggedOut(e.message);
      else toast((e && e.message) || '불러오기 실패');
    }
  }

  function render() {
    var d = state.data || { pending: [], active: [], ended: [] };
    var pending = d.pending || [], active = d.active || [], ended = d.ended || [];
    $('#stPending').textContent = pending.length;
    $('#stActive').textContent = active.length;
    $('#stEnded').textContent = ended.length;
    $('#cPending').textContent = pending.length;
    $('#cActive').textContent = active.length;
    $('#cEnded').textContent = ended.length;
    $('#pendingList').innerHTML = pending.length ? pending.map(pendingRow).join('') : '<p class="admin-empty">승인 대기 중인 매물이 없습니다.</p>';
    $('#activeList').innerHTML = active.length ? active.map(activeRow).join('') : '<p class="admin-empty">진행 중인 경매가 없습니다.</p>';
    $('#endedList').innerHTML = ended.length ? ended.map(endedRow).join('') : '<p class="admin-empty">마감된 경매가 없습니다.</p>';
  }

  function thumb(url) {
    return '<img class="admin-row-thumb" src="' + esc(url || 'assets/item-01.jpg') + '" alt="" loading="lazy">';
  }

  function pendingRow(a) {
    return [
      '<article class="admin-row">',
        thumb(a.image_url),
        '<div class="admin-row-body">',
          '<div class="admin-row-top">',
            '<span class="admin-tag">LOT ' + esc(a.lot_number || '-') + '</span>',
            '<span class="admin-tag">접수 ' + esc(fmtDate(a.created_at)) + '</span>',
            '<span class="admin-tag">' + esc(a.condition_grade || '') + ' 등급</span>',
          '</div>',
          '<p class="admin-row-brand">' + esc(a.brand) + '</p>',
          '<p class="admin-row-title">' + esc(a.title) + '</p>',
          '<div class="admin-row-meta">',
            '시작가 <b>' + money(a.start_price) + '원</b> · 경매 기간 <b>' + esc(a.duration_hours) + '시간</b><br>',
            '입금자명 <b>' + esc(a.seller_name || '—') + '</b> · 연락처 <b>' + esc(a.seller_contact || '—') + '</b><br>',
            '구매처 ' + esc(a.purchase_place || '—') + ' · 영수증 ' + (a.has_receipt ? '있음' : '없음') + ' · 개런티 ' + (a.has_guarantee ? '있음' : '없음') + '<br>',
            '규격 ' + esc(a.size_spec || '—') + ' · 거래 ' + esc(a.trade_method || '—'),
          '</div>',
          a.description ? '<div class="admin-row-meta">' + esc(a.description).slice(0, 220) + '</div>' : '',
          '<div class="admin-row-actions">',
            '<button class="admin-btn admin-btn-primary admin-btn-sm" type="button" data-approve="' + a.id + '">승인하고 노출</button>',
            '<button class="admin-btn admin-btn-sm" type="button" data-lot="' + a.id + '">사진·상세</button>',
            '<button class="admin-btn admin-btn-sm admin-btn-danger" type="button" data-delete="' + a.id + '">삭제</button>',
          '</div>',
        '</div>',
      '</article>'
    ].join('');
  }

  function activeRow(a) {
    return [
      '<article class="admin-row">',
        thumb(a.image_url),
        '<div class="admin-row-body">',
          '<div class="admin-row-top">',
            '<span class="admin-tag">LOT ' + esc(a.lot_number || '-') + '</span>',
            '<span class="admin-tag">' + esc(remainText(a.end_at)) + ' 남음</span>',
          '</div>',
          '<p class="admin-row-brand">' + esc(a.brand) + '</p>',
          '<p class="admin-row-title">' + esc(a.title) + '</p>',
          '<div class="admin-row-meta">',
            '현재 호가 <b>' + money(a.current_price) + '원</b> (시작 ' + money(a.start_price) + '원) · 입찰 <b>' + esc(a.bid_count || 0) + '회</b><br>',
            '마감 ' + esc(fmtDate(a.end_at)) + ' · 판매자 <b>' + esc(a.seller_name || '—') + '</b> ' + esc(a.seller_contact || '') ,
          '</div>',
          '<div class="admin-row-actions">',
            '<button class="admin-btn admin-btn-sm" type="button" data-lot="' + a.id + '">입찰 내역 보기</button>',
            '<button class="admin-btn admin-btn-sm" type="button" data-extend="' + a.id + '" data-notbusy="1">+24시간 연장</button>',
            '<button class="admin-btn admin-btn-sm" type="button" data-end="' + a.id + '">지금 마감</button>',
            '<button class="admin-btn admin-btn-sm admin-btn-danger" type="button" data-delete="' + a.id + '">삭제</button>',
          '</div>',
        '</div>',
      '</article>'
    ].join('');
  }

  function endedRow(a) {
    var w = a.winner;
    return [
      '<article class="admin-row">',
        thumb(a.image_url),
        '<div class="admin-row-body">',
          '<div class="admin-row-top">',
            '<span class="admin-tag">LOT ' + esc(a.lot_number || '-') + '</span>',
            '<span class="admin-tag">마감 ' + esc(fmtDate(a.end_at)) + '</span>',
          '</div>',
          '<p class="admin-row-brand">' + esc(a.brand) + '</p>',
          '<p class="admin-row-title">' + esc(a.title) + '</p>',
          '<div class="admin-row-meta">',
            '낙찰가 <b>' + money(a.current_price) + '원</b> · 입찰 <b>' + esc(a.bid_count || 0) + '회</b><br>',
            '판매자 <b>' + esc(a.seller_name || '—') + '</b> ' + esc(a.seller_contact || ''),
          '</div>',
          w
            ? '<div class="admin-winner">낙찰자 <b>' + esc(w.name) + '</b> · ' + esc(w.contact) + ' (' + (w.contact_type === 'kakao' ? '카카오톡' : '휴대폰') + ') · ' + money(w.amount) + '원 · ' + esc(fmtDate(w.created_at)) + '</div>'
            : '<div class="admin-winner">입찰이 없어 낙찰자가 없습니다. (유찰)</div>',
          '<div class="admin-row-actions">',
            '<button class="admin-btn admin-btn-sm" type="button" data-lot="' + a.id + '">입찰 내역 보기</button>',
            '<button class="admin-btn admin-btn-sm" type="button" data-extend="' + a.id + '" data-notbusy="1">+24시간 재오픈</button>',
            '<button class="admin-btn admin-btn-sm admin-btn-danger" type="button" data-delete="' + a.id + '">삭제</button>',
          '</div>',
        '</div>',
      '</article>'
    ].join('');
  }

  /* ---------------- 상세(입찰 내역) ---------------- */
  async function openLot(id) {
    try {
      var res = await DB.adminLot(state.pw, id);
      var a = res.auction || {};
      var bids = res.bids || [];
      var rows = bids.length
        ? bids.map(function (b, i) {
            return [
              '<tr>',
                '<td>' + (i + 1) + '</td>',
                '<td>' + esc(b.bidder_name) + '</td>',
                '<td>' + esc(b.bidder_contact) + ' (' + (b.contact_type === 'kakao' ? '카톡' : '전화') + ')</td>',
                '<td class="num">' + money(b.amount) + '원</td>',
                '<td>' + esc(fmtDate(b.created_at)) + '</td>',
              '</tr>'
            ].join('');
          }).join('')
        : '<tr><td colspan="5">입찰 없음</td></tr>';

      $('#lotBody').innerHTML = [
        '<div class="admin-lot-head">',
          '<img src="' + esc(a.image_url || 'assets/item-01.jpg') + '" alt="">',
          '<div class="admin-kv">',
            '<p class="admin-eyebrow">LOT ' + esc(a.lot_number || '-') + ' · ' + esc(a.status || '') + '</p>',
            '<h2 class="admin-h2">' + esc(a.title || '') + '</h2>',
            '<p>' + esc(a.brand || '') + ' · ' + esc(a.condition_grade || '') + ' 등급</p>',
            '<p>시작가 <b>' + money(a.start_price) + '원</b> · 현재 <b>' + money(a.current_price) + '원</b> · 입찰 <b>' + esc(a.bid_count || 0) + '회</b></p>',
            '<p>마감 <b>' + esc(fmtDate(a.end_at)) + '</b></p>',
            '<p>판매자 <b>' + esc(a.seller_name || '—') + '</b> · <b>' + esc(a.seller_contact || '—') + '</b></p>',
            '<p>규격 ' + esc(a.size_spec || '—') + ' · 구매처 ' + esc(a.purchase_place || '—') + '</p>',
            '<p>영수증 ' + (a.has_receipt ? '있음' : '없음') + ' · 개런티 ' + (a.has_guarantee ? '있음' : '없음') + ' · 구성품 ' + esc(a.extras || '—') + '</p>',
            a.description ? '<p>' + esc(a.description) + '</p>' : '',
          '</div>',
        '</div>',
        '<table class="admin-bid-table">',
          '<thead><tr><th>#</th><th>입찰자</th><th>연락처</th><th class="num">금액</th><th>시각</th></tr></thead>',
          '<tbody>' + rows + '</tbody>',
        '</table>',
        '<p class="admin-note">입찰자 연락처는 낙찰 연결·노쇼 대응 목적으로만 사용하세요.</p>'
      ].join('');

      $('#lotModal').hidden = false;
    } catch (e) {
      toast((e && e.message) || '불러오기 실패');
    }
  }

  /* ---------------- 액션 ---------------- */
  async function act(fn, okMsg, id) {
    if (state.busy) return;
    setBusy(true);
    try {
      await fn();
      toast(okMsg);
      await load();
    } catch (e) {
      toast((e && e.message) || '처리 실패');
    } finally {
      setBusy(false);
    }
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    $('#loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      login($('#pwInput').value.trim()).catch(function () {});
    });

    $('#refreshBtn').addEventListener('click', function () { load(); });

    $('#logoutBtn').addEventListener('click', function () {
      state.pw = '';
      state.data = null;
      $('#pwInput').value = '';
      showLoggedOut('로그아웃되었습니다.');
    });

    $('#pwBtn').addEventListener('click', function () {
      $('#pwError').hidden = true;
      $('#pwModal').hidden = false;
      $('#pwOld').focus();
    });

    $('#pwForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var err = $('#pwError');
      err.hidden = true;
      var oldPw = $('#pwOld').value.trim();
      var newPw = $('#pwNew').value.trim();
      if (newPw.length < 8) {
        err.textContent = '새 비밀번호는 8자 이상으로 입력해 주세요.';
        err.hidden = false;
        return;
      }
      try {
        await DB.adminChangePassword(oldPw, newPw);
        state.pw = newPw;
        $('#pwModal').hidden = true;
        $('#pwForm').reset();
        toast('비밀번호가 변경되었습니다.');
      } catch (e2) {
        err.textContent = (e2 && e2.message) || '변경 실패';
        err.hidden = false;
      }
    });

    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-close-lot]')) { $('#lotModal').hidden = true; return; }
      if (t.closest('[data-close-pw]')) { $('#pwModal').hidden = true; return; }

      var approve = t.closest('[data-approve]');
      if (approve) {
        var id = approve.getAttribute('data-approve');
        if (!confirm('등록비 입금을 확인하셨나요?\n승인하면 즉시 경매에 노출됩니다.')) return;
        act(function () { return DB.adminApprove(state.pw, id); }, '승인했습니다. 경매가 시작됩니다.', id);
        return;
      }

      var ext = t.closest('[data-extend]');
      if (ext) {
        var eid = ext.getAttribute('data-extend');
        if (!confirm('24시간 연장할까요?')) return;
        act(function () { return DB.adminExtend(state.pw, eid, 24); }, '24시간 연장했습니다.', eid);
        return;
      }

      var end = t.closest('[data-end]');
      if (end) {
        var eid2 = end.getAttribute('data-end');
        if (!confirm('지금 마감할까요? 이후 입찰은 받을 수 없습니다.')) return;
        act(function () { return DB.adminEnd(state.pw, eid2); }, '마감 처리했습니다.', eid2);
        return;
      }

      var del = t.closest('[data-delete]');
      if (del) {
        var did = del.getAttribute('data-delete');
        if (!confirm('이 매물을 완전히 삭제할까요? 입찰 기록도 함께 삭제되며 되돌릴 수 없습니다.')) return;
        act(function () { return DB.adminDelete(state.pw, did); }, '삭제했습니다.', did);
        return;
      }

      var lot = t.closest('[data-lot]');
      if (lot) { openLot(lot.getAttribute('data-lot')); }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        $('#lotModal').hidden = true;
        $('#pwModal').hidden = true;
      }
    });
  }

  /* ---------------- boot ---------------- */
  function boot() {
    var label = $('#modeLabel');
    if (DB.isSupabase) {
      label.textContent = 'Supabase 연결됨';
      label.style.color = '#2E6B4F';
      label.style.borderColor = '#BFD8C9';
    } else {
      label.textContent = '데모 모드';
      $('#modeNote').textContent = '지금은 Supabase가 연결되지 않은 데모 모드입니다. js/config.js에 SUPABASE_URL / SUPABASE_KEY를 채우면 실제 매물 승인이 가능합니다.';
    }
    bind();
    showLoggedOut('');
    $('#pwInput').focus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
