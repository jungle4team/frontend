# frontend

React, TypeScript, Vite. 차트는 캔버스로 직접 그린다. 담당: 명준

## 음성으로 차트와 주문 확인

GPT-Live로 종목, 봉 주기, 보조지표를 바꾸고 지정가 주문의 확인 창을 열 수 있습니다. 차트는 프론트와 AI 서버만 있으면 되고 Spring과 시세 서버 없이도 예시 차트가 열립니다. **주문 확인에는 로그인과 실전계좌가 연결된 백엔드([backend#45](https://github.com/jungle4team/backend/pull/45))와 AI 서버의 주문 검토([ai#14](https://github.com/jungle4team/ai/pull/14))가 필요합니다.**

### 처음 실행할 때

Node.js 22.12 이상과 마이크가 있는 Chrome 또는 Edge를 권장합니다.

1. AI 저장소에서 .env.example을 참고해 .env에 GPT-Live 사용 권한이 있는 OPENAI_API_KEY를 설정합니다. 기존 .env는 유지하고 필요한 항목만 추가하세요. 이전 프론트의 .env.local 및 JAY_VOICE_ENV는 음성 설정에 사용하지 않습니다.
2. AI 저장소에서 `docker compose up --build`로 FastAPI를 실행합니다. 로컬 기본 주소는 http://127.0.0.1:8000입니다.
3. 프론트 저장소에서 `npm ci` 후 `npm run dev`로 실행하고 http://localhost:5173을 엽니다. AI 포트가 다르면 실행 전에 VOICE_AI_TARGET 환경 변수를 설정하세요.

### 시연 순서

상단 **AI에게 말하기 → 음성 → 마이크 켜기**를 누르고 마이크 사용을 허용합니다. 이때부터 음성이 OpenAI로 전송되고 API 비용이 발생할 수 있습니다. **듣는 중**이 뜨면 한 문장씩 말하고 차트가 바뀌는지 확인합니다.

| 말해 볼 문장 | 확인할 동작 |
| --- | --- |
| “하이닉스 주봉으로 바꾸고 RSI 켜 줘.” | SK하이닉스 상세 창에서 주봉과 RSI 표시 |
| “일봉으로 바꾸고 120일선 추가해 줘.” | 같은 종목의 일봉에 이동평균선 추가 |
| “다시 말해 줘.” | 차트를 바꾸지 않고 직전 처리 결과 다시 안내 |
| “삼성전자 한 주를 주당 십오만 원에 지정가로 매수해 줘.” | 말한 문장과 주문 조건을 나란히 보여 주는 확인 창. **취소**를 누르면 주문은 나가지 않음 |
| “삼성전자 지정가로 매수해 줘.” | “몇 주인가요?”라고 되묻고 확인 창은 열지 않음 |

> 말하는 것만으로는 주문이 나가지 않습니다. 확인 창의 **실전 매수 제출**, **실전 매도 제출**을 누르면 **실제 계좌로 주문이 나갑니다.** 인식만 볼 때는 매번 **취소**를 누르세요.

**종료** 또는 Esc로 마이크를 끕니다. 기본 제한은 120초이며 AI 서버의 `MAX_SESSION_SECONDS`로 15~120초 내에서 설정할 수 있습니다. 처리한 명령과 결과는 브라우저의 대화 기록에 남습니다. 음성은 지정가 신규 주문의 확인 창까지만 열고, 시장가와 정정·취소, 계좌 조회는 지원하지 않습니다. 여러 번 나눠 말한 조건은 합치지 않으므로 빠진 것이 있으면 한 문장으로 다시 말합니다.

연결할 때 `missing_scope`가 뜨면 키와 프로젝트의 Live 요청 권한을 확인하세요. `api.responses.write`가 표시되면 Responses 쓰기 권한도 확인하세요.

### 동작 방식

Vite가 음성 시연 경로만 FastAPI에 중계합니다. 브라우저는 /__jay/voice에서 연결 설정을 교환한 뒤 GPT-Live와 WebRTC로 직접 음성을 주고받습니다. 전사 조각과 위임 이벤트는 /__jay/voice/events WebSocket으로 AI 서버에 전달합니다. AI 서버는 실시간 자막을 보내고 확정된 문장을 오케스트레이터로 전달합니다. 서버는 발화마다 `request_started`로 요청 ID를 먼저 알리고, 브라우저는 마지막 요청의 첫 `command`만 받습니다. `update_chart`는 검증해 차트에 반영하고, `open_order_review`는 텍스트 대화와 같은 길(`features/agent/actions.ts`)로 확인 창을 엽니다. 확인 창이 떠 있거나 주문 칸에 직접 적던 값이 있으면 음성으로 덮어쓰지 않습니다. 결과는 GPT-Live에 전달합니다. GPT-Live와 별도로 AI 서버의 `OPENAI_MODEL` 호출에도 비용이 발생할 수 있습니다. “다시 말해 줘”는 모델에 명령을 다시 보내지 않고 직전 결과를 읽습니다. “잠깐”은 실행 대기 중인 요청을 취소합니다.

## 일반 개발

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
- `/api`로 시작하는 요청은 개발할 때 `localhost:8080`(backend)으로, `/agent`는 `localhost:8000`(AI 서버, `AGENT_TARGET`으로 바꿈)으로 넘어간다. 로컬 음성 경로(`/__jay/voice`)도 Vite가 AI 서버에 직접 중계한다. AI 서버를 켜지 않으면 대화창은 정해 둔 말로만 답한다.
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
