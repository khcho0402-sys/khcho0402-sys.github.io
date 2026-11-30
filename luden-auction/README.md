# 💎 루덴 옥션 LUDEN AUCTION

개인 간 명품 경매를 중개하는 게시판 서비스의 MVP 웹사이트입니다.

- 배포: khcho0402-sys/khcho0402-sys.github.io 저장소의 `luden-auction/` 폴더 (GitHub Pages, main / root)
- 주소: https://khcho0402-sys.github.io/luden-auction/
- 문의: 010-4404-7637 · khcho0402@gmail.com
- 사업자: 루덴 | 대표 조규희 | 사업자등록번호 219-06-13931

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 메인(히어로 · 경매 목록 · 이용 안내 · 유의사항 · 판매 등록 모달) |
| `css/style.css` | 다크 네이비 + 샴페인 골드 디자인, 모바일/PC 반응형 |
| `js/data.js` | 데모 매물 4건 시드 데이터 |
| `js/db.js` | 데이터 계층 — LocalStorage ↔ Supabase 전환 어댑터 |
| `js/app.js` | 목록·상세·실시간 카운트다운·입찰 검증·판매 등록 |
| `supabase/schema.sql` | Supabase 테이블·RLS·입찰 검증 함수 |
| `assets/` | 매물 이미지(AI 생성 데모컷), OG 이미지, 파비콘 |

## 핵심 동작

1. **입찰 상한** — 현재 최고가 대비 최소 +1%, 최대 +10%만 허용. 프론트에서 1차 검증하고,
   Supabase 모드에서는 `luden_place_bid()`가 서버에서 한 번 더 강제합니다. (+5% · +10% 퀵 버튼)
2. **실명 + 연락처 인증** — 실명과 휴대폰 번호 또는 카카오톡 ID를 받고, 연락처는 마스킹해서 저장·표시합니다.
3. **즉시 반영** — 입찰하면 현재가·입찰 수·히스토리가 바로 갱신되고 LocalStorage에 남습니다.
4. **판매 등록** — 사진 미리보기, 브랜드/상품명/규격/등급/구매처/영수증/거래방식/시작가/기간(24·48·72h),
   등록비 2,000원 안내와 입금자명·연락처를 받아 "입금 확인 후 즉시 경매 노출"로 접수됩니다.
5. **면책 고지** — 푸터·입찰 폼·등록 폼 모두에 게시판 중개 서비스이며 정품 감정·에스크로·대금 결제를
   대행하지 않는다는 문구를 명시합니다.

## Supabase 전환 방법

1. Supabase 프로젝트 생성 → SQL Editor에서 `supabase/schema.sql` 실행
2. `js/db.js` 상단의 `SUPABASE_URL`, `SUPABASE_KEY`(anon public) 값 입력
3. 커밋·푸시 → 자동으로 실시간 DB 모드로 전환 (Realtime은 `luden_bids` 테이블 구독)

> `service_role` 키는 절대 프론트엔드에 넣지 마세요. 입찰 검증은 `luden_place_bid` RPC에서 처리합니다.

## 운영 전에 채워야 할 값

- `js/db.js` — Supabase URL/KEY (선택)
- 판매 등록비 입금 계좌 또는 리틀리 결제 링크 — `index.html`의 `#feeAccount` 문구 교체
- 실제 매물로 교체할 때 `js/data.js` 대신 Supabase 테이블 사용

## 면책

루덴 옥션은 개인 간 명품 경매 게시판 중개 서비스이며, 정품 감정·에스크로·대금 결제를 대행하지 않습니다.
모든 거래의 정품 여부 및 거래 책임은 판매자와 구매자 당사자에게 있습니다.
현재 사이트의 매물·입찰 내역·이미지는 데모용입니다.
