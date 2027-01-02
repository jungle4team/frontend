// UI Agent는 배치 명령만 받는다. DOM, 주문서, 계좌 원본을 반환하지 않는다.
import { S, go, NAME } from './core.js';
import { BUSY, confirming, writingOrder } from './order.js';
import { myTabs, tabLayouts, myAdd, myOpen, PRESETS, MYMAX, record, stepHistory, stack, lay } from './layout.js';
import { GX, GY, MAX_ROWS, MIN, MULTI, rowsFor, validateCommand, changeBlocks } from './workspace-actions.js';

function inspect() {
  return {
    screen: S.tab, grid: { columns: GX, rows: S.linked ? rowsFor(S.my) : GY, maxRows: MAX_ROWS, stacked: stack() },
    presets: Object.keys(PRESETS), maxTabs: MYMAX,
    catalog: Object.entries(MIN).map(([type, [w, h]]) => ({ type, label: NAME[type], min: { w, h }, multiple: MULTI.includes(type) })),
    tabs: S.linked ? tabLayouts() : [],
  };
}

function execute(command) {
  const fail = message => ({ ok: false, message });
  try { validateCommand(command) } catch (error) { return fail(error.message) }
  if (!S.linked) return fail('계좌를 연결한 뒤 내 탭을 사용할 수 있어요.');
  if (confirming()) return fail(BUSY);
  if (S.edit || document.querySelector('dialog[open]')) return fail('열린 창이나 배치 편집을 마친 뒤 다시 말씀해 주세요.');
  const { op } = command;
  const tabs = myTabs(), current = tabs.find(tab => tab.on);
  if (writingOrder() && (['create', 'switch', 'undo', 'redo'].includes(op) || op === 'close' && command.id.split('~')[0] === 'order'))
    return fail('작성 중인 주문서를 먼저 확인해 주세요.');
  if (op === 'create') {
    if (!command.blocks && !Object.hasOwn(PRESETS, command.preset)) return fail('등록되지 않은 탭 구성이에요.');
    const preset = command.blocks ? null : PRESETS[command.preset];
    const blocks = preset ? preset.my(false) : lay(command.blocks);
    if (!preset && blocks.length !== command.blocks.length) return fail('모든 블록을 넣을 공간이 부족해요. 블록 수를 줄여 주세요.');
    if (myAdd(command.name?.trim() || preset?.name || '새 탭', blocks) == null) return fail(`내 탭은 ${MYMAX}개까지 만들 수 있어요.`);
  } else if (op === 'switch') {
    if (!tabs.some(t => t.id === command.tab)) return fail('그 탭을 찾지 못했어요.');
    myOpen(command.tab);
  } else {
    if (!current) return fail('먼저 내 탭을 만들어 주세요.');
    if (S.tab !== 'my' && current.start && current.start !== S.sym) return fail('사용할 내 탭을 먼저 열고 종목을 확인해 주세요.');
    if (op === 'undo' || op === 'redo') {
      if (!stepHistory(op === 'redo')) return fail('더 바꿀 배치가 없어요.');
    } else {
      const before = S.my;
      try { S.my = changeBlocks(before, command, S.sym) } catch (error) { return fail(error.message) }
      record(before);
    }
  }
  if (S.tab === 'my') go.apply();
  else go.tab('my');
  return { ok: true, current: myTabs().find(t => t.on)?.id };
}

export const uiAgent = Object.freeze({ inspect, execute });
