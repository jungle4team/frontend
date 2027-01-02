// 내 탭에 놓는 내 계좌의 칸. 내용과 누르기는 내 계좌 화면의 것을 그대로 쓰고, 여기서는 블록으로 잇기만 함
import { S, go } from './core.js';
import { VIEW } from './blocks.js';
import { BLOCK } from './account.js';

Object.assign(VIEW, BLOCK);
export const GROUPS = [['내 계좌', Object.keys(BLOCK)]];
setInterval(() => { if (S.tab === 'my' && S.linked && !document.hidden && !S.edit) go.refresh(Object.keys(BLOCK)) }, 5000);
