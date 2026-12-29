// export type Region = 'KR' | 'US';
// export interface Sym {
//   code: string;
//   name: string;
//   region: Region;
//   board: string; // 코스피, 코스닥, NASDAQ
//   sector: string;
//   about: string;
//   base: number; // 예시 시세의 시작 가격
//   shares: number; // 상장주식수 (억 주)
//   alias: string[]; // 말이나 글로 부를 때 쓰는 다른 이름 (소문자, 띄어쓰기 없이)
//   warn?: string; // 투자주의 같은 표시
//   blocked?: string; // 사고팔 수 없는 이유 (거래정지)
//   noBuy?: string; // 새로 살 수 없는 이유 (레버리지, 인버스). 가진 것은 팔 수 있음
//   vi?: boolean; // 변동성완화장치(VI)가 걸려 있음. 이때는 시장가로 주문할 수 없음
//   sectorCode?: string; // 거래소 업종 번호
//   ex?: string; // 미국 거래소 (NAS, NYS, AMS)
//   demo?: boolean; // 가상 종목
// }

// export interface Quote {
//   price: number; prev: number; open: number; high: number; low: number;
//   volume: number; value: number; // 주, 원
//   high52: number; low52: number;
//   per: number | null; pbr: number | null;
//   top?: number; floor?: number; // 오늘의 상한가와 하한가. 받지 못했으면 계산해서 씀
// }
export const pctOf = (q) => (q.prev ? (q.price / q.prev - 1) * 100 : 0);

// export interface BookRow { price: number; qty: number; }
// export interface Book { asks: BookRow[]; bids: BookRow[]; strength: number | null; } // 맨 앞이 가장 유리한 값
// export interface Print { id: number; time: string; price: number; qty: number; buy: boolean | null; } // buy가 null이면 사려는 쪽인지 팔려는 쪽인지 모름

// 투자자별 순매수 (억 원). live는 장중 잠정치
// export interface FlowRow { time: number; pct: number; person: number | null; foreign: number | null; inst: number | null; live: boolean; parts?: number[]; }
export const PARTS = ['금융투자', '투신', '연기금', '사모', '보험', '은행']; // 기관 세부의 순서
// 억 원. path는 by가 '시각'이면 오늘의 누적, '날짜'면 하루하루의 순매수 (최근 것이 뒤)
// export interface Program { rows: [name: string, buy: number, sell: number][]; path: [string, number][]; by: '시각' | '날짜'; }
// export interface ShortRow { time: number; qty: number; amount: number; ratio: number; }
// export interface Shorts { rows: ShortRow[]; balance: number | null; balanceRatio: number | null; change: number | null; lend: number | null; hot: boolean; }
// export interface CreditRow { time: number; fresh: number; paid: number; balance: number; ratio: number; amount?: number; } // amount는 빌린 돈(억 원)
// export interface Credit { rows: CreditRow[]; lent: number | null; }
// export interface Report { house: string; opinion: '매수' | '중립' | '매도'; target: number; day: string; why: string; time?: number; }
// export interface News { id: string; kind: '기사' | '공시'; title: string; source: string; when: string; text: string; codes: string[]; url?: string; time?: number; }

// 큰 움직임이 있던 구간과 그 이유. 이유를 못 찾았으면 say가 없음
// export interface Move {
//   id: string; from: number; to: number; pct: number;
//   title: string; say?: string; more?: string; proof: { kind: string; title: string; url?: string }[];
// }

// 받아 오는 중이거나 못 받았을 때를 화면에서 구분하려고 상태를 같이 줌
// export type Got<T> = { state: 'ok'; data: T } | { state: 'load' } | { state: 'fail'; why: string } | { state: 'none'; why: string };
export const ok = (data) => ({ state: 'ok', data });

// word는 연결이 어떤지, at은 마지막으로 시세를 받은 시각(ms)
// export interface Status { name: string; live: boolean; word: '정상' | '지연' | '끊김' | '장 닫힘'; at: number | null; delay: number | null; note: string; }
// export type RankKind = '오름' | '내림' | '대금' | '거래량';
// 회사가 하는 일. listed는 상장한 날
// export interface About { industry: string | null; listed: number | null; }

// 회사 자료 (국내는 억 원, 미국은 백만 달러). 받지 못한 값은 null. debt는 빚에서 현금을 뺀 값, equity는 순자산
// export interface Year { label: string; sales: number | null; op: number | null; net: number | null; dep: number | null; ppe: number | null; cfo: number | null; capex: number | null; recv: number | null; debt: number | null; once: number | null; }
// export interface Quarter { label: string; sales: number | null; op: number | null; net: number | null; }
// export interface Company { years: Year[]; quarters: Quarter[]; equity: number | null; debtRatio: number | null; dividend: number | null; avg: { per: number; pbr: number; psr: number; ev: number; pfcf: number } | null; }

// 오늘 업종 흐름과 업종 안에서의 자리. 자리를 알 수 없으면 null
// export interface Standing { name: string; sector: number; place: number; count: number; rank: number | null; valueRank: number | null; word: string; }

// export interface Feed {
//   status(): Status;
//   quote(code: string): Quote;
//   book(code: string): Got<Book>;
//   prints(code: string): Got<Print[]>;
//   bars(code: string, frame: Frame): Got<Bar[]>;
//   last(code: string, frame: Frame): Bar | null; // 맨 끝 봉 (실시간으로 바뀜)
//   older(code: string, frame: Frame): Promise<Bar[] | null>; // 더 옛날 봉까지 붙인 전체. 더 없으면 null
//   days(code: string): Bar[]; // 최근 1년 남짓의 일봉. 구간 계산에 씀
//   compare(code: string, from: number, to: number): { sector: number | null; market: number | null }; // 같은 구간의 업종, 시장 등락률
//   flows(code: string): Got<FlowRow[]>;
//   flowsIn(code: string, from: number, to: number): Got<FlowRow[]>; // 고른 구간의 날들만
//   foreignRatio(code: string): number | null; // 외국인 보유율
//   program(code: string): Got<Program>;
//   shorts(code: string): Got<Shorts>;
//   credit(code: string): Got<Credit>;
//   news(code: string): Got<News[]>;
//   reports(code: string): Got<Report[]>;
//   moves(code: string): Move[];
//   why?(code: string, from: number, to: number): Move; // 직접 고른 구간의 소식을 그때그때 찾음
//   ranking(kind: RankKind, region: Region): Got<string[]>;
//   mates(code: string): Got<string[]>; // 같은 업종에서 거래가 많은 종목 (이 종목도 들어 있음)
//   about(code: string): Got<About>;
//   company(code: string): Got<Company>;
//   standing(code: string): Standing | null;
//   indexes(): { name: string; value: string; pct: number | null }[];
//   usdkrw(): number;
//   follow(main: string, others: string[]): void; // 지금 화면에 필요한 종목
//   onChange(fn: (codes: string[]) => void): () => void;
//   ready?(code: string): boolean; // 지금 값이 있어서 바로 바꿔 보여도 되는지
//   load?(code: string, p?: number): Promise<void>; // 이 종목을 화면에 띄울 만큼 받아 둠
//   peek?(codes: string[], hot?: boolean): void; // 목록에 보이는 종목의 값과 작은 그래프를 받아 둠
//   hold?(on: boolean): void; // 구간을 끄는 동안 새로 묻지 않음
//   retry?(): void; // 못 받은 것을 다시 받음
//   phase(code: string): Phase; // 이 종목의 장이 지금 어떤지
//   trading(code: string): boolean; // 지금 주문할 수 있는 시간인지
//   closedAt(code: string): number; // 가장 최근에 장이 끝난 시각. 이보다 먼저 낸 주문은 끝난 것
//   whole(code: string, frame: Frame): boolean; // 가진 봉이 전부인지. 더 받을 옛날 봉이 없으면 true
//   shift?(code: string): number; // 분봉의 시각 표시에 더할 분 (미국은 09:30에 열어서 30)
// }
