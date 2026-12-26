export interface Bar {
  time: number; // ms (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type ChartType = 'candle' | 'hollow' | 'heikin' | 'bar' | 'line';
export type OverlayKey = 'ma' | 'bb' | 'ichimoku' | 'vp';
export type PaneKey = 'vol' | 'macd' | 'rsi' | 'stoch' | 'obv';
export type IndicatorKey = OverlayKey | PaneKey;

export const PANE_KEYS: PaneKey[] = ['vol', 'macd', 'rsi', 'stoch', 'obv'];

export const CHART_TYPES: { key: ChartType; label: string }[] = [
  { key: 'candle', label: '캔들' },
  { key: 'hollow', label: '할로우' },
  { key: 'heikin', label: '하이킨아시' },
  { key: 'bar', label: '바(OHLC)' },
  { key: 'line', label: '라인' },
];

export const OVERLAYS: { key: OverlayKey; label: string }[] = [
  { key: 'ma', label: '이평선' },
  { key: 'bb', label: '볼린저밴드' },
  { key: 'ichimoku', label: '일목균형표' },
  { key: 'vp', label: '매물대' },
];

export const PANES: { key: PaneKey; label: string }[] = [
  { key: 'vol', label: '거래량' },
  { key: 'macd', label: 'MACD' },
  { key: 'rsi', label: 'RSI' },
  { key: 'stoch', label: '스토캐스틱' },
  { key: 'obv', label: 'OBV' },
];
// 엔진 밖에서 계산해 얹는 지표 (수식지표 등). 값은 봉과 같은 순서
export interface ExtraLine { name: string; data: (number | null)[]; color: string; dash?: number[]; dots?: boolean; hist?: boolean; }
export interface ExtraPane { id: string; title: string; lines: ExtraLine[]; min?: number; max?: number; levels?: number[]; }
// 가격 창의 가로선 (지지선·저항선, 평균 단가)
export interface Level {
  price: number; color: string; label: string; dash?: number[]; faint?: boolean;
  from?: number; // 이 시각부터 오른쪽으로만
  touches?: Point[]; // 선에 닿은 지점
  at?: number; // 글자 자리. 0은 왼쪽 끝, 1은 오른쪽 끝
  edge?: boolean; // 화면 밖이면 가장자리에 방향(▲▼)으로 표시
  tag?: boolean; // 가격축에도 표시
}

// 차트 위에 찍는 사건 표시 (뉴스·공시·수급·실적)
export type EventKind = '공시' | '뉴스' | '수급' | '실적';
// label을 주면 동그라미 대신 등락률 글자로 보여 줌. to는 며칠 이어진 일의 마지막 날
export interface ChartMarker { id: string; time: number; kind: EventKind; to?: number; label?: string; up?: boolean; }

// 내가 사고판 자리. 산 것은 봉 아래, 판 것은 봉 위에 세모로. text는 마우스를 올리면 보이는 글자
export interface FillMark { time: number; side: 'buy' | 'sell'; text: string; }

// 사용자가 차트에 그리는 것. 픽셀이 아니라 (시각, 가격)으로 저장해서 확대·이동해도 제자리에 있음
export type DrawTool = 'trend' | 'ray' | 'curve' | 'hline' | 'cross' | 'rect' | 'ellipse' | 'fib';
export type DrawDash = 'solid' | 'dash' | 'dot';
export interface DrawStyle { color: string; width: number; dash: DrawDash; }
export interface Point { t: number; p: number; }
export interface Drawing extends DrawStyle { id: string; tool: DrawTool; a: Point; b: Point; c?: Point; locked?: boolean; } // 수평선·십자선은 a만 씀. c는 곡선의 한가운데가 지나는 점

export const DEFAULT_STYLE: DrawStyle = { color: '#212529', width: 2, dash: 'solid' }; // 지표 색과 겹치지 않는 먹색
export const isOnePoint = (t: DrawTool) => t === 'hline' || t === 'cross';

export const DRAW_TOOLS: { key: DrawTool; label: string; hint: string }[] = [
  { key: 'trend', label: '추세선', hint: '시작점과 끝점을 차례로 누르세요' },
  { key: 'ray', label: '반직선', hint: '시작점과 지나갈 점을 차례로 누르세요' },
  { key: 'curve', label: '곡선', hint: '시작점과 끝점을 누르고, 휘어질 만큼 움직여 한 번 더 누르세요' },
  { key: 'hline', label: '수평선', hint: '선을 그을 가격을 누르세요' },
  { key: 'cross', label: '십자선', hint: '표시할 날짜와 가격을 누르세요' },
  { key: 'rect', label: '사각형', hint: '두 모서리를 차례로 누르세요' },
  { key: 'ellipse', label: '타원', hint: '두 모서리를 차례로 누르세요' },
  { key: 'fib', label: '피보나치', hint: '움직임의 시작점과 끝점을 차례로 누르세요' },
];

export const DRAW_COLORS: { hex: string; name: string }[] = [
  { hex: '#212529', name: '검정' }, { hex: '#868e96', name: '회색' }, { hex: '#e03131', name: '빨강' }, { hex: '#e8590c', name: '주황' }, { hex: '#f59f00', name: '노랑' },
  { hex: '#2f9e44', name: '초록' }, { hex: '#0c8599', name: '청록' }, { hex: '#1971c2', name: '파랑' }, { hex: '#7048e8', name: '보라' }, { hex: '#c2255c', name: '분홍' },
];
