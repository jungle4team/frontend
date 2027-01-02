# frontend

React, TypeScript, Vite. 차트는 캔버스로 직접 그린다. 담당: 명준

## React 운영 시연 통합 검증

`test/react-demo-integration`은 프론트 #67, #74~#78, #80을 함께 검증하는 브랜치입니다. 저장소 루트에서 `npm ci` 후 `npm run dev`로 React 앱을 엽니다. 로컬에서는 Spring을 `localhost:8080`에서 실행하고 브라우저는 `http://localhost:5173`을 사용합니다.

- 회원가입 시 `GET /api/auth/me`의 `data.termsVersion`과 화면의 버전, `POST /api/auth/signup`의 `termsVersion`이 일치해야 합니다. 현재 약관은 5개 항목의 요약을 표시합니다.
- 가입 도중 버전이 바뀌면 같은 회원의 프로필은 유지하고 필수·선택 동의를 모두 해제합니다. 새 버전으로 자동 제출하지 않습니다.
- 브리핑에서 서버가 연결한 종목은 상세 화면을 열 수 있고 연결 정보가 없는 코드는 텍스트로 남습니다.
- 행동 로그는 동의 범위에서 브라우저에만 집계합니다. 서버 규격이 확정될 때까지 전송과 분석 결과 조회는 연결하지 않습니다.
- 운영 환경에서 제공되지 않는 기능은 오류 또는 미지원 상태로 표시합니다. 음성은 Spring 중계가 준비된 환경에서 확인합니다.

자동 검증은 `npm run lint`, `npm test`, `npm run build`로 실행합니다. 회원가입 재동의와 브리핑 종목 이동은 화면 테스트에 포함되어 있습니다.

## 음성으로 차트와 주문 확인

GPT-Live로 종목, 봉 주기, 보조지표를 바꾸고 지정가 주문의 확인 창을 열 수 있습니다. 음성을 사용하려면 로그인과 Spring 음성 중계가 필요합니다. **주문 확인에는 실전계좌가 연결된 백엔드([backend#45](https://github.com/jungle4team/backend/pull/45))와 AI 서버의 주문 검토([ai#14](https://github.com/jungle4team/ai/pull/14))가 필요합니다.**

### 처음 실행할 때

Node.js 22.12 이상과 마이크가 있는 Chrome 또는 Edge를 권장합니다.

1. AI 저장소에서 .env.example을 참고해 .env에 GPT-Live 사용 권한이 있는 OPENAI_API_KEY를 설정합니다. 기존 .env는 유지하고 필요한 항목만 추가하세요. 이전 프론트의 .env.local 및 JAY_VOICE_ENV는 음성 설정에 사용하지 않습니다.
2. AI 저장소에서 `docker compose up --build`로 FastAPI를 실행합니다. 로컬 기본 주소는 http://127.0.0.1:8000입니다.
3. 회원 인증과 음성 HTTP·WebSocket 중계를 지원하는 Spring을 `localhost:8080`에서 실행합니다. 서버 간 인증 토큰은 Spring과 AI 서버에서만 설정합니다.
4. 프론트 저장소에서 `npm ci` 후 `npm run dev`로 실행하고 http://localhost:5173에서 로그인합니다.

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

브라우저는 같은 출처의 Spring을 통해 음성 세션을 준비하고 GPT-Live와 WebRTC로 직접 음성을 주고받습니다. [ai#19](https://github.com/jungle4team/ai/pull/19)의 이벤트와 [ai#60](https://github.com/jungle4team/ai/pull/60)의 서버 간 인증을 함께 사용합니다.

- `GET /__jay/voice`로 제한 시간(`limit`)을 확인합니다. GET과 POST 모두 `X-Jay-Voice: 1`을 보냅니다.
- `WebSocket /__jay/voice/events`에서 받은 연결 ID를 `POST /__jay/voice`의 `X-Jay-Voice-Connection-Id`로 전달합니다. POST에만 현재 회원의 `X-CSRF-TOKEN`을 추가합니다. 본문은 `application/sdp` 원문이며 응답의 `sdp`, `limit`, `error`는 최상위 필드입니다.
- `CSRF_INVALID`가 오면 로그인 상태를 갱신합니다. 일회용 연결 ID로 재전송하지 않으므로 마이크를 다시 켜 주세요.

| 하는 곳 | 하는 일 |
| --- | --- |
| 브라우저 ↔ GPT-Live | 마이크 입력과 음성 재생. DataChannel로 온 입력 전사를 **바로 임시 자막으로** 보여 준다 |
| AI 서버 ↔ GPT-Live | 같은 세션에 직접 붙어(Sideband) 전사와 위임을 받고, 결과를 음성으로 안내한다 |
| 브라우저 ↔ Spring ↔ AI 서버 | 요청 시작(`request_started`), 화면 명령(`command`), 취소(`request_cancelled`), 화면 결과(`action_result`), 종료 |

- **준비**: `connection_ready`로 받은 ID를 SDP 요청의 `X-Jay-Voice-Connection-Id` 헤더로 보냅니다. `sideband_ready`와 `session.started`가 모두 와야 마이크를 엽니다.
- **요청**: 마지막 요청의 첫 `command`만 한 번 실행합니다. `update_chart`는 차트에 반영하고, `open_order_review`는 텍스트 대화와 같은 길(`features/agent/actions.ts`)로 확인 창을 엽니다. 확인 창이 떠 있거나 주문 칸에 직접 적던 값이 있으면 덮어쓰지 않습니다.
- **결과**: 화면에 그린 뒤에 `applied`, 못 했으면 `failed`와 까닭, 건너뛰었으면 `skipped`를 보냅니다. 까닭에 숫자가 있으면(팔 수 있는 수량 등) 화면에만 적고 보내지 않습니다.
- **취소**: 화면에서 처리하는 동안에도 `request_cancelled`를 받으면 만들던 초안을 버립니다. 이미 열린 확인 창은 사람이 닫습니다.
- **종료**: 마이크를 바로 끄고 `session_stop`을 보냅니다. 서버의 `session_closed`를 최대 3초 기다렸다가 연결을 정리합니다.

`connection_ready`를 보내지 않는 예전 AI 서버(ai#14)면 1초 뒤 전사와 위임을 중계하던 방식으로 붙습니다. 연결할 때 한 번만 정하므로 두 방식이 같은 명령을 함께 처리하지 않습니다. ai#19가 합쳐지면 이 부분을 지웁니다.

GPT-Live와 별도로 AI 서버의 `OPENAI_MODEL` 호출에도 비용이 발생할 수 있습니다.

**자막 지연 재기**: 개발 모드에서 말할 때마다 브라우저 콘솔에 `[음성 자막 지연]`이 한 줄씩 나옵니다. 시간만 적고 말한 내용은 적지 않습니다.

| 값 | 뜻 |
| --- | --- |
| `toText` | 말을 시작한 때(마이크 소리 크기) → 첫 전사를 받은 때 |
| `toScreen` | 첫 전사를 받은 때 → 화면에 그린 때 |
| `toServer` | 첫 전사를 받은 때 → 예전 서버가 자막을 돌려준 때. 예전 방식이면 이만큼 더 늦게 보였다 |

## 일반 개발

```bash
npm install
npm run dev     # http://localhost:5173
```

올리기 전에: `npm run lint && npm test && npm run build`

## 실시간 시세

종목 상세 창은 `/ws/market`([규격](https://github.com/jungle4team/backend/blob/develop/docs/market-websocket.md))에 붙고, 붙지 못하면 비워 둡니다. 개발할 때는 `localhost:8080`(backend)으로 넘어갑니다. 백엔드 없이 팀에서 나눠 준 시세 모의 서버를 쓰려면 서버를 켜고 대상을 바꿔 실행합니다.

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
| `features/stock` | 종목 목록, 관심 종목, 현재가, 호가 |
| `features/chart` | 캔버스 차트 |
| `features/order` | 주문서, 예약 주문 |
| `features/account` | 잔고, 주문 내역 |
| `features/alert` | 알림함, 체결 알림 |
| `features/workspace` | 내 탭 |
| `features/chat` | 대화창 |
| `features/agent` | AI 서버 요청과 action 처리(문자·음성 공용) |
| `features/voice` | 음성 입출력 |
| `shared/api` | 백엔드 호출 도구 |
| `shared/ui` | 버튼, 카드 같은 공통 부품 |

## 규칙

- 화면의 값은 백엔드 API에서 받은 것만 쓴다. 목업이나 예시 값으로 채우지 않고, 받지 못한 값은 비우고 까닭을 적는다. 시험 자료(`testData.ts`)는 자동 시험에서만 불러온다.
- 종목 이름과 `stockId`는 로그인한 뒤 `/api/stocks`를 한 번 받아 쓴다(`features/stock/catalog.ts`). 관심 종목은 `/api/watchlists`에 회원마다 저장한다.
- `shared`는 `features`를 가져오지 않고, `features`는 `pages`를 가져오지 않는다.
- 개발할 때 Vite는 `/api`와 `/__jay/voice` 하위 경로를 Spring(`localhost:8080`)으로 전달한다. 텍스트 대화용 `/agent`는 AI 서버(`localhost:8000`, `AGENT_TARGET`으로 변경)에 연결한다.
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
