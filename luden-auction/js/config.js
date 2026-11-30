/* ============================================================
   LUDEN AUCTION — 운영 설정 (config.js)
   ------------------------------------------------------------
   Supabase 프로젝트를 만든 뒤 아래 두 값을 채우면 사이트가
   LocalStorage 데모에서 실제 DB로 전환됩니다.
   (SUPABASE_KEY 에는 anon public 키만 넣으세요. service_role 금지)
   ============================================================ */
window.LUDEN_CONFIG = {
  // 1) Supabase — 비워두면 자동으로 데모(LocalStorage) 모드로 동작합니다.
  SUPABASE_URL: 'https://kztqzrzudxqayiuaskvq.supabase.co',
  SUPABASE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt6dHF6cnp1ZHhxYXlpdWFza3ZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTY4MzQsImV4cCI6MjExMTU5MjgzNH0.mlUf9IpMNUBH4Nc6KM90KYAxpCirr2eRjV0-w84Bkh8',
  BUCKET: 'auction-images',        // Storage 버킷 이름

  // 2) 등록비 안내
  FEE_KRW: 2000,
  FEE_ACCOUNT: '',                 // 예: '카카오뱅크 3333-00-0000000 (예금주 조규희)'
  FEE_ACCOUNT_NOTE: '접수 확인 후 문자로 계좌를 안내드립니다.',
  LITTLY_URL: '',                  // 예: 'https://litt.ly/threads_/sale/xxxxx'

  // 3) 문의 채널
  CONTACT_PHONE: '010-4404-7637',
  CONTACT_EMAIL: 'khcho0402@gmail.com',
  CONTACT_KAKAO: '',               // 예: 'https://open.kakao.com/o/xxxxxxx'
  CONTACT_INSTAGRAM: '',           // 예: 'https://instagram.com/kyuhui_pt'

  // 4) 동작
  REFRESH_MS: 15000,               // 목록 자동 갱신 주기
  MAX_PHOTO_MB: 5,                 // 사진 1장 최대 용량
  ADMIN_PAGE: 'admin.html'
};
