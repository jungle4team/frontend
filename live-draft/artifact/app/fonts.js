// 글 블록의 글꼴. 처음 쓰거나 목록을 열 때 그 글꼴의 스타일만 불러옴 (글자 파일은 화면에 나오는 것만 받음)
const google = q => `https://fonts.googleapis.com/css2?family=${q}&display=swap`;
/* [값, 이름, 글꼴, 불러올 곳]. 값 ''는 화면의 기본 글꼴. 'serif'와 'mono'는 먼저 저장해 둔 글이 그대로 보이게 둔 이름 */
export const FONTS = [
  ['', '기본', ''],
  ['pretendard', '프리텐다드', 'Pretendard Variable', 'https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css'],
  ['noto', '본고딕', 'Noto Sans KR', google('Noto+Sans+KR:wght@500;800')],
  ['plex', 'IBM 플렉스', 'IBM Plex Sans KR', google('IBM+Plex+Sans+KR:wght@500;700')],
  ['nanum', '나눔고딕', 'Nanum Gothic', google('Nanum+Gothic:wght@400;800')],
  ['dodum', '고운돋움', 'Gowun Dodum', google('Gowun+Dodum')],
  ['jua', '주아', 'Jua', google('Jua')],
  ['dohyeon', '도현', 'Do Hyeon', google('Do+Hyeon')],
  ['blackhan', '검은고딕', 'Black Han Sans', google('Black+Han+Sans')],
  ['serif', '본명조', 'Noto Serif KR', google('Noto+Serif+KR:wght@500;800')],
  ['nmyeongjo', '나눔명조', 'Nanum Myeongjo', google('Nanum+Myeongjo:wght@400;800')],
  ['batang', '고운바탕', 'Gowun Batang', google('Gowun+Batang:wght@400;700')],
  ['hahmlet', '함렛', 'Hahmlet', google('Hahmlet:wght@500;800')],
  ['songmyung', '송명', 'Song Myung', google('Song+Myung')],
  ['gaegu', '개구', 'Gaegu', google('Gaegu:wght@400;700')],
  ['pen', '나눔손글씨 펜', 'Nanum Pen Script', google('Nanum+Pen+Script')],
  ['gamja', '감자꽃', 'Gamja Flower', google('Gamja+Flower')],
  ['mono', '고정폭', 'Nanum Gothic Coding', google('Nanum+Gothic+Coding:wght@400;700')],
];
const loaded = new Set();
export function loadFont(v) {
  const f = FONTS.find(x => x[0] === v); if (!f?.[3] || loaded.has(v)) return; loaded.add(v);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: f[3] }));
}
export const loadFonts = () => FONTS.forEach(f => loadFont(f[0]));
/* 글자를 꾸밀 때 쓰는 font-family. 기본 글꼴이면 빈 글 */
export const family = v => { const f = FONTS.find(x => x[0] === v); return f?.[2] ? `'${f[2]}','Malgun Gothic',sans-serif` : '' };
