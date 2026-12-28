import type { Bar, ChartMarker, ChartType, Drawing, DrawStyle, DrawTool, EventKind, ExtraLine, ExtraPane, FillMark, IndicatorKey, Level, PaneKey, Point } from './types';
import { DEFAULT_STYLE, PANE_KEYS, pointsOf } from './types';
import * as I from './indicators';
import type { Series } from './indicators';
import { tickSize } from '../../shared/format';
import { fmtBar, fmtTick, REGULAR, slotOf, timeOf, type Frame } from './frames';
import { axisOf, hits, shapeOf, type LineStyle, type Surface, type XY } from './shapes';
import type { Pen } from './drawings';

const C = {
  bg: '#ffffff',
  grid: '#f1f3f5',
  axis: '#dee2e6',
  text: '#343a40',
  muted: '#868e96',
  tag: '#343a40',
  tagText: '#ffffff',
  up: '#e5383b',
  down: '#1e6fd9',
  upA: 'rgba(229,56,59,0.55)',
  downA: 'rgba(30,111,217,0.55)',
  plate: 'rgba(255,255,255,0.86)', // 봉과 겹치는 글자 뒤에 까는 바탕
  ink: '#212529', // 그림의 기본 먹색이 이 화면에서 보일 색
  sel: '#1c7ed6',
  selA: 'rgba(28,126,214,0.14)',
  band: 'rgba(28,126,214,0.08)', // 고른 구간
  strip: 'rgba(134,142,150,0.10)', // 구간을 고르는 날짜 줄
  line: '#1c7ed6',
  bb: '#ae3ec9',
  tenkan: '#1098ad',
  kijun: '#c2255c',
  spanA: '#2f9e44',
  spanB: '#d6336c',
  chikou: '#5c7cfa',
  fast: '#f08c00',
  slow: '#7048e8',
  obv: '#0ca678',
};
export type Theme = Partial<typeof C> & { font?: string };
export type DrawHandlers = Partial<Pick<ChartEngine, 'onDrawings' | 'onTool' | 'onPick' | 'onUndo' | 'onText'>>;
const MA = [
  { n: 5, color: '#f08c00' },
  { n: 20, color: '#0ca678' },
  { n: 60, color: '#7048e8' },
];
const KIND_COLOR: Record<EventKind, string> = { 공시: '#5f3dc4', 뉴스: '#0b7285', 수급: '#e8590c', 실적: '#2b8a3e' };
const AXIS_W = 76; // 오른쪽 가격축 너비
const TIME_H = 26; // 아래 시간축 높이
const PAD = 8; // 창 위아래 여백
const LABEL_ROOM = 170; // 주 차트가 이보다 낮으면 이름표 줄 없이 봉 위의 점으로만
const LABEL_Y = 54; // 등락률 이름표 줄의 가운데 (왼쪽 위 글자 두 줄 아래)
let FONT = '11px system-ui, "Malgun Gothic", sans-serif';
// 다른 화면에 넣을 때 색과 글꼴을 맞춤
export function setTheme(t: Theme) {
  const { font, ...colors } = t;
  Object.assign(C, colors);
  if (font) FONT = font;
}
// 그림의 먹색은 어두운 화면에서 밝은 색으로 보임. 저장값은 그대로
const tint = (color: string) => (color === DEFAULT_STYLE.color ? C.ink : color);
const onColor = (bg: string) => (bg === C.tag || bg === C.ink ? C.tagText : '#fff');
const newId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const trace = (ctx: CanvasRenderingContext2D, pts: XY[], closed?: boolean) => {
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  if (closed) ctx.closePath();
};

type X = (i: number) => number;
type PKey = 'main' | PaneKey | `x:${string}`; // x:는 밖에서 얹은 보조 창
interface Pane { key: PKey; top: number; h: number; min: number; max: number; }
type Line = ExtraLine;
interface Calc {
  src: Bar[];
  close: number[];
  vol: number[];
  // 아래는 켜진 지표만 채워짐
  ha?: Bar[];
  ma?: Series[];
  bb?: I.Bands;
  ichi?: I.Ichimoku;
  macd?: I.Macd;
  rsi?: I.Rsi;
  stoch?: I.Stoch;
  obv?: Series;
  volMa?: Series;
}
type CalcKey = 'ma' | 'bb' | 'ichi' | 'macd' | 'rsi' | 'stoch' | 'obv' | 'volMa';
const FIELD: Partial<Record<IndicatorKey, CalcKey>> = { ma: 'ma', bb: 'bb', ichimoku: 'ichi', macd: 'macd', rsi: 'rsi', stoch: 'stoch', obv: 'obv', vol: 'volMa' };
const emptyCalc = (): Calc => ({ src: [], close: [], vol: [] });
const sameBar = (a: Bar, b: Bar) => a.time === b.time && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume && a.pending === b.pending;
const fmtPrice = (v: number) => Math.round(v).toLocaleString('ko-KR');
const fmtBig = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e8) return `${(v / 1e8).toFixed(2)}억`;
  if (a >= 1e6) return `${Math.round(v / 1e4).toLocaleString('ko-KR')}만`; // 100만부터는 소수점 없이
  return a >= 1e4 ? `${(v / 1e4).toFixed(1)}만` : `${Math.round(v)}`;
};

export function niceTicks(min: number, max: number, count: number): number[] {
  const raw = (max - min) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(v);
  return out;
}

export interface View { spacing: number; pad: number; }
// 고른 구간. 이름표를 주면 구간 위에 같이 보여 줌
export interface RangeMark { from: number; to: number; label?: string; pct?: string; up?: boolean; }
export interface Cross { back: number; key: Pane['key'] | null; v: number; } // 끝에서 몇 번째 봉, 어느 창, 그 창의 값(가격)

// 여러 차트의 확대·이동·십자선을 묶음 (차트 탭과 비교 탭들).
// 봉 주기가 같고 양쪽 다 연동을 켠 차트끼리만 같이 움직임. 비교 탭마다 켜고 끌 수 있음
export interface Link { frame: Frame; cross: boolean; move: boolean; }
export class ChartSync {
  private all = new Map<ChartEngine, Link>();
  join(e: ChartEngine, mine: Link): () => void {
    if (mine.move) {
      for (const [o, l] of this.all) {
        const v = l.move && l.frame === mine.frame ? o.currentView() : null;
        if (!v) continue;
        e.applyView(v); // 먼저 있던 차트의 위치를 따라감
        break;
      }
    }
    this.all.set(e, mine);
    e.onView = (v, cross) =>
      this.all.forEach((l, o) => {
        if (o === e || l.frame !== mine.frame) return;
        if (l.move && mine.move) o.applyView(v);
        o.applyCross(l.cross && mine.cross ? cross : null);
      });
    return () => {
      this.all.delete(e);
      e.onView = undefined;
      e.applyCross(null);
    };
  }
}

export class ChartEngine {
  private el: HTMLElement;
  private cv = document.createElement('canvas');
  private ctx = this.cv.getContext('2d')!;
  private ro = new ResizeObserver(() => this.resize());
  private bars: Bar[] = [];
  private calc: Calc = emptyCalc();
  private dirtyFrom = 0; // 이 인덱스부터 지표를 다시 계산해야 함 (Infinity면 최신 상태)
  private type: ChartType = 'candle';
  private frame: Frame = 'day';
  session = REGULAR; // 분봉의 시각을 칸으로 셀 때의 하루 장 시간
  private fitted = false;
  onView?: (v: View, cross: Cross | null) => void; // 확대·이동하거나 봉을 가리킬 때 (ChartSync가 다른 차트에 전함)
  compact = false; // 비교용 작은 차트: 왼쪽 위 글자 자리를 비워 둠
  private ghost: Cross | null = null; // 같이 움직이는 다른 차트에서 가리킨 곳
  private sent: number | null = null; // 마지막으로 다른 차트에 알린 값
  private on = new Set<IndicatorKey>();
  private spacing = 8; // 봉 하나의 픽셀 폭
  private rightPad = 5; // 마지막 봉 오른쪽 빈 칸(봉 개수). 음수면 과거로 스크롤한 상태
  private mouse: { x: number; y: number } | null = null;
  private drag: { x: number; pad: number } | null = null;
  private raf = 0;
  private W = 0;
  private H = 0;
  private panes: Pane[] = [];
  readonly stats = { calcMs: 0, drawMs: 0, frames: 0 }; // 성능 측정용
  private markers: ChartMarker[] = [];
  private selected: string | null = null;
  private hits: { id: string; x: number; y: number; w?: number }[] = []; // 마지막으로 그린 사건 표시 위치 (클릭 판정용). w가 있으면 글자 이름표
  private down: { x: number; y: number } | null = null;
  onMarker?: (id: string) => void; // 사건 표시를 눌렀을 때
  // 구간 고르기: 아래 날짜 줄을 끌거나, 차트에서 Shift를 누르고 끎
  private range: RangeMark | null = null;
  private sweep: number | null = null; // 끌기 시작한 봉
  onRange?: (from: number, to: number, done: boolean) => void;
  onEdge?: () => void; // 가진 자료의 맨 앞까지 봤을 때 (더 옛날 봉을 이어 붙이려고)
  // 그리기
  private drawings: Drawing[] = [];
  private tool: DrawTool | null = null;
  private pending: Point | null = null; // 첫 점을 찍고 두 번째 점을 기다리는 중
  private pendingEnd: Point | null = null; // 곡선: 끝점까지 찍고 휘어질 곳을 기다리는 중
  private picked: string | null = null; // 선택된 그림
  private move: { id: string; part: 'a' | 'b' | 'c' | 'all'; from: Point; orig: Drawing } | null = null;
  onClear?: () => void; // 빈 곳을 눌러 고른 구간을 지울 때
  onDrawings?: (list: Drawing[]) => void; // 그림이 추가·이동·삭제됐을 때
  onTool?: (tool: DrawTool | null) => void; // 다 그렸거나 취소해서 도구가 풀렸을 때
  onPick?: (id: string | null, x: number, y: number) => void; // 그림을 선택하거나 해제했을 때 (x, y는 도구 막대를 띄울 자리)
  onUndo?: () => void; // Ctrl+Z
  onText?: (d: Drawing, at: XY, fresh: boolean) => void; // 글을 넣거나 고칠 때 (그림, 글 자리, 새 글인지)
  textWidth = 2; // 새 글의 크기 (굵기 1~4)
  private stroke: Point[] | null = null; // 브러시로 긋는 중인 점들
  private strokeAt = { x: 0, y: 0 };
  hidden = false; // 그림 숨기기
  keep = false; // 다 그려도 도구를 놓지 않고 이어서 그리기
  editing: string | null = null; // 글을 고치는 중인 그림은 캔버스에 안 그림
  // 다른 화면에 넣을 때 바꾸는 것들
  price: (v: number) => string = fmtPrice; // 가격 글자 (달러 등)
  tick: (v: number) => number = tickSize; // 호가 단위
  private mas = MA;
  private extraLines: ExtraLine[] = [];
  private extraPanes: ExtraPane[] = [];
  private levels: Level[] = [];
  private fills: FillMark[] = [];
  private fillHits: { x: number; y: number; text: string }[] = []; // 마지막으로 그린 체결 표시의 자리
  magnet = false; // 봉의 시가·고가·저가·종가에 붙기
  style: DrawStyle = DEFAULT_STYLE; // 새로 그릴 때 쓸 모양

  constructor(el: HTMLElement) {
    this.el = el;
    this.cv.style.display = 'block';
    this.cv.style.touchAction = 'none';
    this.cv.style.cursor = 'crosshair';
    this.cv.tabIndex = 0; // Delete·Esc 키를 받기 위해
    this.cv.style.outlineOffset = '-2px';
    this.cv.setAttribute('aria-label', '차트. 그림을 선택한 뒤 Delete로 지우고, Esc로 취소');
    el.appendChild(this.cv);
    this.cv.addEventListener('keydown', this.onKey);
    this.cv.addEventListener('pointerdown', this.onDown);
    this.cv.addEventListener('mousedown', this.noScroll);
    this.cv.addEventListener('pointermove', this.onMove);
    this.cv.addEventListener('pointerup', this.onUp);
    this.cv.addEventListener('pointerleave', this.onLeave);
    this.cv.addEventListener('dblclick', this.onDouble);
    this.cv.addEventListener('wheel', this.onWheel, { passive: false });
    this.ro.observe(el);
  }

  // ---------- 외부 API ----------
  setData(bars: Bar[], frame: Frame = 'day') {
    this.bars = bars.slice();
    this.frame = frame;
    this.fitted = false;
    this.fit();
    this.calc = emptyCalc();
    this.dirtyFrom = 0;
    this.request();
  }

  // 봉이 적으면(연봉 등) 화면이 비지 않게 폭을 넓힘
  base: number | null = null; // 첫 봉보다 앞선 기준 가격. 막 상장해서 봉이 하나뿐일 때 등락을 견줄 값
  axisScale = 1; // 축의 숫자를 다른 돈으로 적을 때의 배수. 눈금이 그 돈으로 딱 떨어지게 함
  fitBars = 0; // 처음에 적어도 이만큼의 봉이 들어갈 너비로. 옛날 봉을 나중에 더 붙일 때 씀
  private fit() {
    if (this.fitted || !this.W || !this.bars.length) return;
    this.fitted = true;
    this.spacing = Math.min(40, Math.max(8, (this.W - AXIS_W) / (Math.max(this.bars.length, this.fitBars) + 2)));
    this.rightPad = this.spacing > 16 ? 1 : 5;
    this.emit();
  }

  // 다른 차트의 확대·위치·가리킨 봉을 그대로 따라감. 끝 봉에서 얼마나 떨어졌는지로 맞춤
  applyView(v: View) {
    this.fitted = true;
    this.spacing = v.spacing;
    this.rightPad = this.clampPad(v.pad);
    this.request();
  }
  applyCross(cross: Cross | null) {
    this.ghost = cross;
    this.request();
  }
  currentView(): View | null {
    return this.fitted ? { spacing: this.spacing, pad: this.rightPad } : null;
  }
  private emit() {
    if (!this.onView) return;
    const m = this.ownMouse();
    const at = m && this.valueAt(m.y);
    this.sent = at ? at.v : null;
    this.onView({ spacing: this.spacing, pad: this.rightPad }, m && { back: this.bars.length - 1 - this.barAt(m.x), key: at?.p.key ?? null, v: at?.v ?? 0 });
  }
  // 차트 안을 가리키는 마우스 (축 위는 뺌)
  private ownMouse() {
    const m = this.mouse;
    return m && m.x < this.W - AXIS_W && m.y < this.H - TIME_H ? m : null;
  }
  private valueAt(py: number) {
    const p = this.panes.find((q) => py >= q.top && py < q.top + q.h);
    return p && { p, v: p.max - ((py - p.top - PAD) / (p.h - PAD * 2)) * (p.max - p.min) };
  }
  private barAt(px: number) {
    const last = this.bars.length - 1;
    return Math.min(last, Math.max(0, Math.floor(last + this.rightPad - (this.W - AXIS_W - px) / this.spacing + 1)));
  }

  // 실시간 봉 묶음을 통째로 받는다. 중간 봉이 보정되거나 늦은 이력이 앞에 붙어도 보던 확대·위치는 그대로 둔다
  sync(bars: Bar[], frame: Frame) {
    const old = this.bars;
    if (!old.length || frame !== this.frame || bars.length < old.length) return this.setData(bars, frame);
    let from = 0;
    while (from < old.length && sameBar(old[from], bars[from])) from++;
    if (from === bars.length) return;
    // 과거를 보고 있으면 뒤에 새 봉이 붙어도 화면을 붙들어 둔다
    if (this.rightPad < 0) {
      const end = old[old.length - 1].time;
      for (let i = bars.length - 1; i >= 0 && bars[i].time > end; i--) this.rightPad -= 1;
    }
    this.bars = bars.slice();
    this.dirtyFrom = Math.min(this.dirtyFrom, from);
    this.request();
  }

  // 같은 시간이면 마지막 봉 교체, 아니면 새 봉 추가 (실시간 갱신용). 바뀐 봉부터만 다시 계산하도록 표시
  update(bar: Bar) {
    const last = this.bars.length - 1;
    if (last >= 0 && this.bars[last].time === bar.time) {
      this.bars[last] = bar;
      this.dirtyFrom = Math.min(this.dirtyFrom, last);
    } else {
      this.bars.push(bar);
      this.dirtyFrom = Math.min(this.dirtyFrom, last + 1);
      if (this.rightPad < 0) this.rightPad -= 1; // 과거를 보고 있으면 화면 고정
    }
    this.request();
  }

  setMarkers(markers: ChartMarker[]) {
    this.markers = markers;
    this.request();
  }

  // 마지막으로 그린 사건 표시의 자리
  markerAt(id: string) {
    return this.hits.find((h) => h.id === id);
  }

  setRange(range: RangeMark | null) {
    this.range = range;
    this.request();
  }

  // 색을 바꾼 뒤 다시 그림
  repaint() {
    this.request();
  }

  // 옛날 봉을 앞에 이어 붙임. 보던 자리는 그대로
  extend(bars: Bar[]) {
    this.bars = bars.slice();
    this.calc = emptyCalc();
    this.dirtyFrom = 0;
    this.request();
  }

  // 마지막 봉부터 count개가 화면에 차게
  showLast(count: number) {
    if (!this.W) return;
    this.spacing = Math.min(40, Math.max(2, (this.W - AXIS_W) / (count + 3)));
    this.rightPad = this.spacing > 16 ? 1 : 3;
    this.fitted = true;
    this.emit();
    this.request();
  }

  setSelected(id: string | null) {
    this.selected = id;
    this.request();
  }

  // 그 시각의 봉이 화면 밖이면 가운데로 옮김
  focus(time: number) {
    const idx = this.idxAt(time);
    if (idx < 0 || idx >= this.bars.length) return; // 이 주기의 차트에는 없는 날
    this.waiting = this.W ? null : time; // 다른 탭에 가려져 있으면 보일 때 옮김
    if (!this.W) return;
    const last = this.bars.length - 1;
    const right = this.W - AXIS_W;
    const from = last + this.rightPad - right / this.spacing;
    const to = last + this.rightPad;
    if (idx > from + 2 && idx < to - 2) return;
    this.rightPad = this.clampPad(idx - last - 0.5 + right / (2 * this.spacing));
    this.emit();
    this.request();
  }


  lastBar(): Bar {
    return { ...this.bars[this.bars.length - 1] };
  }

  setType(type: ChartType) {
    this.type = type;
    this.calc.ha = undefined;
    this.request();
  }

  setIndicators(keys: IndicatorKey[]) {
    if (keys.includes('ichimoku') && !this.on.has('ichimoku')) this.rightPad = Math.max(this.rightPad, 27); // 구름대 미래 구간 보이게
    // 끈 지표의 결과는 버림 → 다시 켜면 처음부터 계산
    this.on.forEach((k) => {
      const f = FIELD[k];
      if (f && !keys.includes(k)) this.calc[f] = undefined;
    });
    this.on = new Set(keys);
    this.request();
  }

  setMas(mas: { n: number; color: string }[]) {
    if (mas.length === this.mas.length && mas.every((m, i) => m.n === this.mas[i].n && m.color === this.mas[i].color)) return;
    this.mas = mas;
    this.calc.ma = undefined;
    this.request();
  }

  setExtras(lines: ExtraLine[], panes: ExtraPane[]) {
    this.extraLines = lines;
    this.extraPanes = panes;
    this.request();
  }

  setLevels(levels: Level[]) {
    this.levels = levels;
    this.request();
  }

  setFills(fills: FillMark[]) {
    this.fills = fills;
    this.request();
  }

  setDrawings(list: Drawing[]) {
    this.drawings = list;
    if (this.picked && !list.some((d) => d.id === this.picked)) this.pick(null);
    this.request();
  }

  setTool(tool: DrawTool | null) {
    if (tool === this.tool) return;
    this.tool = tool;
    this.pending = this.pendingEnd = this.stroke = null;
    if (tool) {
      this.pick(null);
      this.focusCanvas();
    }
    this.request();
  }

  unpick() {
    this.pick(null);
  }

  // 그리기에서 일어난 일을 받을 곳. 비워 부르면 연결을 끊음
  listen(h: DrawHandlers = {}) {
    this.onDrawings = h.onDrawings;
    this.onTool = h.onTool;
    this.onPick = h.onPick;
    this.onUndo = h.onUndo;
    this.onText = h.onText;
  }

  // 새로 그릴 때의 설정과 숨기기
  setPen(pen: Pen) {
    this.style = pen.style;
    this.textWidth = pen.textWidth;
    this.magnet = pen.magnet;
    this.keep = pen.keep;
    this.hidden = pen.hidden;
    if (pen.hidden) this.pick(null);
    this.request();
  }

  // 글을 고치는 동안 그 그림은 캔버스에서 뺌
  setEditing(id: string | null) {
    this.editing = id;
    this.request();
  }

  focusCanvas() {
    this.cv.focus({ preventScroll: true });
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.cv.remove();
  }

  // ---------- 입력 ----------
  // 구간을 고르는 화면(onRange)에서는 왼쪽 끌기가 구간 고르기이고, 차트는 휠을 누른 채(또는 Shift를 누르고) 끌어서 옮김.
  // 그 밖의 화면에서는 왼쪽 끌기로도 옮김
  private onDown = (e: PointerEvent) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey && this.onRange && !this.tool)) {
      this.cv.setPointerCapture(e.pointerId);
      this.drag = { x: e.offsetX, pad: this.rightPad };
      this.cv.style.cursor = 'grabbing';
      return;
    }
    if (e.button !== 0) return;
    this.cv.setPointerCapture(e.pointerId);
    this.down = { x: e.offsetX, y: e.offsetY };
    if (this.onRange && !this.tool && e.offsetX < this.W - AXIS_W && e.offsetY > this.H - TIME_H) {
      this.sweep = this.barAt(e.offsetX);
      this.pick(null);
      return;
    }
    if (this.tool === 'brush') {
      const q = this.finePoint(e.offsetX, e.offsetY);
      if (q) {
        this.stroke = [q];
        this.strokeAt = { x: e.offsetX, y: e.offsetY };
        this.request();
      }
      return;
    }
    if (this.tool) {
      // 첫 점. 두 번 눌러도 되고, 누른 채 끌어도 됨
      if (!this.pending) this.pending = this.pointAt(e.offsetX, e.offsetY);
      return;
    }
    const hit = this.hitAt(e.offsetX, e.offsetY) ? null : this.drawingAt(e.offsetX, e.offsetY);
    const from = hit && this.pointAt(e.offsetX, e.offsetY);
    if (hit && from && !hit.d.locked) {
      this.pick(hit.d.id);
      this.move = { id: hit.d.id, part: hit.part, from, orig: hit.d };
      return;
    }
    if (this.onRange) {
      this.maybe = e.offsetX < this.W - AXIS_W; // 조금 움직이면 그때부터 구간 고르기
      return;
    }
    this.drag = { x: e.offsetX, pad: this.rightPad };
    this.cv.style.cursor = 'grabbing';
  };
  private maybe = false;
  private noScroll = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); }; // 휠을 눌렀을 때 브라우저가 화면을 굴리지 않게
  private hitAt(x: number, y: number) {
    return this.hits.find((h) => (h.w ? Math.abs(h.x - x) <= h.w / 2 + 3 && Math.abs(h.y - y) <= 12 : (h.x - x) ** 2 + (h.y - y) ** 2 <= 11 * 11));
  }
  private setCursor(x: number, y: number) {
    if (this.onRange && !this.tool && y > this.H - TIME_H && x < this.W - AXIS_W) {
      this.cv.style.cursor = 'ew-resize';
      return;
    }
    const d = this.tool || this.hitAt(x, y) ? null : this.drawingAt(x, y)?.d;
    this.cv.style.cursor = this.tool ? 'crosshair' : !d ? (this.hitAt(x, y) ? 'pointer' : 'crosshair') : d.locked ? 'pointer' : 'move';
  }
  private onMove = (e: PointerEvent) => {
    this.mouse = { x: e.offsetX, y: e.offsetY };
    if (this.stroke && this.down && this.stroke.length < 500 && Math.hypot(e.offsetX - this.strokeAt.x, e.offsetY - this.strokeAt.y) >= 3) {
      const q = this.finePoint(e.offsetX, e.offsetY);
      if (q) {
        this.stroke.push(q);
        this.strokeAt = { x: e.offsetX, y: e.offsetY };
      }
    }
    if (this.maybe && this.down && Math.abs(e.offsetX - this.down.x) > 4) {
      this.maybe = false;
      this.sweep = this.barAt(this.down.x);
      this.pick(null);
      this.cv.style.cursor = 'ew-resize';
    }
    if (this.sweep !== null) this.sweepTo(e.offsetX, false);
    else if (this.move) this.moveTo(e.offsetX, e.offsetY);
    else if (this.drag) this.rightPad = this.clampPad(this.drag.pad - (e.offsetX - this.drag.x) / this.spacing);
    else this.setCursor(e.offsetX, e.offsetY);
    this.emit();
    this.request();
  };
  private onUp = (e: PointerEvent) => {
    if (this.cv.hasPointerCapture(e.pointerId)) this.cv.releasePointerCapture(e.pointerId);
    this.maybe = false;
    const d = this.down;
    if (!d) {
      this.drag = null;
      this.setCursor(e.offsetX, e.offsetY);
      return;
    }
    const still = Math.abs(e.offsetX - d.x) < 4 && Math.abs(e.offsetY - d.y) < 4; // 거의 안 움직이고 뗐으면 클릭
    if (this.sweep !== null) {
      this.sweepTo(e.offsetX, true);
      this.sweep = null;
    } else if (this.tool === 'brush') {
      const pts = this.stroke;
      this.stroke = null;
      if (pts && pts.length > 1) this.finish({ id: newId(), tool: 'brush', a: pts[0], b: pts[pts.length - 1], pts, ...this.style });
    } else if (this.tool) {
      this.finishPoint(e.offsetX, e.offsetY, still);
    } else if (this.move) {
      if (!still) this.commit(this.drawings);
      else this.drawings = this.drawings.map((x) => (x.id === this.move!.id ? this.move!.orig : x));
      this.move = null;
    } else if (still) {
      const h = this.hitAt(e.offsetX, e.offsetY);
      if (h) this.onMarker?.(h.id);
      else {
        const id = this.drawingAt(e.offsetX, e.offsetY)?.d.id ?? null; // 잠긴 그림은 여기서 선택만 됨
        if (!id && !this.picked && this.range) this.onClear?.(); // 고른 그림이 있으면 그것부터 풀고, 다음에 구간을 지움
        this.pick(id);
      }
    }
    this.down = null;
    this.drag = null;
    this.setCursor(e.offsetX, e.offsetY);
    this.request();
  };
  private sweepTo(px: number, done: boolean) {
    const at = this.barAt(Math.min(this.W - AXIS_W - 1, Math.max(0, px)));
    const [a, b] = at < this.sweep! ? [at, this.sweep!] : [this.sweep!, at];
    this.onRange?.(this.bars[a].time, this.bars[b].time, done);
  }
  private onKey = (e: KeyboardEvent) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.picked) {
      e.preventDefault();
      this.commit(this.drawings.filter((d) => d.id !== this.picked));
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.onUndo?.();
    } else if (e.key === 'Escape') {
      // 여기서 취소할 것이 있으면 상세 창은 닫지 않는다
      if (this.pending || this.stroke || this.tool || this.picked) e.preventDefault();
      if (this.pending || this.stroke) this.pending = this.pendingEnd = this.stroke = null;
      else if (this.tool) this.endTool();
      else this.pick(null);
      this.request();
    }
  };
  private onDouble = (e: MouseEvent) => {
    const d = this.tool ? null : this.drawingAt(e.offsetX, e.offsetY)?.d;
    if (d?.tool === 'text' && !d.locked) this.editText(d);
  };
  private onLeave = () => {
    if (this.drag) return;
    this.mouse = null;
    this.emit();
    this.request();
  };
  // 마우스 아래 봉을 고정한 채로 확대·축소
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      // 옆으로 미는 휠과 터치패드는 옮기기
      this.rightPad = this.clampPad(this.rightPad + (e.deltaX || e.deltaY) / 2 / this.spacing);
      this.emit();
      this.request();
      return;
    }
    const right = this.W - AXIS_W;
    const last = this.bars.length - 1;
    const anchor = last + this.rightPad - (right - e.offsetX) / this.spacing;
    this.spacing = Math.min(40, Math.max(2, this.spacing * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    this.rightPad = this.clampPad(anchor - last + (right - e.offsetX) / this.spacing);
    this.emit();
    this.request();
  };
  private clampPad(v: number) {
    return Math.min(40, Math.max(-(this.bars.length - 5), v));
  }

  // ---------- 그리기 ----------
  private pick(id: string | null) {
    if (id === this.picked) return;
    this.picked = id;
    const d = this.drawings.find((v) => v.id === id);
    if (d && this.panes[0]) {
      // 도구 막대가 그림을 덮지 않게 그림의 오른쪽 아래에
      const { pts } = this.shape(d);
      const x = Math.min(Math.max(...pts.map((q) => q.x)) - 20, this.W - AXIS_W - 250);
      const y = Math.max(...pts.map((q) => q.y)) + 16;
      this.onPick?.(id, Math.max(8, x), Math.max(8, Math.min(y, this.H - TIME_H - 50)));
    } else this.onPick?.(null, 0, 0);
    this.request();
  }
  private endTool() {
    this.tool = null;
    this.pending = this.pendingEnd = this.stroke = null;
    this.onTool?.(null);
  }
  private commit(list: Drawing[]) {
    this.setDrawings(list);
    this.onDrawings?.(list);
  }

  // 봉 번호 ↔ 시각. 마지막 봉 뒤(미래)와 첫 봉 앞도 같은 주기로 이어진다고 봄.
  // 다른 주기에서 찍은 시각이면 그 시각이 들어가는 봉을 찾으므로, 봉을 바꿔도 그림과 사건이 같은 날짜에 있음
  private timeAt(i: number): number {
    const last = this.bars.length - 1;
    if (i >= 0 && i <= last) return this.bars[i].time;
    const edge = i < 0 ? 0 : last;
    return timeOf(this.frame, slotOf(this.frame, this.bars[edge].time, this.session) + i - edge, this.session);
  }
  private idxAt(t: number): number {
    const last = this.bars.length - 1;
    const slot = slotOf(this.frame, t, this.session);
    const first = slotOf(this.frame, this.bars[0].time, this.session);
    const end = slotOf(this.frame, this.bars[last].time, this.session);
    if (slot < first) return slot - first;
    if (slot >= end) return last + slot - end;
    const at = timeOf(this.frame, slot, this.session);
    let lo = 0;
    let hi = last;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.bars[mid].time <= at) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  private dateOf(t: number) {
    return fmtBar(this.frame, t, this.bars[this.bars.length - 1].time);
  }

  // 화면 좌표 → (시각, 가격). 자석이 켜져 있으면 봉의 시가·고가·저가·종가 근처에서 그 값에 딱 붙음
  private pointAt(px: number, py: number): Point | null {
    const p = this.panes[0];
    const right = this.W - AXIS_W;
    if (!p || px > right || px < 0 || py < p.top || py > p.top + p.h) return null;
    const i = Math.round(this.bars.length - 1 + this.rightPad + 0.5 - (right - px) / this.spacing);
    let price = p.max - ((py - p.top - PAD) / (p.h - PAD * 2)) * (p.max - p.min);
    const step = this.tick(price);
    price = Math.round(price / step) * step; // 실제로 있는 호가로
    const b = this.bars[i];
    if (b && this.magnet) {
      let near = 14;
      for (const v of [b.open, b.high, b.low, b.close]) {
        const gap = Math.abs(this.y(p, v) - py);
        if (gap < near) {
          near = gap;
          price = v;
        }
      }
    }
    return { t: this.timeAt(i), p: price };
  }
  private xOf(i: number) {
    return this.W - AXIS_W - (this.bars.length - 1 + this.rightPad - i + 0.5) * this.spacing;
  }
  private toXY(pt: Point) {
    return { x: this.xOf(this.idxAt(pt.t)), y: this.y(this.panes[0], pt.p) };
  }
  // 봉 사이의 자리까지 담는 번호와 시각. 브러시처럼 손으로 그은 선에 씀
  private idxFine(t: number) {
    const i = this.idxAt(t);
    const a = this.timeAt(i);
    const b = this.timeAt(i + 1);
    return b > a ? i + Math.min(0.999, Math.max(0, (t - a) / (b - a))) : i;
  }
  private timeFine(f: number) {
    const i = Math.floor(f);
    const a = this.timeAt(i);
    return a + (this.timeAt(i + 1) - a) * (f - i);
  }
  private toXYFine(pt: Point) {
    return { x: this.xOf(this.idxFine(pt.t)), y: this.y(this.panes[0], pt.p) };
  }
  private finePoint(px: number, py: number): Point | null {
    const p = this.panes[0];
    const right = this.W - AXIS_W;
    if (!p || px > right || px < 0 || py < p.top || py > p.top + p.h) return null;
    const f = this.bars.length - 1 + this.rightPad + 0.5 - (right - px) / this.spacing;
    return { t: this.timeFine(f), p: p.max - ((py - p.top - PAD) / (p.h - PAD * 2)) * (p.max - p.min) };
  }

  private finishPoint(px: number, py: number, still: boolean) {
    const a = this.pending;
    const b = this.pointAt(px, py);
    if (!a || !b) return; // 차트 밖에서 누르거나 뗀 경우: 무시하고 계속 기다림
    const tool = this.tool!;
    const n = pointsOf(tool);
    if (n > 1 && !this.pendingEnd && ((a.t === b.t && a.p === b.p) || (still && this.firstClick()))) return;
    let end = b;
    let c: Point | undefined;
    if (n === 3) {
      if (!this.pendingEnd) {
        this.pendingEnd = b;
        return;
      }
      end = this.pendingEnd;
      if (b.t === end.t && b.p === end.p) return; // 끝점을 두 번 누른 경우
      c = b;
    }
    this.finish({ id: newId(), tool, a: n === 1 ? b : a, b: n === 1 ? b : end, ...(c && { c }), ...this.style, ...(tool === 'text' && { width: this.textWidth }) });
  }
  private finish(d: Drawing) {
    // 글은 적은 뒤에 그림이 됨
    if (d.tool === 'text') {
      this.endTool();
      this.onText?.(d, this.toXY(d.a), true);
      return;
    }
    if (this.keep) {
      this.pending = this.pendingEnd = null;
      this.commit([...this.drawings, d]);
      return;
    }
    this.endTool();
    this.commit([...this.drawings, d]);
    this.pick(d.id);
  }
  // 방금 누른 자리가 첫 점 자신이면 아직 첫 번째 클릭
  private firstClick() {
    const at = this.down && this.pointAt(this.down.x, this.down.y);
    return !!at && !!this.pending && at.t === this.pending.t && at.p === this.pending.p;
  }

  private moveTo(px: number, py: number) {
    const m = this.move!;
    const to = this.pointAt(px, py);
    if (!to) return;
    const next: Drawing = m.part === 'all' ? this.shifted(m.orig, this.idxAt(to.t) - this.idxAt(m.from.t), to.p - m.from.p) : { ...m.orig, [m.part]: to };
    this.drawings = this.drawings.map((d) => (d.id === m.id ? next : d));
  }
  // 그림 전체를 봉 di칸, 가격 dp만큼 옮긴 것
  private shifted(d: Drawing, di: number, dp: number): Drawing {
    const move = (q: Point): Point => ({ t: di ? this.timeAt(this.idxAt(q.t) + di) : q.t, p: q.p + dp });
    const fine = (q: Point): Point => ({ t: di ? this.timeFine(this.idxFine(q.t) + di) : q.t, p: q.p + dp });
    return { ...d, a: move(d.a), b: move(d.b), ...(d.c && { c: move(d.c) }), ...(d.pts && { pts: d.pts.map(fine) }) };
  }
  // 복제한 그림이 원래 것과 겹치지 않게 조금 옮긴 사본
  copyOf(d: Drawing): Drawing {
    const p = this.panes[0];
    const dp = -(18 / Math.max(1, p.h - PAD * 2)) * (p.max - p.min);
    return { ...this.shifted(d, Math.max(1, Math.round(18 / this.spacing)), dp), id: newId(), locked: false };
  }
  select(id: string | null) {
    this.pick(id);
  }
  // 글 고치기 창을 띄운다
  editText(d: Drawing) {
    this.pick(null);
    this.onText?.(d, this.toXY(d.a), false);
  }

  // 그 자리에 있는 그림. 나중에 그린 것(위에 있는 것)부터 찾음
  private drawingAt(x: number, y: number): { d: Drawing; part: 'a' | 'b' | 'c' | 'all' } | null {
    const p = this.panes[0];
    const right = this.W - AXIS_W;
    if (this.hidden || !p || x > right || y > p.top + p.h) return null;
    for (let k = this.drawings.length - 1; k >= 0; k--) {
      const d = this.drawings[k];
      const s = this.shape(d);
      if (d.id === this.picked) {
        const h = s.handles.find((v) => v.part !== 'all' && Math.hypot(x - v.x, y - v.y) <= 8);
        if (h) return { d, part: h.part };
      }
      if (hits(s, x, y)) return { d, part: 'all' };
    }
    return null;
  }

  // 모양 계산에 빌려 주는 것. 가격 창이 있을 때만 부른다
  private surface(): Surface {
    const main = this.panes[0];
    return {
      bars: this.bars,
      frame: this.frame,
      spacing: this.spacing,
      ctx: this.ctx,
      mainHeight: main.h,
      price: this.price,
      y: (v) => this.y(main, v),
      xOf: (i) => this.xOf(i),
      idxAt: (t) => this.idxAt(t),
      toXY: (q) => this.toXY(q),
      toXYFine: (q) => this.toXYFine(q),
      dateOf: (t) => this.dateOf(t),
    };
  }
  private shape(d: Drawing, on = false, draft = false) {
    return shapeOf(this.surface(), d, { right: this.W - AXIS_W, bottom: this.H - TIME_H, on, draft, up: C.up, down: C.down, font: FONT, family: FONT.replace(/^[\d.]+px\s+/, '') });
  }

  // 배경을 깔아 봉과 겹쳐도 읽히는 글자
  private note(text: string, x: number, y: number, color: string) {
    const { ctx } = this;
    const w = ctx.measureText(text).width;
    ctx.fillStyle = C.plate;
    ctx.fillRect(x - 3, y - 8, w + 6, 16);
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.fillText(text, x, y);
  }

  private drawDrawing(d: Drawing, draft: boolean) {
    if (d.id && d.id === this.editing) return;
    const { ctx } = this;
    const on = !draft && d.id === this.picked;
    const s = this.shape(d, on, draft);
    const color = tint(d.color);
    const dashOf = (w: number) => (d.dash === 'dash' ? [w * 4, w * 3] : d.dash === 'dot' ? [w, w * 2] : []);
    const stroke = (o: LineStyle = {}) => {
      const w = o.width ?? d.width;
      ctx.strokeStyle = o.color ?? color;
      ctx.lineWidth = w;
      ctx.setLineDash(o.dash ?? dashOf(w));
      ctx.stroke();
    };
    ctx.save();
    if (draft) ctx.globalAlpha = 0.6;
    for (const f of s.fills) {
      ctx.save();
      ctx.globalAlpha *= f.alpha;
      ctx.fillStyle = f.color ?? color;
      trace(ctx, f.pts, true);
      ctx.fill();
      ctx.restore();
    }
    for (const [a, b, o] of s.lines) {
      trace(ctx, [a, b]);
      stroke(o);
    }
    for (const q of s.paths) {
      trace(ctx, q.pts, q.closed);
      stroke(q.style);
    }
    for (const h of s.arrows) {
      ctx.fillStyle = h.color ?? color;
      trace(ctx, h.pts, true);
      ctx.fill();
    }
    ctx.setLineDash([]);
    for (const t of s.texts) {
      ctx.fillStyle = C.plate;
      ctx.beginPath();
      ctx.roundRect(t.x, t.y, t.w, t.h, 4);
      ctx.fill();
      ctx.font = `${t.size}px ${FONT.replace(/^[\d.]+px\s+/, '')}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = color;
      t.rows.forEach((r, i) => ctx.fillText(r, t.x + 6, t.y + 3 + t.size * 1.4 * (i + 0.5)));
    }
    ctx.font = FONT;
    const right = this.W - AXIS_W;
    for (const l of s.labels) {
      const w = ctx.measureText(l.text).width;
      const lx = l.align === 'center' ? l.x - w / 2 : l.x;
      this.note(l.text, lx < right ? Math.min(lx, right - w - 4) : lx, l.y, l.color ?? color); // 가격축에 잘리지 않게
    }
    if (on) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.sel;
      ctx.fillStyle = C.bg;
      for (const h of s.handles) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      for (const t of s.texts) {
        ctx.beginPath();
        ctx.roundRect(t.x - 2, t.y - 2, t.w + 4, t.h + 4, 5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 축에 표시: 수평선·십자선·평균가의 값과 수직선의 날짜는 항상, 선택한 그림은 양 끝의 가격과 날짜를 띠와 함께
  private drawAxisTags(p: Pane, x: X, right: number) {
    if (this.hidden || !this.drawings.length) return;
    const { ctx, H } = this;
    const surface = this.surface();
    const priceTag = (v: number, bg: string) => {
      const ty = this.y(p, v);
      if (ty > p.top && ty < p.top + p.h) this.tag(right, ty, this.price(v), bg);
    };
    const dateTag = (t: number, bg: string) => {
      const ex = x(this.idxAt(t));
      if (ex < 0 || ex > right) return;
      const text = this.dateOf(this.timeAt(this.idxAt(t)));
      const w = ctx.measureText(text).width + 12;
      ctx.fillStyle = bg;
      ctx.fillRect(ex - w / 2, H - TIME_H + 1, w, TIME_H);
      ctx.fillStyle = onColor(bg);
      ctx.textAlign = 'center';
      ctx.fillText(text, ex, H - TIME_H / 2);
    };
    for (const d of this.drawings) {
      if (d.id === this.picked) continue;
      if (d.tool === 'hline' || d.tool === 'cross' || d.tool === 'avwap') axisOf(surface, d).prices.forEach((v) => priceTag(v, tint(d.color)));
      if (d.tool === 'vline') dateTag(d.a.t, tint(d.color));
    }
    const d = this.drawings.find((v) => v.id === this.picked);
    if (!d) return;
    const { prices, dates } = axisOf(surface, d);
    ctx.fillStyle = C.selA;
    if (prices.length > 1) {
      const ys = prices.map((v) => Math.min(p.top + p.h, Math.max(p.top, this.y(p, v))));
      ctx.fillRect(right + 1, Math.min(...ys), AXIS_W, Math.max(...ys) - Math.min(...ys));
    }
    if (dates.length > 1) {
      const xs = dates.map((t) => Math.min(right, Math.max(0, x(this.idxAt(t)))));
      ctx.fillRect(Math.min(...xs), H - TIME_H + 1, Math.max(...xs) - Math.min(...xs), TIME_H);
    }
    prices.forEach((v) => priceTag(v, C.sel));
    dates.forEach((t) => dateTag(t, C.sel));
  }

  // 아직 완성되지 않은 그림 (첫 점 ~ 마우스 위치)
  private draft(): Drawing | null {
    if (!this.tool) return null;
    if (this.stroke) return { id: '', tool: 'brush', a: this.stroke[0], b: this.stroke[this.stroke.length - 1], pts: this.stroke, ...this.style };
    const m = this.mouse;
    if (!m || this.tool === 'brush' || this.tool === 'text') return null;
    const b = this.pointAt(m.x, m.y);
    if (!b) return null;
    if (pointsOf(this.tool) === 1) return { id: '', tool: this.tool, a: b, b, ...this.style };
    const end = this.pendingEnd;
    if (this.pending && end) {
      const c = b.t === end.t && b.p === end.p ? undefined : b;
      return { id: '', tool: this.tool, a: this.pending, b: end, c, ...this.style };
    }
    return this.pending && { id: '', tool: this.tool, a: this.pending, b, ...this.style };
  }
  // 날짜 줄 위의 모든 창을 지나는 그림 (수직선)
  private across(right: number, fn: () => void) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, right, this.H - TIME_H);
    ctx.clip();
    fn();
    ctx.restore();
  }

  // ---------- 렌더링 ----------
  private waiting: number | null = null;
  private resize() {
    const dpr = window.devicePixelRatio || 1;
    this.W = this.el.clientWidth;
    this.H = this.el.clientHeight;
    this.cv.width = Math.round(this.W * dpr);
    this.cv.height = Math.round(this.H * dpr);
    this.cv.style.width = `${this.W}px`;
    this.cv.style.height = `${this.H}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fit();
    if (this.W && this.waiting !== null) this.focus(this.waiting);
    this.draw();
  }

  // 100ms마다 갱신이 와도 화면 주사율에 맞춰 한 번만 그림
  private request() {
    if (!this.raf) this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private getCalc(): Calc {
    const t0 = performance.now();
    const c = this.calc;
    const n = this.bars.length;
    const from = Math.min(this.dirtyFrom, n);
    for (let i = from; i < n; i++) {
      c.close[i] = this.bars[i].close;
      c.vol[i] = this.bars[i].volume;
    }
    // 처음 켠 지표는 0부터, 이미 계산된 지표는 바뀐 봉부터만 다시 계산
    const run = <T>(cur: T | undefined, fn: (out: T | undefined, start: number) => T): T => (cur && from >= n ? cur : fn(cur, cur ? from : 0));
    if (this.type === 'heikin') c.ha = run(c.ha, (o, s) => I.heikinAshi(this.bars, o, s));
    if (this.on.has('ma')) c.ma = run(c.ma, (o, s) => this.mas.map((m, k) => I.sma(c.close, m.n, o?.[k], s)));
    if (this.on.has('bb')) c.bb = run(c.bb, (o, s) => I.bollinger(c.close, 20, 2, o, s));
    if (this.on.has('ichimoku')) c.ichi = run(c.ichi, (o, s) => I.ichimoku(this.bars, 9, 26, 52, 26, o, s));
    if (this.on.has('macd')) c.macd = run(c.macd, (o, s) => I.macd(c.close, 12, 26, 9, o, s));
    if (this.on.has('rsi')) c.rsi = run(c.rsi, (o, s) => I.rsi(c.close, 14, o, s));
    if (this.on.has('stoch')) c.stoch = run(c.stoch, (o, s) => I.stochastic(this.bars, 14, 3, 3, o, s));
    if (this.on.has('obv')) c.obv = run(c.obv, (o, s) => I.obv(this.bars, o, s));
    if (this.on.has('vol')) c.volMa = run(c.volMa, (o, s) => I.sma(c.vol, 20, o, s));
    c.src = this.type === 'heikin' ? c.ha! : this.bars; // 지표는 항상 실제 가격 기준
    this.dirtyFrom = Infinity;
    this.stats.calcMs = performance.now() - t0;
    return c;
  }
  private y(p: Pane, v: number) {
    return p.top + PAD + ((p.max - v) / (p.max - p.min)) * (p.h - PAD * 2);
  }

  private fmt(key: Pane['key'], v: number) {
    if (key === 'main') return this.price(v);
    if (key === 'vol' || key === 'obv') return fmtBig(v);
    if (key === 'macd') return v.toFixed(Math.abs(v) < 100 ? 1 : 0);
    if (key.startsWith('x:') && Math.abs(v) >= 1000) return fmtBig(v);
    return v.toFixed(1);
  }

  private draw() {
    const t0 = performance.now();
    this.stats.calcMs = 0;
    this.render();
    this.stats.drawMs = performance.now() - t0;
    this.stats.frames++;
  }

  private render() {
    const { ctx, W, H } = this;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    if (!this.bars.length || W < 120 || H < 120) return;

    const c = this.getCalc();
    this.hits = [];
    const last = this.bars.length - 1;
    const right = W - AXIS_W;
    const x: X = (i) => right - (last + this.rightPad - i + 0.5) * this.spacing;
    const from = Math.max(0, Math.floor(last + this.rightPad - right / this.spacing));
    const to = Math.min(last, Math.ceil(last + this.rightPad));
    const end = Math.ceil(last + this.rightPad) + 1; // 미래 구간 포함 끝

    const subs: PKey[] = [...PANE_KEYS.filter((k) => this.on.has(k)), ...this.extraPanes.map((e): PKey => `x:${e.id}`)];
    const subH = subs.length ? Math.min(120, ((H - TIME_H) * 0.5) / subs.length) : 0;
    const lines = this.overlays(c);
    const main = this.mainPane(c, lines, from, to, end, H - TIME_H - subH * subs.length);
    this.panes = [main, ...subs.map((k, n) => this.subPane(k, c, from, to, main.h + n * subH, subH))];

    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    const sel = this.rangeAt(x, right);
    if (this.onRange) {
      ctx.fillStyle = C.strip;
      ctx.fillRect(0, H - TIME_H, right, TIME_H);
    }
    if (sel) {
      ctx.fillStyle = C.band;
      ctx.fillRect(sel.x1, 0, sel.x2 - sel.x1, H);
    }
    this.drawTime(x, from, to, right);
    this.panes.forEach((p) => this.drawAxis(p, right));
    if (from <= 0 && right / this.spacing < this.bars.length + 60) this.onEdge?.();

    const draft = this.draft();
    const shown = this.hidden ? [] : this.drawings;
    this.clip(main, right, () => {
      if (this.on.has('ichimoku')) this.fillBetween(main, c.ichi!.spanA, c.ichi!.spanB, x, from - 1, end, (i) => (c.ichi!.spanA[i]! >= c.ichi!.spanB[i]! ? 'rgba(47,158,68,0.14)' : 'rgba(214,51,108,0.14)'));
      if (this.on.has('bb')) this.fillBetween(main, c.bb!.up, c.bb!.dn, x, from - 1, to + 1, () => 'rgba(174,62,201,0.07)');
      if (this.on.has('vp')) this.drawProfile(main, from, to, right);
      this.drawPrice(main, c.src, x, from, to);
      const named = this.markers.some((m) => m.label);
      if (!named) this.drawMarkers(main, x, from, to, sel);
      lines.forEach((l) => (l.dots ? this.dots(main, l, x, from, to, c.close) : this.line(main, l.data, x, from - 1, end, l.color, 1.4, l.dash)));
      this.drawLevels(main, x, right);
      this.drawFills(main, x, from, to);
      this.hline(main, this.bars[last].close, this.lastColor(), [2, 3]);
      shown.forEach((d) => d.tool !== 'vline' && this.drawDrawing(d, false));
      if (draft && draft.tool !== 'vline') this.drawDrawing(draft, true);
      if (named) this.drawMarkers(main, x, from, to, sel); // 이름표는 지표와 그림에 가려지지 않게 맨 위에
    });
    this.panes.slice(1).forEach((p) => this.clip(p, right, () => this.drawSub(p, c, x, from, to)));
    this.across(right, () => {
      shown.forEach((d) => d.tool === 'vline' && this.drawDrawing(d, false));
      if (draft?.tool === 'vline') this.drawDrawing(draft, true);
    });

    // 창 구분선, 가격축 경계
    ctx.strokeStyle = C.axis;
    ctx.beginPath();
    this.panes.forEach((p) => {
      ctx.moveTo(0, Math.round(p.top + p.h) - 0.5);
      ctx.lineTo(W, Math.round(p.top + p.h) - 0.5);
    });
    ctx.moveTo(right + 0.5, 0);
    ctx.lineTo(right + 0.5, H);
    ctx.stroke();
    for (const l of this.levels) {
      const ly = this.y(main, l.price);
      if (l.tag && ly > 9 && ly < main.h - 9) this.tag(right, ly, this.price(l.price), l.color);
    }
    this.drawAxisTags(main, x, right);
    this.tag(right, Math.min(main.h - 9, Math.max(9, this.y(main, this.bars[last].close))), this.price(this.bars[last].close), this.lastColor());

    // 십자선
    let hover = last;
    const own = this.ownMouse();
    const ghost = own ? null : this.ghost;
    if (own || (ghost && last - ghost.back >= 0)) {
      hover = own ? this.barAt(own.x) : last - ghost!.back;
      const hx = Math.round(x(hover)) + 0.5;
      // 가로선: 다른 차트에서 온 십자선은 같은 가격(보조 창이면 같은 값) 자리에
      const at = own ? this.valueAt(own.y) : null;
      const p = own ? at?.p : this.panes.find((q) => q.key === ghost!.key);
      const v = own ? at?.v : ghost!.v;
      const hy = own ? own.y : p ? this.y(p, v!) : 0;
      const inside = !!p && hy >= p.top && hy <= p.top + p.h;
      ctx.strokeStyle = C.muted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      const seen = hx >= 0 && hx <= right; // 따로 움직일 때는 그 날짜가 화면 밖일 수 있음
      if (seen) {
        ctx.moveTo(hx, 0);
        ctx.lineTo(hx, H - TIME_H);
      }
      if (inside) {
        ctx.moveTo(0, Math.round(hy) + 0.5);
        ctx.lineTo(right, Math.round(hy) + 0.5);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (p && inside) this.tag(right, hy, this.fmt(p.key, v!), C.tag);
      else if (p) this.tag(right, hy < p.top ? p.top + 9 : p.top + p.h - 9, `${hy < p.top ? '▲' : '▼'} ${this.fmt(p.key, v!)}`, C.muted); // 이 차트의 가격 범위 밖이면 가장자리에 방향만
      if (own && this.onView && this.sent !== (at ? at.v : null)) this.emit(); // 확대하거나 시세가 움직여 가격 축이 바뀐 경우
      if (seen) {
        const label = this.dateOf(this.bars[hover].time);
        const w = ctx.measureText(label).width + 14;
        const lx = Math.max(w / 2, Math.min(right - w / 2, hx)); // 양 끝에서도 글자가 잘리지 않게
        ctx.fillStyle = C.tag;
        ctx.fillRect(lx - w / 2, H - TIME_H, w, TIME_H);
        ctx.fillStyle = C.tagText;
        ctx.textAlign = 'center';
        ctx.fillText(label, lx, H - TIME_H / 2);
      }
    }
    this.drawLegends(c, lines, hover);
    if (own) this.drawFillNote(own, right);
  }

  // 내 체결. 봉과 겹쳐도 보이게 바탕색 테두리를 두름
  private drawFills(p: Pane, x: X, from: number, to: number) {
    const { ctx } = this;
    this.fillHits = [];
    const line = this.type === 'line';
    for (const f of this.fills) {
      const i = this.idxAt(f.time);
      if (i < from || i > to) continue;
      const buy = f.side === 'buy';
      const b = this.bars[i];
      const cx = x(i);
      const tip = buy ? Math.min(p.top + p.h - 14, this.y(p, line ? b.close : b.low) + 5) : Math.max(p.top + 14, this.y(p, line ? b.close : b.high) - 5);
      const end = tip + (buy ? 9 : -9);
      ctx.beginPath();
      ctx.moveTo(cx, tip);
      ctx.lineTo(cx + 6, end);
      ctx.lineTo(cx - 6, end);
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = C.bg;
      ctx.stroke();
      ctx.fillStyle = buy ? C.up : C.down;
      ctx.fill();
      ctx.lineWidth = 1;
      this.fillHits.push({ x: cx, y: (tip + end) / 2, text: f.text });
    }
  }
  private fillAt(x: number, y: number) {
    return this.fillHits.find((h) => Math.abs(h.x - x) <= 9 && Math.abs(h.y - y) <= 9);
  }
  private drawFillNote(m: { x: number; y: number }, right: number) {
    const h = this.fillAt(m.x, m.y);
    if (!h) return;
    const { ctx } = this;
    ctx.font = `600 ${FONT}`;
    const w = ctx.measureText(h.text).width + 18;
    const left = Math.max(4, Math.min(right - w - 4, h.x - w / 2));
    const top = h.y > 60 ? h.y - 38 : h.y + 14;
    ctx.fillStyle = C.tag;
    ctx.beginPath();
    ctx.roundRect(left, top, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = C.tagText;
    ctx.textAlign = 'left';
    ctx.fillText(h.text, left + 9, top + 12.5);
    ctx.font = FONT;
  }

  // 고른 구간이 화면에서 차지하는 자리
  private rangeAt(x: X, right: number) {
    if (!this.range) return null;
    const a = this.idxAt(this.range.from);
    const b = this.idxAt(this.range.to);
    const x1 = Math.max(0, x(a) - this.spacing / 2);
    const x2 = Math.min(right, x(b) + this.spacing / 2);
    return x2 > x1 ? { x1, x2 } : null;
  }

  // 파라볼릭 SAR처럼 점으로 찍는 지표. 종가 위면 하락색, 아래면 상승색
  private dots(p: Pane, l: Line, x: X, from: number, to: number, close: number[]) {
    const { ctx } = this;
    for (let i = from; i <= to; i++) {
      const v = l.data[i];
      if (v == null) continue;
      ctx.fillStyle = v > close[i] ? C.down : C.up;
      ctx.beginPath();
      ctx.arc(x(i), this.y(p, v), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 등락률 이름표 줄을 그릴 만큼 높은지
  private hasRow(h: number) {
    return h >= LABEL_ROOM && this.markers.some((m) => m.label);
  }

  private legendW = [0, 0]; // 왼쪽 위 글자 두 줄의 오른쪽 끝. 가로선 글자가 그 위에 겹치지 않게

  private drawLevels(p: Pane, x: X, right: number) {
    const { ctx } = this;
    const row = this.hasRow(p.h) ? p.top + LABEL_Y : -99;
    const put: [number, number, number][] = []; // 이미 적은 글자의 왼쪽, 오른쪽, 높이
    const covered = (tx: number, ty: number, w: number) =>
      Math.abs(ty - row) < 17 ||
      (ty < p.top + 23 ? tx < this.legendW[0] + 6 : ty < p.top + 48 && tx < this.legendW[1] + 6) ||
      put.some(([a, b, y]) => Math.abs(y - ty) < 15 && tx < b + 6 && tx + w > a - 6);
    for (const l of this.levels) {
      const at = this.y(p, l.price);
      const out = at < p.top + 10 ? '▲ ' : at > p.top + p.h - 10 ? '▼ ' : '';
      if (out && !l.edge) continue;
      const ly = out === '▲ ' ? p.top + 52 : out ? p.top + p.h - 12 : at; // 위쪽 가장자리는 범례 아래에
      ctx.save();
      ctx.globalAlpha = l.faint ? 0.55 : 1;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.faint ? 1.2 : 1.6;
      if (!out) {
        ctx.setLineDash(l.dash ?? []);
        ctx.beginPath();
        ctx.moveTo(l.from == null ? 0 : Math.max(0, x(this.idxAt(l.from))), ly);
        ctx.lineTo(right, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const t of l.touches ?? []) {
          ctx.beginPath();
          ctx.arc(x(this.idxAt(t.t)), this.y(p, t.p), 3, 0, Math.PI * 2);
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.font = `600 ${FONT}`;
      const text = out + l.label;
      const start = 8 + (l.from == null || out ? 0 : Math.max(0, x(this.idxAt(l.from))));
      // 선 위에 적고, 다른 글자와 겹치면 선 아래에, 그래도 겹치면 적지 않음
      const w = ctx.measureText(text).width;
      const tx = start + (l.at ?? 0) * Math.max(0, right - w - 8 - start);
      const ty = (out ? [ly] : [ly - 10, ly + 11]).find((v) => !covered(tx, v, w) && v < p.top + p.h - 6);
      if (ty != null) {
        this.note(text, tx, ty, l.color);
        put.push([tx, tx + w, ty]);
      }
      ctx.restore();
    }
  }

  // 사건 표시: 그날 고가 위에 동그라미. 먼저 찍은 것과 겹치면 위로 쌓고, 자리가 없으면 저가 아래로 (주·월·년봉).
  // 선택된 것은 세로 띠와 굵은 테두리
  private drawMarkers(p: Pane, x: X, from: number, to: number, sel: { x1: number; x2: number } | null) {
    const { ctx } = this;
    if (this.markers.some((m) => m.label)) {
      this.drawLabels(p, x, from, to, sel);
      return;
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 10px system-ui, "Malgun Gothic", sans-serif';
    for (const m of this.markers) {
      const i = this.idxAt(m.time);
      if (i < from || i > to) continue;
      const px = x(i);
      const taken = (y: number) => this.hits.some((h) => Math.hypot(h.x - px, h.y - y) < 17);
      let py = Math.max(p.top + 12, this.y(p, this.bars[i].high) - 14);
      while (taken(py)) py -= 6;
      if (py < p.top + 12) {
        py = this.y(p, this.bars[i].low) + 14;
        while (taken(py)) py += 6;
      }
      const sel = m.id === this.selected;
      if (sel) {
        ctx.fillStyle = 'rgba(28,126,214,0.10)';
        ctx.fillRect(px - this.spacing / 2 - 2, p.top, this.spacing + 4, p.h);
      }
      ctx.fillStyle = KIND_COLOR[m.kind];
      ctx.beginPath();
      ctx.arc(px, py, sel ? 10 : 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.strokeStyle = sel ? '#1c7ed6' : '#fff';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(m.kind[0], px, py + 0.5);
      this.hits.push({ id: m.id, x: px, y: py });
    }
    ctx.restore();
    ctx.lineWidth = 1;
  }

  // 등락률 이름표: 맨 윗줄에 나란히. 겹치면 최근 것만 글자로 쓰고 나머지는 봉 위에 점으로.
  // 고른 구간의 이름표가 먼저 자리를 차지함
  private drawLabels(p: Pane, x: X, from: number, to: number, sel: { x1: number; x2: number } | null) {
    const { ctx } = this;
    const right = this.W - AXIS_W;
    const y = p.top + LABEL_Y;
    const used: [number, number][] = [];
    ctx.save();
    ctx.textBaseline = 'middle';
    const row = this.hasRow(p.h);
    const r = this.range;
    if (row && sel && r?.label) {
      ctx.font = `600 ${FONT}`;
      const a = ctx.measureText(r.label).width;
      const b = r.pct ? ctx.measureText(r.pct).width + 14 : 0;
      const w = a + b + 22;
      const left = Math.max(4, Math.min(right - w - 4, (sel.x1 + sel.x2) / 2 - w / 2));
      ctx.fillStyle = C.tag;
      ctx.beginPath();
      ctx.roundRect(left, y - 12, w, 24, 6);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = C.tagText;
      ctx.fillText(r.label, left + 10, y + 0.5);
      if (r.pct) {
        ctx.fillStyle = r.up ? C.up : C.down;
        ctx.beginPath();
        ctx.roundRect(left + a + 17, y - 9, b, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(r.pct, left + a + 24, y + 0.5);
      }
      used.push([left - 6, left + w + 6]);
    }
    ctx.font = `600 ${FONT}`;
    ctx.textAlign = 'center';
    for (const m of [...this.markers].sort((a, b) => b.time - a.time)) {
      const i0 = this.idxAt(m.time);
      const i1 = m.to == null ? i0 : this.idxAt(m.to);
      if (i1 < from || i0 > to) continue;
      const cx = (x(i0) + x(i1)) / 2;
      const w = ctx.measureText(m.label!).width + 8;
      const px = Math.max(w / 2 + 2, Math.min(right - w / 2 - 2, cx));
      let high = -Infinity;
      for (let i = Math.max(0, i0); i <= Math.min(i1, this.bars.length - 1); i++) high = Math.max(high, this.bars[i].high);
      const top = this.y(p, high) - 6;
      const color = m.up ? C.up : C.down;
      if (row && m.id === this.selected) continue; // 고른 것은 이름표로 이미 보임
      if (!row || used.some(([a, b]) => px + w / 2 > a && px - w / 2 < b)) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx, Math.max(p.top + 6, top - 3), 3.5, 0, Math.PI * 2);
        ctx.fill();
        this.hits.push({ id: m.id, x: cx, y: Math.max(p.top + 6, top - 3) });
        continue;
      }
      if (top > y + 12) {
        ctx.strokeStyle = C.muted;
        ctx.globalAlpha = 0.5;
        ctx.setLineDash([1, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.round(cx) + 0.5, y + 10);
        ctx.lineTo(Math.round(cx) + 0.5, top);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = color;
      ctx.fillText(m.label!, px, y + 0.5);
      this.hits.push({ id: m.id, x: px, y, w });
      used.push([px - w / 2 - 6, px + w / 2 + 6]);
    }
    ctx.restore();
    ctx.lineWidth = 1;
  }

  private overlays(c: Calc): Line[] {
    const out: Line[] = [];
    if (this.on.has('ma')) this.mas.forEach((m, k) => out.push({ name: `MA${m.n}`, data: c.ma![k], color: m.color }));
    if (this.on.has('bb')) out.push(
      { name: 'BB상단', data: c.bb!.up, color: C.bb, dash: [4, 3] },
      { name: 'BB중심', data: c.bb!.mid, color: C.bb },
      { name: 'BB하단', data: c.bb!.dn, color: C.bb, dash: [4, 3] },
    );
    if (this.on.has('ichimoku')) out.push(
      { name: '전환선', data: c.ichi!.tenkan, color: C.tenkan },
      { name: '기준선', data: c.ichi!.kijun, color: C.kijun },
      { name: '선행1', data: c.ichi!.spanA, color: C.spanA },
      { name: '선행2', data: c.ichi!.spanB, color: C.spanB },
      { name: '후행', data: c.ichi!.chikou, color: C.chikou, dash: [2, 3] },
    );
    return [...out, ...this.extraLines];
  }

  private mainPane(c: Calc, lines: Line[], from: number, to: number, end: number, h: number): Pane {
    let min = Infinity;
    let max = -Infinity;
    for (let i = from; i <= to; i++) {
      min = Math.min(min, c.src[i].low);
      max = Math.max(max, c.src[i].high);
    }
    lines.forEach((l) => {
      for (let i = from; i <= Math.min(end, l.data.length - 1); i++) {
        const v = l.data[i];
        if (v != null) {
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      }
    });
    const pad = (max - min) * 0.06 || 1;
    // 비교용 작은 차트는 왼쪽 위 글자가 봉을 가리지 않게 그만큼 비워 둠
    const text = this.compact ? Math.min(0.4, (lines.length ? 36 : 18) / h) : this.hasRow(h) ? Math.min(0.35, (LABEL_Y + 14) / h) : 0; // 이름표 줄이 있으면 그만큼도
    return { key: 'main', top: 0, h, min: min - pad, max: max + pad + ((max - min) * text) / (1 - text) };
  }

  private extraOf(key: PKey) {
    return this.extraPanes.find((e) => `x:${e.id}` === key);
  }

  private subPane(key: PKey, c: Calc, from: number, to: number, top: number, h: number): Pane {
    const extra = this.extraOf(key);
    if (extra?.min != null && extra.max != null) return { key, top, h, min: extra.min, max: extra.max };
    if (key === 'rsi' || key === 'stoch') return { key, top, h, min: 0, max: 100 };
    let min = key === 'vol' ? 0 : Infinity;
    let max = -Infinity;
    const list: Series[] = extra ? extra.lines.map((l) => l.data) : key === 'vol' ? [c.vol] : key === 'macd' ? [c.macd!.line, c.macd!.signal, c.macd!.hist] : [c.obv!];
    list.forEach((s) => {
      for (let i = from; i <= to; i++) {
        const v = s[i];
        if (v != null) {
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      }
    });
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      min = 0;
      max = 1;
    }
    const pad = (max - min) * 0.08 || 1;
    return { key, top, h, min: key === 'vol' ? 0 : min - pad, max: max + pad };
  }

  private clip(p: Pane, right: number, fn: () => void) {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(0, p.top, right, p.h);
    this.ctx.clip();
    fn();
    this.ctx.restore();
  }

  private drawTime(x: X, from: number, to: number, right: number) {
    const { ctx, H } = this;
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => s * this.spacing >= 80) ?? 1000;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.muted;
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    for (let i = Math.ceil(from / step) * step; i <= to; i += step) {
      const tx = Math.round(x(i)) + 0.5;
      if (tx < 0 || tx > right) continue;
      ctx.moveTo(tx, 0);
      ctx.lineTo(tx, H - TIME_H);
      if (tx > 14) ctx.fillText(fmtTick(this.frame, this.bars[i].time, this.bars[i - step]?.time ?? null), tx, H - TIME_H / 2);
    }
    ctx.stroke();
  }

  // 축에 꼬리표가 붙는 자리. 그 밑에 깔릴 숫자는 쓰지 않음
  private tagged(p: Pane): number[] {
    if (p.key !== 'main') return [];
    const own = this.hidden || !this.drawings.length ? [] : this.drawings.filter((v) => v.id === this.picked || v.tool === 'hline' || v.tool === 'cross' || v.tool === 'avwap').flatMap((v) => axisOf(this.surface(), v).prices);
    const at = [...this.levels.filter((l) => l.tag).map((l) => l.price), ...own].map((v) => this.y(p, v));
    return [...at, Math.min(p.h - 9, Math.max(9, this.y(p, this.bars[this.bars.length - 1].close)))];
  }

  private drawAxis(p: Pane, right: number) {
    const { ctx } = this;
    const busy = this.tagged(p);
    const ticks = p.key === 'rsi' ? [30, 50, 70] : p.key === 'stoch' ? [20, 50, 80] : this.extraOf(p.key)?.levels ?? (p.key === 'main' ? niceTicks(p.min * this.axisScale, p.max * this.axisScale, Math.max(2, Math.floor(p.h / 45))).map((v) => v / this.axisScale) : niceTicks(p.min, p.max, Math.max(2, Math.floor(p.h / 45))));
    ctx.textAlign = 'left';
    ctx.fillStyle = C.muted;
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    ticks.forEach((v) => {
      const ty = Math.round(this.y(p, v)) + 0.5;
      if (ty < p.top + 4 || ty > p.top + p.h - 4) return;
      ctx.moveTo(0, ty);
      ctx.lineTo(right, ty);
      if (busy.some((y) => Math.abs(y - ty) < 15) || ty < p.top + 7 || ty > p.top + p.h - 7) return;
      busy.push(ty);
      ctx.fillText(this.fmt(p.key, v), right + 6, ty);
    });
    ctx.stroke();
  }

  private drawPrice(p: Pane, b: Bar[], x: X, from: number, to: number) {
    const { ctx } = this;
    if (this.type === 'line') {
      this.line(p, b.map((v) => v.close), x, from - 1, to + 1, C.line, 2);
      return;
    }
    const w = Math.max(1, this.spacing * 0.7);
    for (let i = from; i <= to; i++) {
      const d = b[i];
      const cx = Math.round(x(i)) + 0.5;
      // 할로우: 색은 전일 종가 대비, 채움은 당일 시가 대비
      const color = (this.type === 'hollow' ? i === 0 || d.close >= b[i - 1].close : d.close >= d.open) ? C.up : C.down;
      const yo = this.y(p, d.open);
      const yc = this.y(p, d.close);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      if (this.type === 'bar') {
        ctx.moveTo(cx, this.y(p, d.high));
        ctx.lineTo(cx, this.y(p, d.low));
        ctx.moveTo(cx - w / 2, yo);
        ctx.lineTo(cx, yo);
        ctx.moveTo(cx, yc);
        ctx.lineTo(cx + w / 2, yc);
        ctx.stroke();
        continue;
      }
      const top = Math.min(yo, yc);
      const h = Math.max(1, Math.abs(yc - yo));
      ctx.moveTo(cx, this.y(p, d.high));
      ctx.lineTo(cx, top);
      ctx.moveTo(cx, top + h);
      ctx.lineTo(cx, this.y(p, d.low));
      ctx.stroke();
      if (this.type === 'hollow' && d.close > d.open && w > 2) ctx.strokeRect(cx - w / 2, top, w, h);
      else ctx.fillRect(cx - w / 2, top, w, h);
    }
  }

  private drawProfile(p: Pane, from: number, to: number, right: number) {
    const bins = 24;
    const prof = I.volumeProfile(this.bars, from, to, p.min, p.max, bins);
    const peak = Math.max(...prof);
    if (!peak) return;
    prof.forEach((v, k) => {
      const w = (v / peak) * right * 0.28;
      this.ctx.fillStyle = v === peak ? 'rgba(240,140,0,0.32)' : 'rgba(134,142,150,0.2)'; // 최다 거래 가격대(POC) 강조
      this.ctx.fillRect(right - w, this.y(p, p.min + ((k + 1) * (p.max - p.min)) / bins) + 1, w, (p.h - PAD * 2) / bins - 2);
    });
  }

  private drawSub(p: Pane, c: Calc, x: X, from: number, to: number) {
    const { ctx } = this;
    const w = Math.max(1, this.spacing * 0.7);
    const bars0 = (data: Series, color: (v: number, i: number) => string) => {
      const y0 = this.y(p, 0);
      for (let i = from; i <= to; i++) {
        const v = data[i];
        if (v == null) continue;
        const y1 = this.y(p, v);
        ctx.fillStyle = color(v, i);
        ctx.fillRect(x(i) - w / 2, Math.min(y0, y1), w, Math.max(1, Math.abs(y1 - y0)));
      }
    };
    const extra = this.extraOf(p.key);
    if (extra) {
      extra.levels?.forEach((v) => this.hline(p, v, C.muted, [6, 4]));
      extra.lines.forEach((l) => (l.hist ? bars0(l.data, (v) => (v >= 0 ? C.upA : C.downA)) : this.line(p, l.data, x, from - 1, to + 1, l.color, 1.4, l.dash)));
    } else if (p.key === 'vol') {
      bars0(c.vol, (_, i) => (this.bars[i].close >= this.bars[i].open ? C.upA : C.downA));
      this.line(p, c.volMa!, x, from - 1, to + 1, C.fast, 1.2);
    } else if (p.key === 'macd') {
      this.hline(p, 0, C.axis);
      bars0(c.macd!.hist, (v) => (v >= 0 ? C.upA : C.downA));
      this.line(p, c.macd!.line, x, from - 1, to + 1, C.fast, 1.4);
      this.line(p, c.macd!.signal, x, from - 1, to + 1, C.slow, 1.4);
    } else if (p.key === 'rsi') {
      this.hline(p, 70, C.muted, [6, 4]);
      this.hline(p, 30, C.muted, [6, 4]);
      this.line(p, c.rsi!.value, x, from - 1, to + 1, C.slow, 1.5);
    } else if (p.key === 'stoch') {
      this.hline(p, 80, C.muted, [6, 4]);
      this.hline(p, 20, C.muted, [6, 4]);
      this.line(p, c.stoch!.k, x, from - 1, to + 1, C.fast, 1.4);
      this.line(p, c.stoch!.d, x, from - 1, to + 1, C.slow, 1.4, [3, 2]);
    } else {
      this.line(p, c.obv!, x, from - 1, to + 1, C.obv, 1.5);
    }
  }

  private line(p: Pane, data: Series, x: X, from: number, to: number, color: string, width: number, dash: number[] = []) {
    const { ctx } = this;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.beginPath();
    let pen = false;
    for (let i = Math.max(0, from); i <= Math.min(to, data.length - 1); i++) {
      const v = data[i];
      if (v == null) {
        pen = false;
        continue;
      }
      if (pen) ctx.lineTo(x(i), this.y(p, v));
      else ctx.moveTo(x(i), this.y(p, v));
      pen = true;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }

  private fillBetween(p: Pane, a: Series, b: Series, x: X, from: number, to: number, color: (i: number) => string) {
    const { ctx } = this;
    for (let i = Math.max(0, from); i < Math.min(to, a.length - 1); i++) {
      const [a0, a1, b0, b1] = [a[i], a[i + 1], b[i], b[i + 1]];
      if (a0 == null || a1 == null || b0 == null || b1 == null) continue;
      ctx.fillStyle = color(i);
      ctx.beginPath();
      ctx.moveTo(x(i), this.y(p, a0));
      ctx.lineTo(x(i + 1), this.y(p, a1));
      ctx.lineTo(x(i + 1), this.y(p, b1));
      ctx.lineTo(x(i), this.y(p, b0));
      ctx.closePath();
      ctx.fill();
    }
  }

  private hline(p: Pane, v: number, color: string, dash: number[] = []) {
    const { ctx } = this;
    const hy = Math.round(this.y(p, v)) + 0.5;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(0, hy);
    ctx.lineTo(this.W - AXIS_W, hy);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private tag(left: number, y: number, text: string, bg: string) {
    const { ctx } = this;
    ctx.fillStyle = bg;
    ctx.fillRect(left, y - 9, AXIS_W, 18);
    ctx.fillStyle = onColor(bg);
    ctx.textAlign = 'left';
    ctx.fillText(text, left + 6, y);
  }

  private lastColor() {
    const n = this.bars.length;
    const d = this.bars[n - 1].close - (this.bars[n - 2]?.close ?? this.base ?? this.bars[n - 1].open);
    return d > 0 ? C.up : d < 0 ? C.down : C.tag; // 어제와 같으면 색 없이
  }

  private drawLegends(c: Calc, lines: Line[], i: number) {
    const d = this.bars[i];
    const prev = this.bars[i - 1]?.close ?? this.base;
    const chg = prev ? ((d.close - prev) / prev) * 100 : 0;
    const col = chg > 0 ? C.up : chg < 0 ? C.down : C.text;
    const val = (s: Series, f: (n: number) => string) => (s[i] == null ? '-' : f(s[i]!));
    this.legendW[0] = this.legend(8, 14, [
      [this.dateOf(d.time), C.text],
      ...(this.W < 460 ? [] : [[`시 ${this.price(d.open)}`, C.text], [`고 ${this.price(d.high)}`, C.text], [`저 ${this.price(d.low)}`, C.text]] as [string, string][]), // 좁으면 종가만
      [`종 ${this.price(d.close)}`, col],
      ...(prev ? [[`${chg > 0 ? '+' : chg < 0 ? '−' : ''}${Math.abs(chg).toFixed(2)}%`, col]] as [string, string][] : []), // 견줄 앞 봉이 없으면 적지 않음
      ...(d.pending ? [['진행 중', C.muted]] as [string, string][] : []),
    ]);
    this.legendW[1] = 0;
    if (lines.length) this.legendW[1] = this.legend(8, 32, lines.map((l): [string, string] => [`${l.name} ${val(l.data, this.price)}`, l.color]));
    this.panes.slice(1).forEach((p) => {
      const n = (s: Series) => val(s, (v) => this.fmt(p.key, v));
      const extra = this.extraOf(p.key);
      const items: [string, string][] =
        extra ? [[extra.title, C.muted], ...extra.lines.map((l): [string, string] => [`${l.name} ${n(l.data)}`, l.color])]
        : p.key === 'vol' ? [[`거래량 ${n(c.vol)}`, C.text], [`MA20 ${n(c.volMa!)}`, C.fast]]
        : p.key === 'macd' ? [['MACD(12,26,9)', C.muted], [`MACD ${n(c.macd!.line)}`, C.fast], [`시그널 ${n(c.macd!.signal)}`, C.slow], [`히스토 ${n(c.macd!.hist)}`, C.text]]
        : p.key === 'rsi' ? [[`RSI(14) ${n(c.rsi!.value)}`, C.slow]]
        : p.key === 'stoch' ? [['스토캐스틱(14,3,3)', C.muted], [`%K ${n(c.stoch!.k)}`, C.fast], [`%D ${n(c.stoch!.d)}`, C.slow]]
        : [[`OBV ${n(c.obv!)}`, C.obv]];
      this.legend(8, p.top + 12, items);
    });
  }

  private legend(left: number, y: number, items: [string, string][]): number {
    const { ctx } = this;
    ctx.textAlign = 'left';
    const widths = items.map(([t]) => ctx.measureText(t).width);
    ctx.fillStyle = C.plate;
    ctx.fillRect(left - 4, y - 8, widths.reduce((a, b) => a + b + 10, 0) + 4, 16);
    let lx = left;
    items.forEach(([t, color], k) => {
      ctx.fillStyle = color;
      ctx.fillText(t, lx, y);
      lx += widths[k] + 10;
    });
    return lx;
  }
}
