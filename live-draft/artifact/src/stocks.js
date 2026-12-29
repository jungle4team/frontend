import { DAY, makeBars } from './data.js';
import { hash01, tickSize } from './format.js';

// export interface NewsItem { kind: '뉴스' | '공시'; title: string; source: string; time: string; }
// export interface Financial { year: number; sales: number; op: number; net: number; } // 억원

// export interface Stock {
//   code: string;
//   name: string;
//   market: '코스피' | '코스닥';
//   sector: string;
//   virtual?: boolean; // 가상 종목
//   price: number; // 오늘 종가(차트의 마지막 봉이 이 값으로 끝남)
//   shares: number; // 상장주식수
//   volScale: number; // 가상 거래량을 키우는 배수
//   eps: number;
//   bps: number;
//   dps: number;
//   sectorPer: number;
//   sectorPbr: number;
//   foreignRatio: number; // %
//   about: string;
//   theme: string; // 최근 뉴스·공시 흐름 한 줄
//   fin: Financial[];
//   news: NewsItem[];
// }

export const STOCKS = [
  {
    code: '005930', name: '삼성전자', market: '코스피', sector: '반도체·IT하드웨어', price: 71200, shares: 5.97e9, volScale: 60,
    eps: 4000, bps: 25100, dps: 1444, sectorPer: 17.9, sectorPbr: 2.88, foreignRatio: 51.2,
    about: '메모리 반도체, 스마트폰, 가전을 만드는 종합 전자 기업이에요.',
    theme: '외국인 순매수와 자사주 취득 공시가 함께 나왔어요.',
    fin: [{ year: 2023, sales: 2281139, op: 173774, net: 142200 }, { year: 2024, sales: 2631716, op: 204378, net: 146348 }, { year: 2025, sales: 3036171, op: 286402, net: 239035 }],
    news: [
      { kind: '공시', title: '자기주식 취득 결과 보고', source: 'OpenDART', time: '08:40' },
      { kind: '뉴스', title: '외국인, 반도체 대형주 3거래일 연속 순매수', source: '예시 통신사', time: '10:20' },
      { kind: '뉴스', title: '엔비디아 차세대 GPU 로드맵 공개, 메모리 수요 기대', source: '예시 외신', time: '06:45' },
    ],
  },
  {
    code: '000660', name: 'SK하이닉스', market: '코스피', sector: '반도체·IT하드웨어', price: 186300, shares: 7.28e8, volScale: 25,
    eps: 7900, bps: 92000, dps: 1200, sectorPer: 22.0, sectorPbr: 2.6, foreignRatio: 52.8,
    about: 'D램과 낸드플래시를 만드는 메모리 반도체 전문 기업이에요.',
    theme: 'HBM 공급 확대 소식에 증권가 실적 전망이 올라갔어요.',
    fin: [{ year: 2023, sales: 327000, op: 22000, net: 15000 }, { year: 2024, sales: 442000, op: 235000, net: 198000 }, { year: 2025, sales: 608000, op: 380000, net: 320000 }],
    news: [
      { kind: '뉴스', title: 'SK하이닉스 HBM 공급 확대…증권가 실적 전망 상향', source: '예시 증권지', time: '08:15' },
      { kind: '뉴스', title: '외국인, 반도체 대형주 3거래일 연속 순매수', source: '예시 통신사', time: '10:20' },
      { kind: '공시', title: '주요사항보고서 제출', source: 'OpenDART', time: '어제' },
    ],
  },
  {
    code: '035420', name: 'NAVER', market: '코스피', sector: '인터넷', price: 198700, shares: 1.64e8, volScale: 18,
    eps: 9100, bps: 148000, dps: 1200, sectorPer: 25.0, sectorPbr: 1.9, foreignRatio: 53.1,
    about: '검색, 커머스, 콘텐츠, 클라우드 사업을 하는 인터넷 기업이에요.',
    theme: '뚜렷한 이슈 없이 업종 흐름을 따라 움직이고 있어요.',
    fin: [{ year: 2023, sales: 98000, op: 14800, net: 10500 }, { year: 2024, sales: 107000, op: 16500, net: 14100 }, { year: 2025, sales: 118000, op: 19200, net: 15000 }],
    news: [
      { kind: '뉴스', title: '인터넷 업종, 광고 경기 회복 기대감에 소폭 상승', source: '예시 경제지', time: '09:50' },
      { kind: '뉴스', title: '검색·커머스 결합 서비스 개편 예고', source: '예시 IT매체', time: '어제' },
    ],
  },
  {
    code: '035720', name: '카카오', market: '코스피', sector: '인터넷', price: 39950, shares: 4.45e8, volScale: 45,
    eps: 1300, bps: 22000, dps: 60, sectorPer: 25.0, sectorPbr: 1.9, foreignRatio: 26.4,
    about: '메신저를 기반으로 광고, 콘텐츠, 금융 서비스를 하는 기업이에요.',
    theme: '주요사항보고서 제출 외에 뚜렷한 소식은 없어요.',
    fin: [{ year: 2023, sales: 80000, op: 5400, net: 1700 }, { year: 2024, sales: 77000, op: 5200, net: 2100 }, { year: 2025, sales: 83000, op: 6700, net: 5800 }],
    news: [
      { kind: '공시', title: '주요사항보고서 제출', source: 'OpenDART', time: '어제' },
      { kind: '뉴스', title: '메신저 광고 개편, 하반기 매출 반영 전망', source: '예시 경제지', time: '어제' },
    ],
  },
  {
    code: '373220', name: 'LG에너지솔루션', market: '코스피', sector: '2차전지', price: 340000, shares: 2.34e8, volScale: 4,
    eps: 9500, bps: 100000, dps: 0, sectorPer: 28.0, sectorPbr: 3.1, foreignRatio: 4.1,
    about: '전기차와 에너지저장장치에 들어가는 배터리를 만드는 기업이에요.',
    theme: '전기차 수요 둔화 우려와 업황 개선 기대가 엇갈리고 있어요.',
    fin: [{ year: 2023, sales: 337000, op: 21600, net: 15000 }, { year: 2024, sales: 256000, op: 5700, net: 4500 }, { year: 2025, sales: 270000, op: 12000, net: 9000 }],
    news: [
      { kind: '뉴스', title: '2차전지 소재주 약세…전기차 수요 둔화 우려', source: '예시 경제지', time: '10:10' },
      { kind: '뉴스', title: '유럽 완성차 업체와 공급 계약 협의 중', source: '예시 통신사', time: '어제' },
    ],
  },
  {
    code: '005380', name: '현대차', market: '코스피', sector: '자동차', price: 242500, shares: 2.09e8, volScale: 6,
    eps: 36000, bps: 360000, dps: 12000, sectorPer: 7.5, sectorPbr: 0.7, foreignRatio: 33.6,
    about: '승용차, SUV, 전기차를 만들어 전 세계에 파는 완성차 기업이에요.',
    theme: '미국 판매 호조 소식이 나왔어요.',
    fin: [{ year: 2023, sales: 1626000, op: 151000, net: 122000 }, { year: 2024, sales: 1752000, op: 142000, net: 132000 }, { year: 2025, sales: 1850000, op: 138000, net: 125000 }],
    news: [
      { kind: '뉴스', title: '현대차·기아, 미국 판매 호조', source: '예시 통신사', time: '08:00' },
      { kind: '뉴스', title: '전기차 신모델 출시 일정 공개', source: '예시 IT매체', time: '어제' },
    ],
  },
  {
    code: '900001', name: '한빛테크', market: '코스닥', sector: '소프트웨어', virtual: true, price: 12350, shares: 3.2e7, volScale: 30,
    eps: -150, bps: 4200, dps: 0, sectorPer: 24.0, sectorPbr: 2.0, foreignRatio: 3.5,
    about: '가상의 종목이에요. 적자 기업이 화면에서 어떻게 보이는지 확인하려고 넣었어요.',
    theme: '최근 두 분기 연속 영업손실을 기록했어요.',
    fin: [{ year: 2023, sales: 820, op: -40, net: -65 }, { year: 2024, sales: 910, op: -25, net: -48 }, { year: 2025, sales: 1020, op: -12, net: -48 }],
    news: [{ kind: '공시', title: '분기보고서 제출', source: '가상', time: '어제' }],
  },
];

export const STOCK_BY_CODE = Object.fromEntries(STOCKS.map((s) => [s.code, s]));

// ---------- 차트 데이터 (가격·거래량이 전부 여기서 정해지므로 화면 어디서나 같은 값) ----------
const cache = new Map();

export function barsFor(s) {
  let bars = cache.get(s.code);
  if (!bars) {
    const raw = makeBars(300, 1 + Math.floor(hash01(s.code) * 1e6));
    const tick = tickSize(s.price);
    const k = s.price / raw[raw.length - 1].close;
    const snap = (v) => Math.max(tick, Math.round((v * k) / tick) * tick);
    const end = Date.UTC(2026, 11, 21); // 오늘
    bars = raw.map((r, i) => ({
      time: end - (raw.length - 1 - i) * DAY,
      open: snap(r.open), high: snap(r.high), low: snap(r.low), close: snap(r.close),
      volume: Math.round(r.volume * s.volScale),
    }));
    cache.set(s.code, bars);
  }
  return bars;
}

// export interface Quote {
//   price: number; prev: number; change: number; pct: number;
//   open: number; high: number; low: number; volume: number; value: number;
//   high52: number; low52: number;
// }

// last: 실시간으로 바뀌는 오늘 봉. bars의 마지막 봉 대신 이걸 씀
export function quoteOf(bars, last) {
  const prev = bars[bars.length - 2].close;
  let high52 = last.high;
  let low52 = last.low;
  for (const b of bars.slice(-250, -1)) {
    high52 = Math.max(high52, b.high);
    low52 = Math.min(low52, b.low);
  }
  const change = last.close - prev;
  return {
    price: last.close, prev, change, pct: (change / prev) * 100,
    open: last.open, high: last.high, low: last.low, volume: last.volume,
    value: Math.round((last.volume * (last.open + last.high + last.low + last.close)) / 4),
    high52, low52,
  };
}

// ---------- 투자자별 순매수 (억원, 가상) ----------
// export interface FlowRow { time: number; pct: number; personal: number; foreign: number; inst: number; provisional: boolean; }

export function flowsFor(s, bars, last, days = 10) {
  const cap = (s.price * s.shares) / 1e12; // 조원
  const scale = Math.max(20, Math.min(1500, cap * 3));
  const rows = [];
  for (let i = bars.length - days; i < bars.length; i++) {
    const today = i === bars.length - 1;
    const b = today ? last : bars[i];
    const foreign = Math.round((hash01(`${s.code}f${b.time}`) - 0.5) * 2 * scale);
    const inst = Math.round((hash01(`${s.code}i${b.time}`) - 0.5) * 2 * scale * 0.7);
    rows.push({ time: b.time, pct: ((b.close - bars[i - 1].close) / bars[i - 1].close) * 100, personal: -(foreign + inst), foreign, inst, provisional: today });
  }
  return rows.reverse();
}
