// 화면을 만들기 위한 예시 회사 자료다. 지어낸 숫자이고 실제 재무제표가 아니다. 백엔드에 재무 주소가 생기면 바꾼다.
// 금액은 억 원, 주식 수는 억 주, 배당수익률은 %. 두 값은 [지지난해, 지난해]

export type Company = {
  shares: number
  equity: number
  dividend: number
  sales: [number, number]
  op: [number, number]
  net: number
  dep: number
  cfo: number
  debt: number
}

export const COMPANIES: Record<string, Company> = {
  '005930': { shares: 59.7, equity: 5527921, dividend: 2, sales: [2626403, 3087343], op: [296287, 328837], net: 271626, dep: 348224, cfo: 601847, debt: -250740 }, // 삼성전자
  '000660': { shares: 7.28, equity: 748080, dividend: 0.6, sales: [565012, 679224], op: [244709, 196229], net: 160174, dep: 78009, cfo: 236786, debt: 43919 }, // SK하이닉스
  '373220': { shares: 2.34, equity: 340362, dividend: 0, sales: [233780, 265200], op: [6338, 9510], net: 7407, dep: 30920, cfo: 38512, debt: 59304 }, // LG에너지솔루션
  '035420': { shares: 1.58, equity: 433919, dividend: 0.5, sales: [110113, 104333], op: [18300, 13346], net: 9674, dep: 3737, cfo: 12889, debt: -32139 }, // NAVER
  '035720': { shares: 4.42, equity: 75532, dividend: 0.2, sales: [82452, 76581], op: [3849, 4554], net: 3334, dep: 3559, cfo: 7168, debt: 5316 }, // 카카오
  '033780': { shares: 1.1, equity: 184481, dividend: 4.6, sales: [51095, 61217], op: [9487, 14927], net: 11568, dep: 3853, cfo: 14940, debt: -17415 }, // KT&G
  '105560': { shares: 3.82, equity: 168615, dividend: 3.4, sales: [231257, 245499], op: [22542, 28233], net: 21670, dep: 9782, cfo: 30233, debt: -51390 }, // KB금융
  '017670': { shares: 2.15, equity: 47417, dividend: 6.2, sales: [182549, 189200], op: [18148, 15514], net: 12364, dep: 13696, cfo: 27690, debt: -5738 }, // SK텔레콤
  '015760': { shares: 6.42, equity: 79826, dividend: 0.8, sales: [805046, 914850], op: [52015, 65334], net: 49620, dep: 62124, cfo: 115216, debt: 15327 }, // 한국전력
  '000100': { shares: 0.8, equity: 39131, dividend: 1, sales: [64925, 68213], op: [5705, 5233], net: 4248, dep: 4346, cfo: 9046, debt: -11700 }, // 유한양행
  '005380': { shares: 2.05, equity: 287640, dividend: 4.5, sales: [1271081, 1417429], op: [109392, 110170], net: 89630, dep: 113720, cfo: 222950, debt: -74377 }, // 현대차
  '000270': { shares: 3.98, equity: 241314, dividend: 1, sales: [215997, 260823], op: [24767, 20448], net: 16297, dep: 21117, cfo: 37996, debt: -56099 }, // 기아
  '055550': { shares: 5, equity: 126634, dividend: 1, sales: [152909, 183000], op: [14475, 19585], net: 16308, dep: 7503, cfo: 25783, debt: 17757 }, // 신한지주
  '068270': { shares: 2.17, equity: 252280, dividend: 1, sales: [211919, 255047], op: [16894, 31570], net: 25179, dep: 20514, cfo: 49654, debt: -52516 }, // 셀트리온
  '012450': { shares: 0.51, equity: 262509, dividend: 1, sales: [121321, 140080], op: [14015, 10871], net: 8019, dep: 10253, cfo: 18797, debt: -527 }, // 한화에어로스페이스
  '329180': { shares: 0.89, equity: 299518, dividend: 1, sales: [183842, 188977], op: [21789, 15194], net: 12639, dep: 21578, cfo: 33126, debt: -5913 }, // HD현대중공업
  '034020': { shares: 6.4, equity: 80699, dividend: 1, sales: [89120, 103893], op: [8674, 10057], net: 7447, dep: 7504, cfo: 14804, debt: -10812 }, // 두산에너빌리티
  '096770': { shares: 1.51, equity: 89714, dividend: 0, sales: [1154302, 1131493], op: [14428, 12050], net: 8572, dep: 132348, cfo: 145904, debt: 2816 }, // SK이노베이션
}
