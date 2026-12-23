import type { AdminDocumentItem, Source } from '@/lib/types';

export type DemoFaqEntry = {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: string;
};

export type DemoChunkEntry = {
  id: string;
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  sectionTitle: string;
  excerpt: string;
  keywords: string;
};

const FIXTURE_TIMESTAMP = '2026-09-20T09:00:00.000Z';

/** Fictional documents reused from the screenshot fixture suite. */
export const INITIAL_DEMO_DOCUMENTS: AdminDocumentItem[] = [
  {
    id: 'demo-doc-1',
    filename: '가상아파트 관리규약.pdf',
    file_type: 'application/pdf',
    status: 'READY',
    ocr_used: false,
    chunk_count: 48,
    created_at: FIXTURE_TIMESTAMP,
    updated_at: FIXTURE_TIMESTAMP,
    error_message: null,
  },
  {
    id: 'demo-doc-2',
    filename: '가상아파트 주차장 운영 안내.pdf',
    file_type: 'application/pdf',
    status: 'READY',
    ocr_used: false,
    chunk_count: 12,
    created_at: FIXTURE_TIMESTAMP,
    updated_at: FIXTURE_TIMESTAMP,
    error_message: null,
  },
  {
    id: 'demo-doc-3',
    filename: '2026 하반기 시설 점검 일정.xlsx',
    file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    status: 'READY',
    ocr_used: false,
    chunk_count: 8,
    created_at: FIXTURE_TIMESTAMP,
    updated_at: FIXTURE_TIMESTAMP,
    error_message: null,
  },
  {
    id: 'demo-doc-4',
    filename: '스캔본 입주 안내문.pdf',
    file_type: 'application/pdf',
    status: 'ERROR',
    ocr_used: true,
    chunk_count: 0,
    created_at: FIXTURE_TIMESTAMP,
    updated_at: FIXTURE_TIMESTAMP,
    error_message: '데모 샘플 상태: OCR 결과에서 텍스트를 찾지 못했습니다. (재처리 버튼으로 복구 체험 가능)',
  },
];

export const INITIAL_DEMO_FAQS: DemoFaqEntry[] = [
  {
    id: 'faq-1',
    category: '관리비',
    question: '관리비 납부일은 언제인가요?',
    answer:
      '관리비는 매월 25일까지 납부하시면 됩니다. 가상아파트 관리규약 제12조에 따라 납부 기한이 지나면 미납 금액에 연체료가 부과되며, 자동이체를 신청하면 매월 25일에 등록한 계좌에서 자동으로 출금됩니다.\n\n자동이체는 관리사무소 방문 또는 입주민 포털의 [관리비] 메뉴에서 신청할 수 있습니다.',
    keywords: '관리비 납부 납부일 자동이체 연체료 25일 계좌',
  },
  {
    id: 'faq-2',
    category: '주차',
    question: '주차 등록은 어떻게 하나요?',
    answer:
      '입주민 차량은 세대당 1대까지 무료로 등록할 수 있습니다. 차량 등록증과 신분증을 지참해 관리사무소에 방문 신청하면 당일 등록이 완료됩니다.\n\n두 번째 차량부터는 관리규약 제31조에 따라 월 주차 요금이 관리비와 함께 부과되며, 방문 차량은 경비실 또는 입주민 포털에서 사전 등록 시 최대 24시간 주차할 수 있습니다.',
    keywords: '주차 차량 등록 방문차량 무료 추가차량 주차요금 경비실',
  },
  {
    id: 'faq-3',
    category: '시설·하자',
    question: '누수가 생겼을 때 어디로 연락하나요?',
    answer:
      '공용 배관이나 외벽·옥상 등 공용부분에서 누수가 발생한 경우 즉시 관리사무소 시설팀에 접수해 주세요. 접수 후 현장 점검을 통해 긴급 차단 및 보수 일정을 안내해 드립니다.\n\n전용부분(세대 내부 배관·윗집 누수 등)의 경우 관리사무소에서 1차 원인 확인을 지원하며, 원인 세대와 협의하여 보수를 진행합니다.',
    keywords: '누수 물샘 배관 하자 보수 수리 시설 관리사무소 긴급',
  },
  {
    id: 'faq-4',
    category: '입주·전입',
    question: '전입신고에 필요한 서류를 알려 주세요.',
    answer:
      '전입신고는 세대주 신분증과 임대차계약서(또는 매매계약서) 사본을 준비해 관할 주민센터 방문 또는 정부24 온라인으로 신청할 수 있습니다.\n\n전입 후 아파트 입주자 카드 등록 및 차량 등록을 위해 관리사무소에 계약서 사본(또는 등기부등본)과 신분증을 함께 제출해 주시면 됩니다.',
    keywords: '전입 전입신고 입주 서류 신분증 계약서 주민센터 정부24 입주자카드',
  },
  {
    id: 'faq-5',
    category: '생활규칙',
    question: '반려동물 사육 기준은 어떻게 되나요?',
    answer:
      '반려동물은 세대당 2마리까지 키울 수 있습니다. 관리규약 제52조에 따라 키우기 시작한 날부터 14일 안에 관리사무소에 등록해야 합니다.\n\n공용공간(엘리베이터·복도·단지 내 산책로)에서는 목줄을 채우거나 이동장을 사용해야 합니다.',
    keywords: '반려동물 애완동물 강아지 고양이 엘리베이터 목줄 이동장 등록',
  },
  {
    id: 'faq-6',
    category: '생활규칙',
    question: '층간소음 기준은 어떻게 되나요?',
    answer:
      '야간 시간대(22:00~07:00)에는 세탁기·청소기 사용과 과도한 충격음을 자제해 주세요.\n\n층간소음이 반복되면 관리사무소에 중재 안내를 요청할 수 있습니다.',
    keywords: '층간소음 소음 야간 세탁기 청소기 중재',
  },
];

export const INITIAL_DEMO_CHUNKS: DemoChunkEntry[] = [
  {
    id: 'c-1',
    documentId: 'demo-doc-1',
    documentName: '가상아파트 관리규약.pdf',
    pageNumber: 7,
    sectionTitle: '제12조 관리비 납부',
    excerpt: '관리비는 매월 25일까지 관리주체가 지정한 계좌로 납부한다. 기한 내 납부하지 않은 경우 연체료를 부과하며, 자동이체 신청 세대는 매월 25일 출금된다.',
    keywords: '관리비 납부 25일 연체료 자동이체 계좌',
  },
  {
    id: 'c-2',
    documentId: 'demo-doc-2',
    documentName: '가상아파트 주차장 운영 안내.pdf',
    pageNumber: 2,
    sectionTitle: '입주민 차량 등록',
    excerpt: '입주민 차량은 세대당 1대까지 무료 등록할 수 있습니다. 차량 등록증과 신분증을 지참하여 관리사무소에 신청하면 당일 등록됩니다.',
    keywords: '주차 차량 등록 무료 신분증 차량등록증',
  },
  {
    id: 'c-3',
    documentId: 'demo-doc-2',
    documentName: '가상아파트 주차장 운영 안내.pdf',
    pageNumber: 3,
    sectionTitle: '방문 차량',
    excerpt: '방문 차량은 경비실 또는 입주민 포털에서 사전 등록하면 최대 24시간 주차할 수 있습니다.',
    keywords: '주차 방문 차량 경비실 24시간 사전등록',
  },
  {
    id: 'c-4',
    documentId: 'demo-doc-1',
    documentName: '가상아파트 관리규약.pdf',
    pageNumber: 15,
    sectionTitle: '제31조 주차장 이용',
    excerpt: '두 번째 차량부터는 월 주차 요금을 관리비와 함께 부과한다. 요금은 입주자대표회의에서 정한다.',
    keywords: '주차 추가차량 요금 관리비 입주자대표회의',
  },
  {
    id: 'c-5',
    documentId: 'demo-doc-1',
    documentName: '가상아파트 관리규약.pdf',
    pageNumber: 21,
    sectionTitle: '제44조 시설물 보수 및 누수 대응',
    excerpt: '공용부분의 누수·배관 이상 발생 시 관리사무소에 즉시 접수하며, 관리주체는 현장 점검 후 긴급 조치를 시행한다.',
    keywords: '누수 배관 하자 보수 수리 공용부분 관리사무소',
  },
  {
    id: 'c-6',
    documentId: 'demo-doc-3',
    documentName: '2026 하반기 시설 점검 일정.xlsx',
    pageNumber: 1,
    sectionTitle: '전입 및 시설 점검 안내',
    excerpt: '신규 입주 세대는 전입신고 완료 후 신분증과 계약서 사본을 지참해 관리사무소에 입주자 카드를 등록합니다. 하반기 승강기·소방 점검은 매월 둘째 주 화요일에 진행됩니다.',
    keywords: '전입 전입신고 입주 서류 계약서 승강기 소방 점검',
  },
  {
    id: 'c-7',
    documentId: 'demo-doc-1',
    documentName: '가상아파트 관리규약.pdf',
    pageNumber: 28,
    sectionTitle: '제52조 반려동물',
    excerpt: '반려동물은 세대당 2마리까지 사육할 수 있으며, 사육을 시작한 날부터 14일 이내에 관리사무소에 등록한다. 공용공간에서는 목줄 또는 이동장을 사용한다.',
    keywords: '반려동물 강아지 고양이 엘리베이터 목줄 이동장 등록',
  },
  {
    id: 'c-8',
    documentId: 'demo-doc-1',
    documentName: '가상아파트 관리규약.pdf',
    pageNumber: 29,
    sectionTitle: '제53조 층간소음',
    excerpt: '야간(22:00~07:00)에는 층간소음 유발 행위를 삼간다. 층간소음이 반복되면 관리주체에 중재를 요청할 수 있다.',
    keywords: '층간소음 소음 야간 중재',
  },
];

export function faqToSource(faq: DemoFaqEntry): Source {
  return {
    documentId: faq.id,
    documentName: `주택관리 FAQ (${faq.category})`,
    chunkId: faq.id,
    pageNumber: null,
    sectionTitle: faq.question,
    excerpt: faq.answer,
  };
}
