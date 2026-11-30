-- ============================================================
-- LUDEN AUCTION — Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 그대로 붙여넣고 실행하세요.
-- 그다음 js/db.js 의 SUPABASE_URL / SUPABASE_KEY 를 채우면
-- 사이트가 LocalStorage 데모에서 실시간 DB로 전환됩니다.
-- ============================================================

-- 1) 경매 매물 -------------------------------------------------
create table if not exists public.luden_auctions (
  id            uuid primary key default gen_random_uuid(),
  lot_no        serial,
  brand         text not null,
  name          text not null,
  subtitle      text,
  category      text default 'bag',
  image_url     text,
  start_price   integer not null check (start_price >= 0),
  current_price integer not null,
  bid_count     integer not null default 0,
  condition_grade text not null,
  condition_note  text,
  size          text,
  purchase_place text,
  has_receipt   boolean default false,
  has_warranty  boolean default false,
  extras        text,
  trade_method  text,
  description   text,
  seller_name   text default '루덴 옥션',
  status        text not null default 'live',      -- live | closed | hidden
  ends_at       timestamptz not null,
  created_at    timestamptz not null default now()
);

create index if not exists luden_auctions_status_ends_idx
  on public.luden_auctions (status, ends_at);

-- 2) 입찰 ------------------------------------------------------
create table if not exists public.luden_bids (
  id            uuid primary key default gen_random_uuid(),
  auction_id    uuid not null references public.luden_auctions(id) on delete cascade,
  bidder_name   text not null,
  contact_masked text not null,       -- 마스킹된 연락처만 공개 저장
  contact_type  text not null default 'phone',  -- phone | kakao
  amount        integer not null check (amount > 0),
  created_at    timestamptz not null default now()
);

create index if not exists luden_bids_auction_idx
  on public.luden_bids (auction_id, created_at desc);

-- 3) 판매 등록 신청 -------------------------------------------
create table if not exists public.luden_listings (
  id              uuid primary key default gen_random_uuid(),
  brand           text not null,
  name            text not null,
  size            text,
  condition_grade text,
  purchase_place  text,
  has_receipt     boolean default false,
  has_warranty    boolean default false,
  trade_method    text,
  start_price     integer,
  duration_hours  integer default 48,
  description     text,
  photo_name      text,
  payer_name      text,
  contact         text,
  fee_krw         integer default 2000,
  status          text not null default 'pending_payment',
  created_at      timestamptz not null default now()
);

-- ============================================================
-- 입찰 검증 함수 (서버에서 1%~10% 상한을 강제)
-- 프론트엔드 검증을 우회한 요청도 여기서 막힙니다.
-- ============================================================
create or replace function public.luden_place_bid(
  p_auction_id uuid,
  p_amount     integer,
  p_name       text,
  p_contact    text,
  p_contact_type text default 'phone'
) returns public.luden_bids
language plpgsql
security definer
set search_path = public
as $$
declare
  a        public.luden_auctions;
  v_min    integer;
  v_max    integer;
  v_masked text;
  v_bid    public.luden_bids;
begin
  select * into a from public.luden_auctions
   where id = p_auction_id and status = 'live'
   for update;

  if not found then
    raise exception '경매를 찾을 수 없거나 마감되었습니다.' using errcode = 'P0002';
  end if;

  if a.ends_at <= now() then
    raise exception '이미 마감된 경매입니다.' using errcode = 'P0003';
  end if;

  v_min := ceil(a.current_price * 1.01);
  v_max := floor(a.current_price * 1.10);

  if p_amount < v_min then
    raise exception '최소 입찰가는 %원입니다.', to_char(v_min, 'FM999,999,999') using errcode = 'P0004';
  end if;
  if p_amount > v_max then
    raise exception '최대 입찰가는 %원입니다.', to_char(v_max, 'FM999,999,999') using errcode = 'P0005';
  end if;
  if length(trim(p_name)) < 2 then
    raise exception '실명을 입력해 주세요.' using errcode = 'P0006';
  end if;
  if p_contact_type = 'kakao' then
    if p_contact !~ '^[A-Za-z0-9._-]{4,20}$' then
      raise exception '카카오톡 ID 형식이 올바르지 않습니다.' using errcode = 'P0007';
    end if;
    v_masked := left(p_contact, 3) || '***';
  else
    if regexp_replace(p_contact, '[^0-9]', '', 'g') !~ '^01[016789][0-9]{7,8}$' then
      raise exception '휴대폰 번호 형식이 올바르지 않습니다.' using errcode = 'P0008';
    end if;
    v_masked := regexp_replace(regexp_replace(p_contact, '[^0-9]', '', 'g'),
                 '^(\d{3})(\d{3,4})(\d{4})$', '\1-****-\3');
  end if;

  insert into public.luden_bids (auction_id, bidder_name, contact_masked, contact_type, amount)
  values (p_auction_id, trim(p_name), v_masked, p_contact_type, p_amount)
  returning * into v_bid;

  update public.luden_auctions
     set current_price = p_amount,
         bid_count = bid_count + 1
   where id = p_auction_id;

  return v_bid;
end;
$$;

-- 만료 경매 자동 마감 (필요 시 pg_cron 등록)
create or replace function public.luden_close_expired()
returns void language sql as $$
  update public.luden_auctions
     set status = 'closed'
   where status = 'live' and ends_at <= now();
$$;

-- ============================================================
-- RLS — 읽기는 공개, 쓰기는 정해진 경로만
-- ============================================================
alter table public.luden_auctions enable row level security;
alter table public.luden_bids     enable row level security;
alter table public.luden_listings enable row level security;

drop policy if exists "auctions read" on public.luden_auctions;
create policy "auctions read" on public.luden_auctions
  for select using (true);

drop policy if exists "bids read" on public.luden_bids;
create policy "bids read" on public.luden_bids
  for select using (true);

drop policy if exists "listings insert" on public.luden_listings;
create policy "listings insert" on public.luden_listings
  for insert with check (true);

-- 입찰 insert 는 RPC(security definer)로만 허용 → 직접 insert 정책 없음
grant execute on function public.luden_place_bid(uuid, integer, text, text, text) to anon, authenticated;

-- ============================================================
-- 샘플 매물 (원하면 주석을 풀어 사용하세요)
-- ============================================================
-- insert into public.luden_auctions
--   (brand, name, subtitle, start_price, current_price, condition_grade, condition_note,
--    size, purchase_place, has_receipt, has_warranty, extras, trade_method, description,
--    image_url, ends_at)
-- values
--   ('BOTTEGA VENETA', '인트레치아토 카세트 백 (블랙)', '블랙 Nappa 가죽 · 골드 하드웨어',
--    1480000, 2150000, 'A', '모서리 마모 없음', '26 × 18 × 8 cm', '신세계백화점 강남점',
--    true, true, '더스트백 · 개런티카드', '직거래 · 택배 (아산)', '설명을 입력하세요.',
--    'assets/item-01.jpg', now() + interval '3 hours');
