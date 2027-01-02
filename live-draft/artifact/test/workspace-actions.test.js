import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN, SIZE, MULTI, GX, GY, shortLayout, crashLayout, changeBlocks, describeBlocks, validateCommand, workspaceCommand } from '../app/workspace-actions.js';
import { marketStamp } from '../app/market-stamp.js';

function check(items) {
  for (const a of items) {
    const [w, h] = MIN[a[0].split('~')[0]];
    assert.ok(a[1] >= 0 && a[2] >= 0 && a[3] >= w && a[4] >= h && a[1] + a[3] <= GX && a[2] + a[4] <= GY);
    for (const b of items) if (a !== b)
      assert.ok(a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1] || a[2] + a[4] <= b[2] || b[2] + b[4] <= a[2]);
  }
}
test('단타 요청은 별도 1분봉을 사용하고 급락 점검에는 종목 정보와 수급이 함께 보인다', () => {
  assert.equal(workspaceCommand('내가 원래 장타만 하는데 단타를 해보고 싶어. 단타하기 좋은 탭 구성 좀 하나 만들어 줄래?').op, 'short');
  assert.equal(workspaceCommand('내 주식 스타일이 어떤 것 같아?').op, 'activity');
  const short = shortLayout();
  check(short);
  check(crashLayout());
  assert.equal(short.find(i => i[0] === 'chart~2')[5].tf, '1m');
  assert.ok(['chart', 'info', 'flow', 'why', 'watch'].every(id => crashLayout().some(i => i[0] === id)));
});
test('가로 48칸, 세로 24칸 안에서 기본 배치의 호가와 주문서를 같은 크기로 맞춘다', () => {
  const before = [['chart', 10, 0, 26, 14], ['watch', 0, 0, 10, 12], ['flow', 0, 12, 10, 12], ['why', 36, 0, 12, 8], ['order', 36, 8, 12, 16], ['info', 10, 14, 14, 10], ['book', 24, 14, 12, 10]];
  const original = structuredClone(before);
  const c = workspaceCommand('매도,매수 블럭을 호가 창 옆에 놔주는데 호가창이랑 같은 크기로 배치해 줘.');
  const items = changeBlocks(before, c);
  check(items);
  assert.deepEqual(before, original);
  assert.deepEqual(items.find(i => i[0] === 'order').slice(1), [36, 12, 12, 12]);
  assert.deepEqual(items.find(i => i[0] === 'book').slice(1), [24, 12, 12, 12]);
  assert.deepEqual(changeBlocks(items, c), items);
  const reverse = changeBlocks(shortLayout(), workspaceCommand('호가창 왼쪽에 주문서를 같은 크기로 놓아줘'));
  assert.equal(reverse.find(i => i[0] === 'order')[1] + 10, reverse.find(i => i[0] === 'book')[1]);
  check(reverse);
});
for (const type of Object.keys(MIN)) test(type + ' 블록 열기, 조회, 위치·크기 변경, 닫기', () => {
  const items = changeBlocks([], { op: 'open', type });
  assert.deepEqual(items[0].slice(3, 5), SIZE[type]);
  const [w, h] = MIN[type];
  const rect = { x: 1, y: 2, w, h };
  const next = changeBlocks(items, { op: 'place', id: type, rect });
  assert.deepEqual(describeBlocks(next)[0], { id: type, type, ...rect, visible: true, ...(type === 'tabs' && { activePane: 0, paneCount: 2 }) });
  assert.deepEqual(changeBlocks(next, { op: 'close', id: type }), []);
  if (!MULTI.includes(type)) assert.throws(() => changeBlocks(items, { op: 'add', type }));
});
test('편집기에서 24줄 아래에 놓은 블록도 제어하며 가득 찬 탭은 아래로 늘린다', () => {
  const start = [['tabs', 0, 0, 48, 24]];
  const next = changeBlocks(start, { op: 'open', type: 'chart' });
  assert.equal(next[1][2], 24);
  const moved = changeBlocks(next, { op: 'place', id: 'chart', rect: { y: 26 } });
  assert.equal(moved[1][2], 26);
  assert.throws(() => changeBlocks(moved, { op: 'place', id: 'chart', rect: { y: 999 } }));
});
test('중복 블록은 번호로 지정하고 개인 정보는 제외한다', () => {
  const items = [['book', 0, 0, 9, 12], ['book~2', 9, 0, 9, 12, { s: 'private-symbol' }], ['txt', 0, 15, 19, 1, { text: 'private-note' }]];
  assert.throws(() => changeBlocks(items, { op: 'close', id: 'book' }));
  const blocks = describeBlocks(items);
  assert.equal(blocks[0].id, 'book~1');
  assert.ok(!JSON.stringify(blocks).includes('private'));
  assert.equal(changeBlocks(items, workspaceCommand('두 번째 호가창 닫아줘'))[0][0], 'book');
  assert.throws(() => changeBlocks(items, { op: 'beside', id: 'order', anchor: 'book~2' }, 'other'));
});
test('안쪽 탭 전환, 숨김 구분, 부모 영역 보호', () => {
  const items = [['tabs', 0, 0, 24, 13, { n: ['A', 'B'] }], ['book', 0, 1, 9, 12, { p: 'tabs', g: 1 }]];
  assert.equal(describeBlocks(items)[1].visible, false);
  const next = changeBlocks(items, { op: 'pane', id: 'tabs', index: 1 });
  assert.equal(describeBlocks(next)[1].visible, true);
  assert.throws(() => changeBlocks(next, { op: 'close', id: 'tabs' }));
  assert.throws(() => changeBlocks(next, { op: 'place', id: 'tabs', rect: { h: 9 } }));
});
test('잘못된 좌표, 버튼 조작, 주문 필드, 임의 명령은 원자적으로 거부한다', () => {
  const items = shortLayout();
  for (const command of [{ op: 'buy' }, { op: 'sell' }, { op: 'click', id: 'order' }, { op: 'submit' },
    { op: 'close', id: 'order', quantity: 1 }, { op: 'open', type: 'constructor' }, { op: 'open', type: '__proto__' },
    { op: 'place', id: 'order', rect: { price: 1 } }, { op: 'place', id: 'order', rect: { x: NaN } },
    { op: 'place', id: 'order', rect: { y: -1 } }, { op: 'place', id: 'order', rect: { w: 999 } },
    { op: 'place', id: 'book', rect: { x: 38 } }]) assert.throws(() => changeBlocks(items, command));
  assert.throws(() => validateCommand({ op: 'create', preset: 'short', button: 'sell' }));
  assert.deepEqual(items, shortLayout());
  for (const text of ['단타 탭 만들지 마', '주문 블럭을 호가창 옆에 놓고 전량 매도해', '호가창 닫지 말아 줘', '매도 버튼 눌러줘', '매수 버튼 클릭해줘'])
    assert.equal(workspaceCommand(text)?.op, 'skip');
  assert.equal(workspaceCommand('삼성 하나만 사줘'), null);
});
test('새 탭의 블록 목록은 등록한 종류만 허용하고 주문 트리거를 거절한다', () => {
  assert.doesNotThrow(() => validateCommand({ op: 'create', blocks: ['chart', 'book', 'order'] }));
  for (const blocks of [[], ['order', 'order'], ['buy'], ['sell'], ['acOrd', 'submit'], ['constructor']])
    assert.throws(() => validateCommand({ op: 'create', blocks }));
  assert.throws(() => validateCommand({ op: 'create', preset: 'short', blocks: ['order'] }));
});
test('시장 자료 기준일과 조회 시각은 한국 시간으로 구분하고 결측 시 기기 시간을 대입하지 않는다', () => {
  assert.equal(marketStamp({ venue: 'KRX', day: '2026-12-24', fetchedAt: '2026-12-24T16:02:00Z' }),
    '한국투자증권 · KRX · 2026.12.24 기준 · 2026.12.25 01:02:00 조회');
  assert.match(marketStamp({ venue: 'NXT', tick: '12:01:11' }), /NXT · 12:01:11 체결/);
  assert.match(marketStamp({}), /시각 미제공/);
});
