// 내 탭의 격자만 다룬다. 주문 입력값이나 주문 요청은 받지 않는다.
export const GX = 48, GY = 24, MAX_ROWS = 999;
export const rowsFor = items => Math.max(GY, ...items.filter(i => !i[5]?.p).map(i => i[2] + i[4]));
export const MIN = { chart: [14, 9], why: [7, 4], flow: [7, 5], info: [7, 5], cmp: [6, 4], book: [6, 7], trades: [5, 4], watch: [6, 5], order: [7, 12], acct: [8, 1],
  acSum: [14, 4], acHold: [14, 6], acOrd: [12, 7], txt: [3, 1], line: [1, 1], tabs: [12, 5] };
export const SIZE = { chart: [24, 14], acct: [48, 1], watch: [10, 12], book: [11, 11], why: [12, 8], flow: [11, 12], info: [14, 11], cmp: [12, 9], trades: [9, 9], order: [12, 16], acSum: [24, 4], acHold: [24, 11], acOrd: [24, 10], txt: [16, 2], line: [24, 1], tabs: [24, 14] };
export const FIRST = { txt: () => ({ z: 18 }), line: () => ({ d: 'h' }), tabs: () => ({ n: ['탭 1', '탭 2'] }) };
export const STOCKED = ['chart', 'book', 'trades', 'why', 'flow', 'info', 'cmp'];
export const DECO = ['txt', 'line', 'tabs'];
export const MULTI = [...STOCKED, ...DECO];

// 독립 차트를 써서 다른 탭에서 보던 봉 주기와 그리기를 유지한다.
export const shortLayout = () => [
  ['watch', 0, 0, 9, 24], ['chart~2', 9, 0, 19, 16, { tf: '1m' }],
  ['trades', 9, 16, 19, 8], ['book', 28, 0, 10, 24], ['order', 38, 0, 10, 24],
];
export const crashLayout = () => [
  ['watch', 0, 0, 9, 24], ['chart', 9, 0, 26, 16], ['info', 9, 16, 26, 8],
  ['why', 35, 0, 13, 10], ['flow', 35, 10, 13, 14],
];

const names = [
  ['order', /매도매수|매수매도|(?:매도|매수)블[록럭]|주문(?:서|창|패널|블[록럭])/],
  ['book', /호가/], ['chart', /차트|분봉/], ['watch', /관심종목/], ['trades', /체결(?:창|블[록럭])/],
  ['info', /종목정보|정보블[록럭]/], ['flow', /수급|투자자블[록럭]/], ['why', /이유블[록럭]|크게움직인날/],
  ['cmp', /업종(?:과)?비교/], ['acHold', /보유종목/], ['acSum', /계좌요약|자산요약/],
  ['acOrd', /오늘주문|주문내역/], ['acct', /계좌줄|계좌블[록럭]/],
  ['txt', /글상자|글블[록럭]|메모블[록럭]/], ['line', /구분선/], ['tabs', /탭나누기/],
];
const type = item => item[0].split('~')[0];
const number = { 첫: 1, 두: 2, 세: 3, 네: 4 };
export function workspaceCommand(text) {
  const s = text.replace(/[\s.,!?·/、]/g, '');
  const short = /단타|단기매매|스캘핑/.test(s) && /탭/.test(s) && /만들|만드|구성해|꾸며|짜줘|추가/.test(s);
  const position = /왼쪽|오른쪽|옆|나란히/.exec(s);
  const style = /내(?:주식|매매|투자)(?:스타일|성향)/.test(s) && !/탭/.test(s);
  const explicit = /블[록럭]|주문창|주문서|호가창|구분선|탭나누기/.test(s);
  if (/(?:매수|매도|주문|취소)(?:하기)?(?:버튼|단추).*(?:눌|누르|클릭|실행)/.test(s))
    return { op: 'skip', reason: '주문 버튼은 직접 눌러 주세요.' };
  if (!short && !position && !style && !explicit) return null;
  const found = names.flatMap(([kind, pattern]) => {
    const index = s.search(pattern);
    if (index < 0) return [];
    const ordinal = /(첫|두|세|네|[1-9]\d*)(?:번|번째)$/.exec(s.slice(0, index))?.[1];
    return [{ kind, index, id: ordinal ? kind + '~' + (number[ordinal] ?? ordinal) : kind }];
  }).sort((a, b) => a.index - b.index);
  const single = explicit && found.length === 1 && !position && !/탭.*(?:생성|만들|만드|구성)/.test(s);
  if (!short && !style && !single && (!position || found.length < 2 || !/놓|놔|맞춰|배치|옮|붙|두고|넣|나란히|띄워|둬/.test(s))) return null;
  if (/지마|말아|말고|않아|취소|사줘|사주세요|팔아|주문(?:넣|해|걸)|(?:매수|매도)(?:해|하자|해줘)|전량|(?:\d+|한|두|세)주(?:를|만)?(?:사|팔|매)/.test(s))
    return { op: 'skip', reason: '화면을 그대로 뒀어요. 원하는 배치만 따로 말씀해 주세요.' };
  if (short) return { op: 'short' };
  if (style) return { op: 'activity' };
  if (single) {
    const { id, kind } = found[0];
    if (/닫|감춰|숨겨|빼줘|없애|꺼줘/.test(s)) return { op: 'close', id };
    if (/열어|띄워|보여|켜줘|추가|넣어/.test(s)) return { op: /하나더/.test(s) ? 'add' : 'open', type: kind };
    return null;
  }
  if (found.length !== 2) return { op: 'skip', reason: '나란히 놓을 블록 두 개를 말씀해 주세요.' };
  const [item, anchor] = position.index < found[1].index ? [found[1], found[0]] : found;
  return { op: 'beside', id: item.id, anchor: anchor.id, match: /같은|똑같|동일|크기.*맞|맞춰/.test(s),
    side: s.includes('왼쪽') ? 'left' : s.includes('오른쪽') ? 'right' : undefined };
}

const group = i => i[5]?.p ? i[5].p + ':' + (i[5].g ?? 0) : '';
const intersects = (a, b) => a[1] < b[1] + b[3] && a[1] + a[3] > b[1] && a[2] < b[2] + b[4] && a[2] + a[4] > b[2];
const space = () => Error('블록을 놓을 공간이 부족해요. 다른 블록을 줄이거나 빈 탭을 이용해 주세요.');

function find(items, id) {
  const matches = id.includes('~') ? items.filter(i => i[0] === id.replace(/~1$/, '')) : items.filter(i => type(i) === id);
  if (matches.length > 1) throw Error('같은 블록이 여러 개예요. 첫 번째, 두 번째처럼 번호를 지정해 주세요.');
  return matches[0];
}

// 두 블록이 차지할 직사각형을 비운다. 겹친 블록은 원래 자리에서 가장 넓게 남는 쪽을 사용한다.
function trim(item, pair) {
  if (!intersects(item, pair)) return;
  if (['tabs', 'order', 'acOrd', 'line'].includes(type(item))) throw space();
  const [, x, y, w, h] = item, [, px, py, pw, ph] = pair, [mw, mh] = MIN[type(item)];
  const choices = [[x, y, px - x, h], [px + pw, y, x + w - px - pw, h],
    [x, y, w, py - y], [x, py + ph, w, y + h - py - ph]];
  const best = choices.filter(r => r[2] >= mw && r[3] >= mh).sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
  if (!best) throw space();
  item.splice(1, 4, ...best);
}

export function beside(original, { id, anchor, side, match }, symbol) {
  const items = structuredClone(original);
  const base = find(items, anchor);
  if (!base) throw Error('기준 블록을 먼저 내 탭에 열어 주세요.');
  let item = find(items, id);
  if (!item && Object.hasOwn(MIN, id) && !group(base)) {
    item = createItem(id, id);
    item.splice(3, 2, ...MIN[id]);
    items.push(item);
  }
  if (!item || item === base || group(item) !== group(base)) throw Error('같은 영역에 있는 서로 다른 블록을 골라 주세요.');
  const parent = base[5]?.p && items.find(i => i[0] === base[5].p);
  if (group(base) && (!parent || (parent[5]?.cur ?? 0) !== (base[5].g ?? 0))) throw Error('블록이 있는 안쪽 탭을 먼저 열어 주세요.');
  if ([item, base].some(i => type(i) === 'order') && [item, base].some(i => i[5]?.s && i[5].s !== symbol))
    throw Error('주문과 다른 종목을 고정한 블록은 나란히 놓지 않아요.');
  const width = parent ? parent[3] : GX, height = parent ? parent[4] : rowsFor(items);
  const [w, h] = MIN[type(item)];
  if (match) {
    item[3] = base[3] = Math.max(w, base[3]);
    item[4] = base[4] = Math.max(h, base[4]);
  }
  const pw = item[3] + base[3], ph = Math.max(item[4], base[4]);
  if (pw > width || ph + (parent ? 1 : 0) > height) throw space();
  const left = side === 'left' || (!side && base[1] + pw > width && base[1] >= item[3]);
  // 이미 이웃인 두 블록의 좌우를 바꿀 때는 둘이 차지하던 자리를 보존한다.
  const adjacent = item[2] === base[2] && (item[1] + item[3] === base[1] || base[1] + base[3] === item[1]);
  const desired = adjacent ? Math.min(item[1], base[1]) : base[1] - (left ? item[3] : 0);
  const x = Math.min(width - pw, Math.max(0, desired));
  const y = Math.min(height - ph, base[2]);
  item[1] = left ? x : x + base[3];
  base[1] = left ? x + item[3] : x;
  item[2] = base[2] = y;
  for (const i of items) if (i !== base && i !== item && group(i) === group(base)) trim(i, ['', x, y, pw, ph]);
  return checked(items);
}

function checked(items) {
  for (const i of items) {
    const [, x, y, w, h, options] = i, kind = type(i);
    const [mw, mh] = MIN[kind];
    const parent = options?.p && items.find(a => a[0] === options.p && type(a) === 'tabs');
    if (![x, y, w, h].every(Number.isSafeInteger) || x < 0 || y < (parent ? 1 : 0) || w < mw || h < mh
      || x + w > (parent ? parent[3] : GX) || y + h > (parent ? parent[4] : MAX_ROWS)
      || (options?.p && !parent) || (kind === 'line' && (options?.d === 'v' ? w : h) !== 1)) throw space();
    if (items.some(j => i !== j && group(i) === group(j) && intersects(i, j))) throw space();
  }
  return items;
}

function createItem(id, kind) {
  const item = [id, 0, 0, ...SIZE[kind]];
  if (FIRST[kind]) item.push(FIRST[kind]());
  return item;
}
const fields = {
  create: ['preset', 'name', 'blocks'], switch: ['tab'], undo: [], redo: [],
  open: ['type'], add: ['type'], close: ['id'], place: ['id', 'rect'],
  beside: ['id', 'anchor', 'side', 'match'], pane: ['id', 'index'],
};
const object = v => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const validId = id => typeof id === 'string' && /^[a-zA-Z]+(?:~[1-9]\d*)?$/.test(id) && Object.hasOwn(MIN, id.split('~')[0]);
const keys = ['x', 'y', 'w', 'h'];
export function validateCommand(c) {
  const invalid = () => Error('지원하지 않는 블록 명령이나 값이에요.');
  if (!object(c) || typeof c.op !== 'string' || !Object.hasOwn(fields, c.op)) throw invalid();
  const allowed = fields[c.op];
  if (Object.keys(c).some(k => k !== 'op' && !allowed.includes(k))) throw invalid();
  if (allowed.includes('id') && !validId(c.id)) throw invalid();
  if (allowed.includes('type') && (typeof c.type !== 'string' || !Object.hasOwn(MIN, c.type))) throw invalid();
  if (c.op === 'place' && (!object(c.rect) || !Object.keys(c.rect).length ||
    Object.entries(c.rect).some(([k, v]) => !keys.includes(k) || !Number.isSafeInteger(v)))) throw invalid();
  if (c.op === 'beside' && (!validId(c.anchor) || ![undefined, 'left', 'right'].includes(c.side) ||
    (c.match !== undefined && typeof c.match !== 'boolean'))) throw invalid();
  if (c.op === 'pane' && (!Number.isSafeInteger(c.index) || c.index < 0)) throw invalid();
  if (c.op === 'switch' && !Number.isSafeInteger(c.tab)) throw invalid();
  if (c.op === 'create') {
    if (c.name !== undefined && (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 14)) throw invalid();
    if (c.blocks === undefined) {
      if (typeof c.preset !== 'string') throw invalid();
    } else if (c.preset !== undefined || !Array.isArray(c.blocks) || !c.blocks.length ||
        c.blocks.length > Object.keys(MIN).length || new Set(c.blocks).size !== c.blocks.length ||
        c.blocks.some(k => typeof k !== 'string' || !Object.hasOwn(MIN, k) || DECO.includes(k))) throw invalid();
  }
}

// 기본 크기로 놓을 빈칸부터 찾고, 없으면 가장 큰 일반 블록에서 최소 크기만큼 나눈다.
function insert(items, kind) {
  let id = kind;
  for (let n = 2; items.some(i => i[0] === id); n++) {
    if (!MULTI.includes(kind)) throw Error('이 블록은 탭마다 한 개만 놓을 수 있어요.');
    id = kind + '~' + n;
  }
  const item = createItem(id, kind), top = items.filter(i => !group(i));
  for (const [w, h] of [SIZE[kind], MIN[kind]]) {
    for (let y = 0; y <= GY - h; y++) for (let x = 0; x <= GX - w; x++) {
      item.splice(1, 4, x, y, w, h);
      if (!top.some(i => intersects(item, i))) return [...items, item];
    }
  }
  const [w, h] = MIN[kind];
  for (const i of top.sort((a, b) => b[3] * b[4] - a[3] * a[4])) {
    if (DECO.includes(type(i)) || ['order', 'acOrd'].includes(type(i))) continue;
    const [mw, mh] = MIN[type(i)];
    if (i[3] >= w + mw && i[4] >= h) item.splice(1, 4, i[1] + i[3] - w, i[2], w, h);
    else if (i[3] >= w && i[4] >= h + mh) item.splice(1, 4, i[1], i[2] + i[4] - h, w, h);
    else continue;
    trim(i, item);
    return [...items, item];
  }
  // 사용자 편집기처럼 기존 블록을 지우지 않고 아래로 스크롤할 수 있는 줄을 늘린다.
  item.splice(1, 4, 0, rowsFor(items), ...SIZE[kind]);
  return [...items, item];
}

// 검증이 끝난 사본만 호출자가 저장한다. 화면이나 주문서에는 접근하지 않는다.
export function changeBlocks(original, command, symbol) {
  validateCommand(command);
  const { op, id, type: kind, rect, index } = command;
  if (op === 'beside') return beside(original, command, symbol);
  const items = structuredClone(original);
  if (op === 'open' || op === 'add') {
    const existing = op === 'open' && find(items, kind);
    if (!existing) return checked(insert(items, kind));
    if (group(existing)) items.find(i => i[0] === existing[5].p)[5].cur = existing[5].g ?? 0;
    return checked(items);
  }
  if (!['place', 'close', 'pane'].includes(op)) throw Error('블록 편집 명령이 아니에요.');
  const item = find(items, id);
  if (!item) throw Error('내 탭에 그 블록이 없어요.');
  if (op === 'close') {
    if (items.some(i => i[5]?.p === item[0])) throw Error('영역 안의 블록을 먼저 밖으로 옮겨 주세요.');
    return items.filter(i => i !== item);
  }
  if (op === 'pane') {
    if (type(item) !== 'tabs' || !item[5]?.n?.[index]) throw Error('안쪽 탭을 찾지 못했어요.');
    item[5].cur = index;
  } else {
    for (const [k, v] of Object.entries(rect)) item[1 + keys.indexOf(k)] = v;
    for (const i of items) if (i !== item && group(i) === group(item)) trim(i, item);
  }
  return checked(items);
}

export function describeBlocks(items) {
  return items.map(i => {
    const [id, x, y, w, h, o] = i, kind = type(i);
    const parent = o?.p && items.find(a => a[0] === o.p);
    return { id: id === kind && items.some(j => j !== i && type(j) === kind) ? kind + '~1' : id,
      type: kind, x, y, w, h, visible: !o?.p || !!parent && (parent[5]?.cur ?? 0) === (o.g ?? 0),
      ...(parent && { parent: o.p, pane: o.g ?? 0 }),
      ...(kind === 'tabs' && { activePane: o?.cur ?? 0, paneCount: o?.n?.length ?? 0 }) };
  });
}
