/* ============================================================
   LUDEN AUCTION — 데모 시드 데이터
   실제 운영 시 이 파일은 사용하지 않습니다 (db.js의 Supabase 어댑터로 전환).
   ※ 모든 매물·입찰 내역은 사이트 구조를 보여드리기 위한 가상 데이터입니다.
   ============================================================ */
window.LUDEN_SEED = {
  version: 1,
  auctions: [
    {
      id: 'lot-001',
      brand: 'BOTTEGA VENETA',
      name: '인트레치아토 카세트 백 (블랙)',
      sub: '블랙 Nappa 가죽 · 골드 하드웨어',
      category: 'bag',
      image: 'assets/item-01.jpg',
      startPrice: 1480000,
      condition: 'A',
      conditionNote: '모서리 마모 없음 · 이너 생활감 미세',
      size: '26 × 18 × 8 cm',
      purchase: '신세계백화점 강남점',
      receipt: true,
      warranty: true,
      extras: '더스트백 · 개런티카드 · 쇼핑백',
      trade: '직거래 · 택배 (아산)',
      desc: '2024년 백화점 구매 후 10회 미만 착용했습니다. 가죽 텐션 좋고 퀄팅 눌림 없습니다. 모서리·손잡이 마모 없으며, 이너에 생활 기스만 미세하게 있습니다. 영수증과 개런티카드, 더스트백 모두 있습니다.',
      endInMin: 157,
      bids: [
        { name: '김**', amount: 1480000, minAgo: 186 },
        { name: '이**', amount: 1520000, minAgo: 152 },
        { name: '박**', amount: 1590000, minAgo: 121 },
        { name: '최**', amount: 1650000, minAgo: 96 },
        { name: '정**', amount: 1700000, minAgo: 74 },
        { name: '강**', amount: 1780000, minAgo: 55 },
        { name: '조**', amount: 1850000, minAgo: 38 },
        { name: '윤**', amount: 1900000, minAgo: 24 },
        { name: '임**', amount: 1980000, minAgo: 15 },
        { name: '한**', amount: 2050000, minAgo: 9 },
        { name: '오**', amount: 2150000, minAgo: 4 }
      ]
    },
    {
      id: 'lot-002',
      brand: 'CHANEL',
      name: '클래식 미디엄 플랩백 캐비어 (블랙 · 금장)',
      sub: 'A58600 · 캐비어 소가죽 · 샴페인 골드 체인',
      category: 'bag',
      image: 'assets/item-02.jpg',
      startPrice: 6200000,
      condition: 'A+',
      conditionNote: '가죽 눌림 없음 · 체인 변색 없음',
      size: '25.5 × 16 × 7.5 cm',
      purchase: '롯데백화점 본점',
      receipt: false,
      warranty: true,
      extras: '박스 · 더스트백 · 개런티카드 (시리얼)',
      trade: '직거래만 (아산 · 천안)',
      desc: '2023년 롯데백화점 본점에서 구매한 클래식 미디엄입니다. 다섯 번 정도 착용했고, 플랩 눌림이나 모서리 마모 전혀 없습니다. 체인 변색 없이 골드 컬러 그대로입니다. 영수증은 분실했지만 개런티카드와 박스, 더스트백 있습니다. 고가 매물인 만큼 직거래 선호합니다.',
      endInMin: 312,
      bids: [
        { name: '서**', amount: 6200000, minAgo: 240 },
        { name: '신**', amount: 6450000, minAgo: 205 },
        { name: '권**', amount: 6700000, minAgo: 178 },
        { name: '황**', amount: 6950000, minAgo: 150 },
        { name: '안**', amount: 7200000, minAgo: 121 },
        { name: '송**', amount: 7450000, minAgo: 96 },
        { name: '류**', amount: 7700000, minAgo: 72 },
        { name: '전**', amount: 7950000, minAgo: 51 },
        { name: '홍**', amount: 8200000, minAgo: 33 },
        { name: '고**', amount: 8450000, minAgo: 21 },
        { name: '문**', amount: 8650000, minAgo: 12 },
        { name: '양**', amount: 8900000, minAgo: 5 }
      ]
    },
    {
      id: 'lot-003',
      brand: 'LOUIS VUITTON',
      name: '온더고 MM 모노그램 (브라운)',
      sub: 'M45039 · 모노그램 캔버스 · 토프 핸들',
      category: 'bag',
      image: 'assets/item-03.jpg',
      startPrice: 1950000,
      condition: 'B+',
      conditionNote: '모서리 마모 있음 · 캔버스 상태 양호',
      size: '35 × 27 × 14 cm',
      purchase: '해외 면세 (파리)',
      receipt: true,
      warranty: false,
      extras: '더스트백',
      trade: '직거래 · 택배',
      desc: '2022년 파리 면세점 구매. 데일리로 자주 사용해 하단 모서리 4곳에 마모가 있습니다. 캔버스 크랙이나 얼룩은 없고, 손잡이 가죽 그을음도 심하지 않습니다. 영수증은 있으나 개런티카드는 없습니다. 가격에 반영했습니다.',
      endInMin: 1632,
      bids: [
        { name: '조**', amount: 1950000, minAgo: 310 },
        { name: '백**', amount: 1980000, minAgo: 260 },
        { name: '남**', amount: 2020000, minAgo: 210 },
        { name: '심**', amount: 2080000, minAgo: 160 },
        { name: '노**', amount: 2150000, minAgo: 110 },
        { name: '하**', amount: 2220000, minAgo: 68 },
        { name: '곽**', amount: 2280000, minAgo: 34 },
        { name: '성**', amount: 2480000, minAgo: 11 }
      ]
    },
    {
      id: 'lot-004',
      brand: 'CARTIER',
      name: '팬더 드 까르띠에 SM (핑크골드 · 스틸)',
      sub: 'WSPN0007 · 22mm · 마더오브펄 다이얼',
      category: 'watch',
      image: 'assets/item-04.jpg',
      startPrice: 3800000,
      condition: 'A',
      conditionNote: '폴리싱 이력 없음 · 줄 늘어남 없음',
      size: '케이스 22 × 30 mm',
      purchase: '현대백화점 무역센터점',
      receipt: true,
      warranty: true,
      extras: '박스 · 보증서 (2024) · 여분 링크',
      trade: '직거래만 (아산)',
      desc: '2024년 현대백화점에서 구매한 팬더 SM입니다. 주 1~2회 착용해 케이스에 잔기스 조금 있으나 폴리싱은 하지 않았습니다. 브레이슬릿 늘어남 없고, 보증서와 박스, 여분 링크 모두 있습니다. 시계류는 직거래로 실물 확인 후 거래하시길 권합니다.',
      endInMin: 3487,
      bids: [
        { name: '권**', amount: 3800000, minAgo: 290 },
        { name: '장**', amount: 3950000, minAgo: 240 },
        { name: '윤**', amount: 4100000, minAgo: 198 },
        { name: '표**', amount: 4250000, minAgo: 155 },
        { name: '명**', amount: 4400000, minAgo: 112 },
        { name: '기**', amount: 4550000, minAgo: 78 },
        { name: '반**', amount: 4750000, minAgo: 7 }
      ]
    }
  ]
};
