/* ============================================================
   LUDEN AUCTION — 데이터 계층 (db.js)
   ------------------------------------------------------------
   지금은 브라우저 LocalStorage에 저장합니다.
   아래 CONFIG에 SUPABASE_URL / SUPABASE_KEY 두 줄만 채우면
   같은 화면 그대로 Supabase 실시간 DB로 전환됩니다.
   (테이블·RLS·입찰 검증 함수는 supabase/schema.sql 참고)

   노출되는 키는 Supabase의 anon(public) 키입니다.
   service_role 키는 절대 프론트엔드에 넣지 마세요.
   ============================================================ */
(function (global) {
  'use strict';

  var CONFIG = {
    SUPABASE_URL: '',            // 예: 'https://xxxxxxxx.supabase.co'
    SUPABASE_KEY: '',            // 예: 'eyJhbGciOi...' (anon public key)
    TABLES: {
      auctions: 'luden_auctions',
      bids: 'luden_bids',
      listings: 'luden_listings'
    },
    BID_MIN_RATE: 0.01,          // 현재가 대비 최소 +1%
    BID_MAX_RATE: 0.10,          // 현재가 대비 최대 +10%
    STORAGE_KEY: 'luden.auction.v1',
    CURRENCY: 'KRW'
  };

  /* ---------------- helpers ---------------- */
  function won(n) { return Math.round(Number(n) || 0); }
  function iso(msAgo) { return new Date(Date.now() - (msAgo || 0)).toISOString(); }
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function bidRange(current) {
    var cur = won(current);
    return {
      current: cur,
      min: Math.ceil(cur * (1 + CONFIG.BID_MIN_RATE)),
      max: Math.floor(cur * (1 + CONFIG.BID_MAX_RATE))
    };
  }

  function maskName(name) {
    var s = String(name || '').trim();
    if (!s) return '익명';
    if (s.length === 1) return s;
    if (s.length === 2) return s[0] + '*';
    return s[0] + '*'.repeat(Math.min(s.length - 2, 3)) + (s.length > 4 ? s[s.length - 1] : '');
  }

  function validateBid(payload, auction, bids) {
    if (!auction) return { ok: false, code: 'NOT_FOUND', message: '경매 정보를 찾을 수 없습니다.' };
    if (new Date(auction.endAt).getTime() <= Date.now()) {
      return { ok: false, code: 'CLOSED', message: '이미 마감된 경매입니다. 다음 매물을 확인해 주세요.' };
    }
    var current = bids.length ? bids[bids.length - 1].amount : auction.startPrice;
    var r = bidRange(current);
    var amount = won(payload.amount);

    if (!amount) return { ok: false, code: 'RANGE', message: '입찰 금액을 입력해 주세요.' };
    if (amount < r.min) {
      return {
        ok: false, code: 'RANGE_MIN',
        message: '현재가 ' + current.toLocaleString('ko-KR') + '원 기준 최소 입찰가는 ' + r.min.toLocaleString('ko-KR') + '원(+1%)입니다.',
        range: r
      };
    }
    if (amount > r.max) {
      return {
        ok: false, code: 'RANGE_MAX',
        message: '현재가 ' + current.toLocaleString('ko-KR') + '원 기준 최대 입찰가는 ' + r.max.toLocaleString('ko-KR') + '원(+10%)입니다.',
        range: r
      };
    }
    if (!payload.name || String(payload.name).trim().length < 2) {
      return { ok: false, code: 'IDENTITY', message: '실명을 2자 이상 입력해 주세요.' };
    }
    var contact = String(payload.contact || '').trim();
    if (payload.contactType === 'kakao') {
      if (!/^[A-Za-z0-9._-]{4,20}$/.test(contact)) {
        return { ok: false, code: 'CONTACT', message: '카카오톡 ID를 4~20자 영문·숫자로 입력해 주세요.' };
      }
    } else {
      var digits = contact.replace(/[^0-9]/g, '');
      if (!/^01[016789][0-9]{7,8}$/.test(digits)) {
        return { ok: false, code: 'CONTACT', message: '휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)' };
      }
    }
    return { ok: true, amount: amount, range: r };
  }

  /* ---------------- LocalStorage adapter ---------------- */
  var Local = (function () {
    var state = null;
    var listeners = [];

    function seed() {
      var s = { seedVersion: (global.LUDEN_SEED && global.LUDEN_SEED.version) || 1, auctions: [], bids: {}, listings: [] };
      (global.LUDEN_SEED ? global.LUDEN_SEED.auctions : []).forEach(function (a) {
        var item = clone(a);
        delete item.bids;
        item.endAt = iso(-(a.endInMin || 60) * 60000); // endInMin → 미래 시각
        item.createdAt = iso((a.bids && a.bids.length ? a.bids[0].minAgo + 30 : 300) * 60000);
        item.seller = item.seller || '루덴 옥션';
        s.auctions.push(item);
        s.bids[item.id] = (a.bids || []).map(function (b, i) {
          return {
            id: 'seed_' + item.id + '_' + i,
            auctionId: item.id,
            name: b.name,
            contactMasked: '***',
            contactType: 'phone',
            amount: b.amount,
            createdAt: iso(b.minAgo * 60000),
            mine: false
          };
        });
      });
      return s;
    }

    function load() {
      if (state) return state;
      try {
        var raw = global.localStorage.getItem(CONFIG.STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          var seedV = (global.LUDEN_SEED && global.LUDEN_SEED.version) || 1;
          if (parsed && parsed.auctions && parsed.bids && parsed.seedVersion === seedV) {
            state = parsed; return state;
          }
          // 시드 데이터 버전이 올라가면 새 출품작이 보이도록 다시 심는다 (입찰 기록도 초기화)
        }
      } catch (e) { /* ignore corrupted storage */ }
      state = seed();
      save();
      return state;
    }

    function save() {
      try { global.localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    }

    function emit(type) {
      listeners.forEach(function (fn) { try { fn({ type: type }); } catch (e) {} });
    }

    return {
      mode: 'local',
      init: function () { load(); return Promise.resolve(); },

      listAuctions: function () {
        var s = load();
        return Promise.resolve(s.auctions.map(function (a) {
          var bids = s.bids[a.id] || [];
          return Object.assign({}, a, {
            bidCount: bids.length,
            currentPrice: bids.length ? bids[bids.length - 1].amount : a.startPrice
          });
        }));
      },

      listBids: function (auctionId) {
        var s = load();
        return Promise.resolve((s.bids[auctionId] || []).slice().sort(function (a, b) {
          return new Date(a.createdAt) - new Date(b.createdAt);
        }));
      },

      listAllBids: function () {
        var s = load();
        var out = [];
        Object.keys(s.bids).forEach(function (k) { out = out.concat(s.bids[k]); });
        return Promise.resolve(out);
      },

      placeBid: function (auctionId, payload) {
        var s = load();
        var auction = s.auctions.filter(function (a) { return a.id === auctionId; })[0];
        if (!auction) return Promise.reject({ code: 'NOT_FOUND', message: '경매 정보를 찾을 수 없습니다.' });
        var bids = s.bids[auctionId] || [];
        var check = validateBid(payload, auction, bids);
        if (!check.ok) return Promise.reject(check);

        var bid = {
          id: uid('bid'),
          auctionId: auctionId,
          name: String(payload.name).trim(),
          contactMasked: payload.contactType === 'kakao'
            ? String(payload.contact).trim().slice(0, 3) + '***'
            : String(payload.contact).replace(/[^0-9]/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-****-$3'),
          contactType: payload.contactType,
          amount: check.amount,
          createdAt: new Date().toISOString(),
          mine: true
        };
        s.bids[auctionId] = bids.concat([bid]);
        save();
        emit('bid');
        return Promise.resolve(bid);
      },

      createListing: function (payload) {
        var s = load();
        var row = Object.assign({}, payload, {
          id: uid('listing'),
          status: 'pending_payment',
          createdAt: new Date().toISOString()
        });
        s.listings.push(row);
        save();
        emit('listing');
        return Promise.resolve(row);
      },

      subscribe: function (cb) {
        listeners.push(cb);
        var onStorage = function (e) {
          if (e.key === CONFIG.STORAGE_KEY) { state = null; cb({ type: 'external' }); }
        };
        global.addEventListener('storage', onStorage);
        return function () {
          listeners = listeners.filter(function (f) { return f !== cb; });
          global.removeEventListener('storage', onStorage);
        };
      },

      resetDemo: function () {
        state = seed();
        save();
        emit('reset');
        return Promise.resolve();
      }
    };
  })();

  /* ---------------- Supabase adapter ---------------- */
  var Supabase = (function () {
    var client = null;
    var channel = null;

    function connect() {
      if (client) return Promise.resolve(client);
      return import('https://esm.sh/@supabase/supabase-js@2').then(function (mod) {
        client = mod.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
        return client;
      });
    }

    function mapAuction(r) {
      return {
        id: r.id,
        brand: r.brand,
        name: r.name,
        sub: r.subtitle || '',
        category: r.category || 'bag',
        image: r.image_url,
        startPrice: r.start_price,
        condition: r.condition_grade,
        conditionNote: r.condition_note || '',
        size: r.size || '',
        purchase: r.purchase_place || '',
        receipt: !!r.has_receipt,
        warranty: !!r.has_warranty,
        extras: r.extras || '',
        trade: r.trade_method || '',
        desc: r.description || '',
        endAt: r.ends_at,
        createdAt: r.created_at,
        seller: r.seller_name || '루덴 옥션',
        bidCount: r.bid_count || 0,
        currentPrice: r.current_price || r.start_price
      };
    }

    function mapBid(r) {
      return {
        id: r.id,
        auctionId: r.auction_id,
        name: r.bidder_name,
        contactMasked: r.contact_masked || '***',
        contactType: r.contact_type || 'phone',
        amount: r.amount,
        createdAt: r.created_at,
        mine: r.bidder_name === global.LUDEN_IDENTITY_NAME
      };
    }

    return {
      mode: 'supabase',
      init: function () {
        return connect().then(function (c) {
          if (channel) c.removeChannel(channel);
          channel = c.channel('luden-auction')
            .on('postgres_changes', { event: '*', schema: 'public', table: CONFIG.TABLES.bids }, function () {
              Supabase._emit({ type: 'bid' });
            })
            .subscribe();
        });
      },
      _listeners: [],
      _emit: function (msg) {
        Supabase._listeners.forEach(function (fn) { try { fn(msg); } catch (e) {} });
      },
      listAuctions: function () {
        return connect().then(function (c) {
          return c.from(CONFIG.TABLES.auctions).select('*').order('ends_at', { ascending: true });
        }).then(function (res) {
          if (res.error) throw res.error;
          return (res.data || []).map(mapAuction);
        });
      },
      listBids: function (auctionId) {
        return connect().then(function (c) {
          return c.from(CONFIG.TABLES.bids).select('*').eq('auction_id', auctionId).order('created_at', { ascending: true });
        }).then(function (res) {
          if (res.error) throw res.error;
          return (res.data || []).map(mapBid);
        });
      },
      listAllBids: function () {
        return connect().then(function (c) {
          return c.from(CONFIG.TABLES.bids).select('*').order('created_at', { ascending: true });
        }).then(function (res) {
          if (res.error) throw res.error;
          return (res.data || []).map(mapBid);
        });
      },
      placeBid: function (auctionId, payload) {
        return connect().then(function (c) {
          return c.rpc('luden_place_bid', {
            p_auction_id: auctionId,
            p_amount: won(payload.amount),
            p_name: String(payload.name).trim(),
            p_contact: String(payload.contact).trim(),
            p_contact_type: payload.contactType
          });
        }).then(function (res) {
          if (res.error) {
            throw { code: 'SERVER', message: res.error.message || '입찰 처리에 실패했습니다.' };
          }
          var row = Array.isArray(res.data) ? res.data[0] : res.data;
          return mapBid(row || {});
        });
      },
      createListing: function (payload) {
        return connect().then(function (c) {
          return c.from(CONFIG.TABLES.listings).insert({
            brand: payload.brand,
            name: payload.name,
            size: payload.size,
            condition_grade: payload.condition,
            purchase_place: payload.purchase,
            has_receipt: payload.receipt,
            has_warranty: payload.warranty,
            trade_method: payload.trade,
            start_price: payload.startPrice,
            duration_hours: payload.durationHours,
            description: payload.desc,
            photo_name: payload.photoName,
            payer_name: payload.payer,
            contact: payload.contact,
            fee_krw: payload.fee
          }).select().single();
        }).then(function (res) {
          if (res.error) throw { code: 'SERVER', message: res.error.message };
          return res.data;
        });
      },
      subscribe: function (cb) {
        Supabase._listeners.push(cb);
        return function () {
          Supabase._listeners = Supabase._listeners.filter(function (f) { return f !== cb; });
        };
      },
      resetDemo: function () { return Promise.resolve(); }
    };
  })();

  var useSupabase = !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY);
  var Adapter = useSupabase ? Supabase : Local;

  var api = {
    config: CONFIG,
    mode: Adapter.mode,
    isSupabase: useSupabase,
    bidRange: bidRange,
    validateBid: validateBid,
    maskName: maskName,
    won: won,
    init: Adapter.init,
    listAuctions: Adapter.listAuctions,
    listBids: Adapter.listBids,
    listAllBids: Adapter.listAllBids,
    placeBid: Adapter.placeBid,
    createListing: Adapter.createListing,
    subscribe: Adapter.subscribe,
    resetDemo: Adapter.resetDemo
  };

  global.LudenDB = api;
})(window);
