# frontend

React, TypeScript, Vite. 차트는 캔버스로 직접 그린다. 담당: 명준

```bash
npm install
npm run dev     # http://localhost:5173
```

올리기 전에: `npm run lint && npm test && npm run build`

## 실시간 시세

종목 상세 창은 `/ws/market`([규격](https://github.com/jungle4team/backend/blob/develop/docs/market-websocket.md))에 붙고, 붙지 못하면 예시 값을 보여 줍니다. 개발할 때는 `localhost:8080`(backend)으로 넘어갑니다. 백엔드 없이 팀에서 나눠 준 시세 모의 서버를 쓰려면 서버를 켜고 대상을 바꿔 실행합니다.

```bash
node mock-server/server.js                              # 받은 ZIP을 푼 폴더에서
MARKET_WS_TARGET=ws://127.0.0.1:18080 npm run dev       # PowerShell: $env:MARKET_WS_TARGET='ws://127.0.0.1:18080'; npm run dev
```

녹화 시세는 실제 수신 값이라 이 레포에 넣지 않습니다.

백엔드의 합성 시세(한투 키·DB 없음)도 같은 대상으로 씁니다. backend 폴더에서 `./gradlew bootRun --args='--spring.profiles.active=demo --market.websocket.enabled=true'`를 실행합니다.

| 폴더 (`src/`) | 내용 |
| --- | --- |
| `pages` | 탭별 화면. `features`를 가져와 배치만 한다 |
| `features/auth` | 회원 인증, 계좌 연결, 동의·설정 |
| `features/stock` | 종목 검색, 현재가, 호가, 종목 정보 |
| `features/chart` | 캔버스 차트 |
| `features/order` | 주문서, 예약 주문 |
| `features/account` | 잔고, 주문 내역 |
| `features/analysis` | 내 분석 |
| `features/briefing` | 시장 지표와 기준 시각, 시장 수급, 이슈 카드 |
| `features/alert` | 알림함, 체결 알림 |
| `features/screener` | 조건검색 |
| `features/workspace` | 내 탭 |
| `features/chat` | 대화창 |
| `features/agent` | AI 서버 요청과 action 처리(문자·음성 공용) |
| `features/voice` | 음성 입출력 |
| `shared/api` | 백엔드 호출 도구 |
| `shared/ui` | 버튼, 카드 같은 공통 부품 |

## 규칙

- `shared`는 `features`를 가져오지 않고, `features`는 `pages`를 가져오지 않는다.
- `/api`로 시작하는 요청은 개발할 때 `localhost:8080`(backend)으로, `/agent`는 `localhost:8000`(AI 서버, `AGENT_TARGET`으로 바꿈)으로 넘어간다. AI 서버를 켜지 않으면 대화창은 정해 둔 말로만 답한다.
- AI 응답의 `action`은 `pages/agentActions.ts`에 건 기능만 실행한다. AI는 주문 칸을 채우고 확인 창을 여는 데까지만 하고, 주문은 사용자가 확인 창에서 누른다.
- 주문은 실전 주문(`live-orders`)뿐이고 가상 주문 같은 대체 경로는 두지 않는다. `GET /api/trading/status`가 `READY`일 때만 주문 검토를 연다(`features/order/target.ts`). 조회하지 못하거나 모르는 답이면 주문을 막는다. 실제 계좌로 나가므로, 결과를 모르는 주문은 다시 보내지 않는다. 시험은 가짜 응답으로만 한다.
- 실전 주문의 체결·거부는 `live-notifications`(SSE)로 받아 위 줄의 알림함에 보인다. 취소는 그 종목의 KRX 시세를 보고 있어야 하므로, 결과를 기다리는 KRX 주문이 있으면 그 종목들(최대 3개)의 시세를 붙여 둔다(backend `docs/krx-live-frontend.md`).
- 주문은 보고 있는 시장(KRX 또는 NXT)으로 나가고 확인 창에 거래소를 적는다. 통합 시세로는 주문하지 못한다. NXT는 애프터마켓 신규 지정가만 되고 취소는 한국투자증권 앱에서 한다. 시세 연결이 끊겼거나 빠진 체결을 복구하는 중이면 주문 단추를 막고, 호가가 늦거나 한쪽만 있으면 알리기만 한다(`features/market/state.ts`의 `orderBlock`, `orderNote`).
- 로그인 상태는 `features/auth/session`의 `useSession()`으로 읽는다. 바꾸는 요청에는 `me.csrfToken`을 `X-CSRF-TOKEN`으로 보내고, 토큰은 저장하지 않는다. 서버가 답하지 않으면(백엔드 없이 띄웠을 때) 로그인 없이 화면을 연다.

## 협업 기준

- [팀 기능명세서](https://app.notion.com/p/43fc061d38508015b7fbed7085b4188b)에서 사용자 흐름과 기능 범위를 관리한다. 로그인 방식이나 온보딩 순서가 바뀌면 이 페이지를 갱신한다.
- 레포에는 모듈별 책임과 공통 규격을 남긴다. 요청·응답 변경은 구현과 Swagger에 함께 반영하고 PR에서 영향을 받는 호출 측을 명시한다.

### Spring 응답 처리

[백엔드 공통 응답 규격](https://github.com/jungle4team/backend/blob/develop/docs/runtime.md#rest-응답) · [로컬 Swagger](http://localhost:8080/swagger-ui/index.html)

`src/shared/api/response.ts`의 `readApiResponse`는 성공 본문의 data를 꺼내고 204는 undefined로 처리한다. ok와 error는 프론트 내부의 분기용 필드다. 서버가 보낸 JSON을 두 번 감싸지 않는다.

```ts
import { readApiResponse } from './shared/api/response'

const result = await readApiResponse<{ status: string }>(await fetch('/api/health'))
if (result.ok === false) {
  console.error(result.error.status, result.error.code)
} else {
  console.log(result.data?.status)
}
```

본문 없는 401·403도 HTTP 상태로 구분한다. 네트워크 오류와 잘못된 성공 본문은 예외로 전달된다. DTO 내부 검증은 호출 측이 맡는다. OAuth 이동과 WebSocket에는 이 함수를 사용하지 않는다.
