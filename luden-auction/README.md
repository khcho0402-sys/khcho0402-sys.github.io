# 루덴 옥션 LUDEN AUCTION

개인 간 명품 경매를 중개하는 게시판입니다. 1%~10% 상한 입찰, 실명·연락처 인증, 판매 등록(오픈 특가 2,000원) 후 운영자 승인으로 노출됩니다.

- 사이트: https://khcho0402-sys.github.io/luden-auction/
- 운영자: https://khcho0402-sys.github.io/luden-auction/admin.html (비밀번호 보호)

## 구조

| 경로 | 역할 |
| --- | --- |
| `index.html` | 경매 목록·입찰·판매 등록 (정적 페이지) |
| `admin.html` + `js/admin.js` | 운영자 페이지 — 승인 대기/진행 중/마감, 연락처 확인 |
| `js/config.js` | **운영 설정** — Supabase URL·anon 키, 등록비 안내, 문의 채널 |
| `js/db.js` | 데이터 계층 — Supabase 실DB ↔ LocalStorage 데모 자동 전환 |
| `js/data.js` | 데모 시드(LocalStorage 모드 전용) |
| `js/app.js` | 화면 로직 |
| `supabase/schema.sql` | 테이블·공개 뷰·RLS·RPC·Storage 버킷 |
| `supabase/seed.sql` | 예시 매물 LOT 01~06 + 입찰 내역 |

## Supabase

- 프로젝트: `luden-auction` (리전 ap-northeast-2 / Seoul, Free 플랜)
- 프로젝트 ref: `kztqzrzudxqayiuaskvq`
- 연결 정보는 `js/config.js`의 `SUPABASE_URL` / `SUPABASE_KEY`(anon public 키)에 있습니다.
  anon 키는 공개되어도 되는 키이며, 실제 보호는 RLS·RPC로 합니다. **service_role 키는 절대 프론트엔드에 넣지 마세요.**

### 개인정보 노출 방지

- 원본 테이블 `auctions`, `bids`는 anon/authenticated 권한이 회수되어 API로 직접 조회할 수 없습니다.
- 공개 조회는 뷰 두 개로만 이루어집니다.
  - `auctions_public` — `status in ('active','ended')`만, `seller_name`·`seller_contact` 제외(판매자는 마스킹)
  - `bids_public` — 입찰자 이름 마스킹 + 마스킹 연락처만
- 입찰은 `place_bid` RPC로만 기록되며, 서버에서 현재가 +1%~+10%·마감 전·실명/연락처 형식을 강제합니다.
- 판매 등록은 `submit_listing` RPC로만 `pending` 상태로 저장됩니다.
- 실시간 구독(Realtime)은 원본 행 전체를 전송해 연락처가 새므로 사용하지 않고, 15초 자동 갱신으로 대체했습니다.

### 관리자 처리 순서

1. 판매자가 등록 → 사진은 Storage `auction-images`에 업로드, 매물은 `pending`으로 저장, 접수번호 발급
2. 운영자가 접수번호·입금자명을 확인하고 등록비 2,000원 입금 확인 (계좌는 문자로 개별 안내)
3. `admin.html`에서 **승인하고 노출** → `active`로 바뀌고 마감 시각이 승인 시점 + 경매 기간으로 설정
4. 마감 후 `admin.html` 마감 목록에서 낙찰자(최고가) 연락처 확인 → 판매자와 연결
5. 예시 매물은 `admin.html`에서 삭제하거나 `+24시간 연장`으로 유지

### 스키마 변경·복구

`supabase/schema.sql`은 여러 번 실행해도 안전한 형태(if not exists / create or replace)입니다.
`seed.sql`은 매물·입찰이 이미 있으면 건너뜁니다.

## 운영 설정 (`js/config.js`)

- `FEE_KRW` — 등록비 (기본 2,000원)
- `FEE_ACCOUNT` — 입금 계좌. 비워두면 "접수 확인 후 문자로 계좌 안내" 문구가 노출됩니다.
- `FEE_ACCOUNT_NOTE` — 계좌 미설정 시 안내 문구
- `CONTACT_PHONE` / `CONTACT_EMAIL` / `CONTACT_KAKAO` / `CONTACT_INSTAGRAM` — 접수 완료 화면의 문의 버튼
- `LITTLY_URL` — 등록비 카드결제 상품(리틀리) 주소가 있으면 "카드 결제" 버튼이 추가됩니다.
- `REFRESH_MS` — 목록 자동 갱신 주기(기본 15초)

## 면책

루덴 옥션은 개인 간 명품 경매 **게시판 중개 서비스**이며, 정품 감정·에스크로·대금 결제를 대행하지 않습니다. 모든 거래의 정품 여부 및 거래 책임은 판매자와 구매자 당사자에게 있습니다.
