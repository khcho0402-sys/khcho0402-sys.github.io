/* ============================================================
   LUDEN AUCTION — 데이터 계층 (db.js) v2
   ------------------------------------------------------------
   config.js 의 SUPABASE_URL / SUPABASE_KEY 가 채워져 있으면
   실제 Supabase DB로, 비어 있으면 LocalStorage 데모로 동작합니다.
   두 모드의 반환 형태는 완전히 같습니다.

   개인정보 원칙
   - 판매자·입찰자 이름/연락처 원본은 anon 키로 절대 조회되지 않습니다.
     (공개 조회는 auctions_public / bids_public 뷰만 사용)
   - 입찰·등록은 RPC(place_bid / submit_listing)로만 기록됩니다.
   ============================================================ */
(function (global) {
  'use strict';

  var CFG = Object.assign({
    SUPABASE_URL: '',
    SUPABASE_KEY: '',
    BUCKET: 'auction-images',
    FEE_KRW: 2000,
    FEE_ACCOUNT: '',
    FEE_ACCOUNT_NOTE: '접수 확인 후 문자로 계좌를 안내드립니다.',
    LITTLY_URL: '',
    CONTACT_PHONE: '010-4404-7637',
    CONTACT_EMAIL: 'khcho0402@gmail.com',
    CONTACT_KAKAO: '',
    CONTACT_INSTAGRAM: '',
    REFRESH_MS: 15000,
    MAX_PHOTO_MB: 5,
    ADMIN_PAGE: 'admin.html'
  }, global.LUDEN_CONFIG || {});

  CFG.TABLES = {
    auctions: 'auctions',
    bids: 'bids',
    auctionsView: 'auctions_public',
    bidsView: 'bids_public'
  };
  CFG.BID_MIN_RATE = 0.01;
  CFG.BID_MAX_RATE = 0.10;
  CFG.STORAGE_KEY = 'luden.auction.v2';
  CFG.CURRENCY = 'KRW';

  /* ---------------- helpers ---------------- */
  function won(n) { return Math.round(Number(n) || 0); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function bidRange(current) {
    var cur = won(current);
    return {
      current: cur,
      min: Math.ceil(cur * (1 + CFG.BID_MIN_RATE)),
      max: Math.floor(cur * (1 + CFG.BID_MAX_RATE))
    };
  }

  function maskName(name) {
    var s = String(name || '').trim();
    if (!s) return '익명';
    if (s.length === 1) return s;
    if (s.length === 2) return s[0] + '*';
    return s[0] + '*'.repeat(Math.min(s.length - 2, 3)) + (s.length > 4 ? s[s.length - 1] : '');
  }

  function digits(v) { return String(v || '').replace(/[^0-9]/g, ''); }
  function isPhone(v) { return /^01[016789][0-9]{7,8}$/.test(digits(v)); }
  function isKakao(v) { return /^[A-Za-z0-9._-]{4,20}$/.test(String(v || '').trim()); }

  function maskContact(type, contact) {
    if (type === 'kakao') return String(contact || '').trim().slice(0, 3) + '***';
    return digits(contact).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-****-$3');
  }

  function validateBid(payload, auction, currentPrice) {
    if (!auction) return { ok: false, code: 'NOT_FOUND', message: '경매 정보를 찾을 수 없습니다.' };
    if (new Date(auction.endAt).getTime() <= Date.now()) {
      return { ok: false, code: 'CLOSED', message: '이미 마감된 경매입니다. 다음 매물을 확인해 주세요.' };
    }
    var current = won(currentPrice == null ? auction.currentPrice : currentPrice);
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
    if (payload.contactType === 'kakao') {
      if (!isKakao(payload.contact)) return { ok: false, code: 'CONTACT', message: '카카오톡 ID를 4~20자 영문·숫자로 입력해 주세요.' };
    } else if (!isPhone(payload.contact)) {
      return { ok: false, code: 'CONTACT', message: '휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)' };
    }
    return { ok: true, amount: amount, range: r };
  }

  /* ---------------- LocalStorage adapter (데모) ---------------- */
  var Local = (function () {
    var state = null;
    var listeners = [];

    function seed() {
      var out = { seedVersion: (global.LUDEN_SEED && global.LUDEN_SEED.version) || 1, auctions: [], bids: {}, listings: [] };
      (global.LUDEN_SEED ? global.LUDEN_SEED.auctions : []).forEach(function (a, idx) {
        var bids = (a.bids || []).map(function (b, i) {
          return {
            id: 'seed_' + a.id + '_' + i,
            auctionId: a.id,
            name: b.name,
            contactMasked: '***',
            contactType: 'phone',
            amount: b.amount,
            createdAt: new Date(Date.now() - b.minAgo * 60000).toISOString(),
            mine: false
          };
        });
        var current = bids.length ? bids[bids.length - 1].amount : a.startPrice;
        out.auctions.push({
          id: a.id,
          lotNo: idx + 1,
          category: a.category || 'bag',
          brand: a.brand,
          title: a.name,
          subtitle: a.sub || '',
          sizeSpec: a.size || '',
          condition: a.condition,
          conditionNote: a.conditionNote || '',
          purchase: a.purchase || '',
          receipt: !!a.receipt,
          guarantee: !!a.warranty,
          extras: a.extras || '',
          trade: a.trade || '',
          desc: a.desc || '',
          startPrice: a.startPrice,
          currentPrice: current,
          bidCount: bids.length,
          endAt: new Date(Date.now() + (a.endInMin || 60) * 60000).toISOString(),
          image: a.image,
          sellerLabel: '루덴 옥션',
          isDemo: true,
          status: 'active',
          createdAt: new Date(Date.now() - 86400000).toISOString()
        });
        out.bids[a.id] = bids;
      });
      return out;
    }

    function load() {
      if (state) return state;
      try {
        var raw = global.localStorage.getItem(CFG.STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          var seedV = (global.LUDEN_SEED && global.LUDEN_SEED.version) || 1;
          if (parsed && parsed.auctions && parsed.bids && parsed.seedVersion === seedV) {
            state = parsed;
            return state;
          }
        }
      } catch (e) { /* ignore */ }
      state = seed();
      save();
      return state;
    }

    function save() {
      try { global.localStorage.setItem(CFG.STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    }

    function emit(type) {
      listeners.forEach(function (fn) { try { fn({ type: type }); } catch (e) {} });
    }

    function findAuction(id) {
      return load().auctions.filter(function (a) { return a.id === id; })[0];
    }

    return {
      mode: 'local',
      init: function () { load(); return Promise.resolve(); },

      listAuctions: function () {
        var s = load();
        return Promise.resolve(s.auctions.filter(function (a) {
          return a.status === 'active' || a.status === 'ended';
        }).map(function (a) {
          var bids = s.bids[a.id] || [];
          var current = bids.length ? bids[bids.length - 1].amount : a.startPrice;
          var ended = new Date(a.endAt).getTime() <= Date.now();
          return Object.assign({}, a, {
            bidCount: bids.length,
            currentPrice: current,
            status: ended ? 'ended' : a.status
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
        var auction = findAuction(auctionId);
        if (!auction) return Promise.reject({ code: 'NOT_FOUND', message: '경매 정보를 찾을 수 없습니다.' });
        var bids = s.bids[auctionId] || [];
        var current = bids.length ? bids[bids.length - 1].amount : auction.startPrice;
        var check = validateBid(payload, auction, current);
        if (!check.ok) return Promise.reject(check);

        var bid = {
          id: uid('bid'),
          auctionId: auctionId,
          name: maskName(payload.name),
          contactMasked: maskContact(payload.contactType, payload.contact),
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

      /* 데모 모드: 사진은 브라우저 안에서만 압축 저장됩니다. */
      uploadPhoto: function (file) {
        return compressImage(file, CFG.MAX_PHOTO_MB).then(function (dataUrl) {
          return dataUrl;
        });
      },

      submitListing: function (payload) {
        var s = load();
        var row = Object.assign({}, payload, {
          id: uid('listing'),
          status: 'pending',
          createdAt: new Date().toISOString()
        });
        s.listings.push(row);
        save();
        emit('listing');
        return Promise.resolve({
          id: row.id,
          lot_number: null,
          status: 'pending',
          receipt_no: 'LA-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-DEMO',
          created_at: row.createdAt
        });
      },

      subscribe: function (cb) {
        listeners.push(cb);
        var onStorage = function (e) {
          if (e.key === CFG.STORAGE_KEY) { state = null; cb({ type: 'external' }); }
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

  /* 사진 압축 (최대 1600px, JPEG) */
  function compressImage(file, maxMb) {
    return new Promise(function (resolve, reject) {
      if (!/^image\//.test(file.type)) return reject({ message: '이미지 파일만 올릴 수 있습니다.' });
      if (file.size > maxMb * 1024 * 1024) return reject({ message: '사진은 ' + maxMb + 'MB 이하로 올려주세요.' });
      var reader = new FileReader();
      reader.onerror = function () { reject({ message: '사진을 읽지 못했습니다.' }); };
      reader.onload = function (e) {
        var img = new Image();
        img.onerror = function () { resolve(e.target.result); };
        img.onload = function () {
          var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          try { resolve(canvas.toDataURL('image/jpeg', 0.85)); } catch (err) { resolve(e.target.result); }
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------------- Supabase adapter (운영) ---------------- */
  var Supabase = (function () {
    var client = null;

    function connect() {
      if (client) return Promise.resolve(client);
      var lib = global.supabase;
      if (!lib || !lib.createClient) {
        return Promise.reject({ message: 'Supabase 라이브러리를 불러오지 못했습니다.' });
      }
      client = lib.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
        auth: { persistSession: false }
      });
      return Promise.resolve(client);
    }

    function err(e) {
      var msg = (e && (e.message || e.error_description || e.details)) || '서버 통신에 실패했습니다.';
      return { code: 'SERVER', message: msg, raw: e };
    }

    function mapAuction(r) {
      return {
        id: r.id,
        lotNo: r.lot_number,
        category: r.category || 'bag',
        brand: r.brand,
        title: r.title,
        subtitle: r.subtitle || '',
        sizeSpec: r.size_spec || '',
        condition: r.condition_grade,
        conditionNote: r.condition_note || '',
        purchase: r.purchase_place || '',
        receipt: !!r.has_receipt,
        guarantee: !!r.has_guarantee,
        extras: r.extras || '',
        trade: r.trade_method || '',
        desc: r.description || '',
        startPrice: r.start_price,
        currentPrice: r.current_price,
        bidCount: r.bid_count || 0,
        durationHours: r.duration_hours,
        endAt: r.end_at,
        image: r.image_url,
        sellerLabel: r.seller_label || '루덴 옥션',
        isDemo: !!r.is_demo,
        status: r.status,
        createdAt: r.created_at,
        approvedAt: r.approved_at
      };
    }

    function mapBid(r) {
      return {
        id: r.id,
        auctionId: r.auction_id,
        name: r.bidder_name,
        contactMasked: r.contact_masked,
        contactType: r.contact_type,
        amount: r.amount,
        createdAt: r.created_at,
        mine: false
      };
    }

    return {
      mode: 'supabase',
      init: function () { return connect().then(function () {}); },

      listAuctions: function () {
        return connect().then(function (c) {
          return c.from(CFG.TABLES.auctionsView)
            .select('id,lot_number,category,brand,title,subtitle,size_spec,condition_grade,condition_note,purchase_place,has_receipt,has_guarantee,extras,trade_method,description,start_price,current_price,bid_count,duration_hours,end_at,image_url,is_demo,status,created_at,approved_at,seller_label')
            .order('status', { ascending: true })
            .order('lot_number', { ascending: true });
        }).then(function (res) {
          if (res.error) throw err(res.error);
          return (res.data || []).map(mapAuction);
        });
      },

      listBids: function (auctionId) {
        return connect().then(function (c) {
          return c.from(CFG.TABLES.bidsView)
            .select('id,auction_id,bidder_name,contact_masked,contact_type,amount,created_at')
            .eq('auction_id', auctionId)
            .order('created_at', { ascending: true });
        }).then(function (res) {
          if (res.error) throw err(res.error);
          return (res.data || []).map(mapBid);
        });
      },

      listAllBids: function () {
        return connect().then(function (c) {
          return c.from(CFG.TABLES.bidsView)
            .select('id,auction_id,bidder_name,contact_masked,contact_type,amount,created_at')
            .order('created_at', { ascending: true });
        }).then(function (res) {
          if (res.error) throw err(res.error);
          return (res.data || []).map(mapBid);
        });
      },

      placeBid: function (auctionId, payload) {
        return connect().then(function (c) {
          return c.rpc('place_bid', {
            p_auction_id: auctionId,
            p_bidder_name: String(payload.name).trim(),
            p_bidder_contact: String(payload.contact).trim(),
            p_amount: won(payload.amount),
            p_contact_type: payload.contactType || 'phone'
          });
        }).then(function (res) {
          if (res.error) throw err(res.error);
          var row = Array.isArray(res.data) ? res.data[0] : res.data;
          return mapBid(row || {});
        });
      },

      uploadPhoto: function (file) {
        if (!/^image\//.test(file.type)) return Promise.reject({ message: '이미지 파일만 올릴 수 있습니다.' });
        if (file.size > CFG.MAX_PHOTO_MB * 1024 * 1024) {
          return Promise.reject({ message: '사진은 ' + CFG.MAX_PHOTO_MB + 'MB 이하로 올려주세요.' });
        }
        return connect().then(function (c) {
          var ext = (String(file.name).split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
          if (ext === 'jpeg') ext = 'jpg';
          var rnd = (global.crypto && global.crypto.randomUUID)
            ? global.crypto.randomUUID()
            : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
          var day = new Date().toISOString().slice(0, 10);
          var path = 'listings/' + day + '/' + rnd + '.' + ext;
          return c.storage.from(CFG.BUCKET).upload(path, file, {
            contentType: file.type,
            cacheControl: '31536000',
            upsert: false
          }).then(function (res) {
            if (res.error) throw err(res.error);
            var pub = c.storage.from(CFG.BUCKET).getPublicUrl(path);
            return pub.data.publicUrl;
          });
        });
      },

      submitListing: function (p) {
        return connect().then(function (c) {
          return c.rpc('submit_listing', {
            p_brand: p.brand,
            p_title: p.title,
            p_category: p.category,
            p_size_spec: p.sizeSpec || '',
            p_condition_grade: p.condition,
            p_condition_note: p.conditionNote || '',
            p_purchase_place: p.purchase || '',
            p_has_receipt: !!p.receipt,
            p_has_guarantee: !!p.guarantee,
            p_extras: p.extras || '',
            p_trade_method: p.trade || '',
            p_description: p.desc || '',
            p_start_price: won(p.startPrice),
            p_duration_hours: Number(p.durationHours) || 48,
            p_image_url: p.imageUrl,
            p_seller_name: p.sellerName,
            p_seller_contact: p.sellerContact
          });
        }).then(function (res) {
          if (res.error) throw err(res.error);
          return res.data;
        });
      },

      /* 관리자 */
      adminLogin: function (pw) {
        return connect().then(function (c) { return c.rpc('admin_login', { p_password: pw }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminOverview: function (pw) {
        return connect().then(function (c) { return c.rpc('admin_overview', { p_password: pw }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminLot: function (pw, id) {
        return connect().then(function (c) { return c.rpc('admin_lot', { p_password: pw, p_id: id }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminApprove: function (pw, id) {
        return connect().then(function (c) { return c.rpc('admin_approve', { p_password: pw, p_id: id }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminEnd: function (pw, id) {
        return connect().then(function (c) { return c.rpc('admin_end', { p_password: pw, p_id: id }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminExtend: function (pw, id, hours) {
        return connect().then(function (c) { return c.rpc('admin_extend', { p_password: pw, p_id: id, p_hours: hours }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminDelete: function (pw, id) {
        return connect().then(function (c) { return c.rpc('admin_delete', { p_password: pw, p_id: id }); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      adminChangePassword: function (oldPw, newPw) {
        return connect().then(function (c) {
          return c.rpc('admin_change_password', { p_old: oldPw, p_new: newPw });
        }).then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },
      closeExpired: function () {
        return connect().then(function (c) { return c.rpc('close_expired_auctions'); })
          .then(function (res) { if (res.error) throw err(res.error); return res.data; });
      },

      subscribe: function () { return function () {}; },
      resetDemo: function () { return Promise.resolve(); }
    };
  })();

  var useSupabase = !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY);
  var Adapter = useSupabase ? Supabase : Local;

  var api = {
    config: CFG,
    mode: Adapter.mode,
    isSupabase: useSupabase,
    bidRange: bidRange,
    validateBid: validateBid,
    maskName: maskName,
    maskContact: maskContact,
    isPhone: isPhone,
    isKakao: isKakao,
    won: won,
    init: Adapter.init,
    listAuctions: Adapter.listAuctions,
    listBids: Adapter.listBids,
    listAllBids: Adapter.listAllBids,
    placeBid: Adapter.placeBid,
    uploadPhoto: Adapter.uploadPhoto,
    submitListing: Adapter.submitListing,
    adminLogin: Adapter.adminLogin,
    adminOverview: Adapter.adminOverview,
    adminLot: Adapter.adminLot,
    adminApprove: Adapter.adminApprove,
    adminEnd: Adapter.adminEnd,
    adminExtend: Adapter.adminExtend,
    adminDelete: Adapter.adminDelete,
    adminChangePassword: Adapter.adminChangePassword,
    closeExpired: Adapter.closeExpired,
    subscribe: Adapter.subscribe,
    resetDemo: Adapter.resetDemo
  };

  global.LudenDB = api;
})(window);
