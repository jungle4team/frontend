export interface Bar {
  time: number; // ms (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  pending?: boolean; // 아직 확정되지 않은 분봉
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
export type DrawTool = 'trend' | 'ray' | 'ext' | 'arrow' | 'hline' | 'vline' | 'cross' | 'curve' | 'channel' | 'pitchfork' | 'reg' | 'fib' | 'fibext' | 'fibch' | 'fibfan' | 'rect' | 'ellipse' | 'brush' | 'text' | 'measure' | 'position' | 'avwap';
export type DrawDash = 'solid' | 'dash' | 'dot';
export interface DrawStyle { color: string; width: number; dash: DrawDash; }
export interface Point { t: number; p: number; }
// 한 번 누르는 도구는 a만 쓴다. c는 세 번째 점, pts는 브러시, text는 글
export interface Drawing extends DrawStyle { id: string; tool: DrawTool; a: Point; b: Point; c?: Point; pts?: Point[]; text?: string; locked?: boolean; }

export const DEFAULT_STYLE: DrawStyle = { color: '#212529', width: 2, dash: 'solid' }; // 지표 색과 겹치지 않는 먹색
export const TEXT_SIZES = [12, 14, 17, 21]; // 글은 굵기 1~4를 글자 크기로 쓴다

// 수평선처럼 한 번, 평행 채널처럼 세 번 눌러 만드는 도구. 나머지는 두 번 (브러시는 끌어서)
const ONE: DrawTool[] = ['hline', 'vline', 'cross', 'text', 'avwap'];
const THREE: DrawTool[] = ['curve', 'channel', 'pitchfork', 'fibch', 'fibext', 'position'];
export const pointsOf = (tool: DrawTool) => (ONE.includes(tool) ? 1 : THREE.includes(tool) ? 3 : 2);

export type DrawGroup = '선' | '채널' | '피보나치' | '모양과 글' | '재기';
// short는 묶음 제목 아래에서 쓰는 짧은 이름
export const DRAW_TOOLS: { group: DrawGroup; key: DrawTool; label: string; short?: string; hint: string }[] = [
  { group: '선', key: 'trend', label: '추세선', hint: '시작점과 끝점을 차례로 누르세요' },
  { group: '선', key: 'ray', label: '반직선', hint: '시작점과 지나갈 점을 차례로 누르세요' },
  { group: '선', key: 'ext', label: '연장선', hint: '지나갈 두 점을 차례로 누르세요' },
  { group: '선', key: 'arrow', label: '화살표', hint: '시작점과 가리킬 곳을 차례로 누르세요' },
  { group: '선', key: 'hline', label: '수평선', hint: '선을 그을 가격을 누르세요' },
  { group: '선', key: 'vline', label: '수직선', hint: '선을 그을 날짜를 누르세요' },
  { group: '선', key: 'cross', label: '십자선', hint: '표시할 날짜와 가격을 누르세요' },
  { group: '선', key: 'curve', label: '곡선', hint: '시작점과 끝점을 누르고, 휘어질 만큼 움직여 한 번 더 누르세요' },
  { group: '채널', key: 'channel', label: '평행 채널', hint: '기준선의 두 점을 누르고, 폭만큼 떨어진 곳을 한 번 더 누르세요' },
  { group: '채널', key: 'pitchfork', label: '피치포크', hint: '시작할 점을 누르고, 그다음 고점과 저점을 차례로 누르세요' },
  { group: '채널', key: 'reg', label: '회귀 채널', hint: '평균선을 낼 구간의 처음과 끝을 차례로 누르세요' },
  { group: '피보나치', key: 'fib', label: '피보나치 되돌림', short: '되돌림', hint: '움직임의 시작점과 끝점을 차례로 누르세요' },
  { group: '피보나치', key: 'fibext', label: '피보나치 확장', short: '확장', hint: '움직임의 시작점과 끝점, 되돌림이 끝난 점을 차례로 누르세요' },
  { group: '피보나치', key: 'fibch', label: '피보나치 채널', short: '채널', hint: '기준선의 두 점을 누르고, 폭만큼 떨어진 곳을 한 번 더 누르세요' },
  { group: '피보나치', key: 'fibfan', label: '피보나치 팬', short: '속도저항 팬', hint: '움직임의 시작점과 끝점을 차례로 누르세요' },
  { group: '모양과 글', key: 'rect', label: '사각형', hint: '두 모서리를 차례로 누르세요' },
  { group: '모양과 글', key: 'ellipse', label: '타원', hint: '두 모서리를 차례로 누르세요' },
  { group: '모양과 글', key: 'brush', label: '브러시', hint: '누른 채 끌어서 그리세요' },
  { group: '모양과 글', key: 'text', label: '텍스트', hint: '글을 넣을 곳을 누르세요' },
  { group: '재기', key: 'measure', label: '가격·기간 재기', hint: '재고 싶은 두 점을 차례로 누르세요' },
  { group: '재기', key: 'position', label: '손익비', hint: '기준 가격, 목표 가격, 손절 가격을 차례로 누르세요' },
  { group: '재기', key: 'avwap', label: '기준일 평균가', hint: '평균을 내기 시작할 봉을 누르세요' },
];

export const DRAW_COLORS: { hex: string; name: string }[] = [
  { hex: '#212529', name: '검정' }, { hex: '#868e96', name: '회색' }, { hex: '#e03131', name: '빨강' }, { hex: '#e8590c', name: '주황' }, { hex: '#f59f00', name: '노랑' },
  { hex: '#2f9e44', name: '초록' }, { hex: '#0c8599', name: '청록' }, { hex: '#1971c2', name: '파랑' }, { hex: '#7048e8', name: '보라' }, { hex: '#c2255c', name: '분홍' },
];
