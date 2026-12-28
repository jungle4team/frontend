# frontend

React, TypeScript, Vite. 차트는 캔버스로 직접 그린다. 담당: 명준

## 음성 차트 시연

`feat/voice-chart` 브랜치에서 GPT-Live로 종목, 봉 주기, 보조지표를 바꿔 볼 수 있습니다. **프론트만 실행하면 됩니다.** Spring, FastAPI, 별도 시세 서버가 없어도 예시 차트가 열립니다. 이때 상단에 ‘서버 연결 안 됨’이 표시될 수 있습니다.

### 처음 실행할 때

Node.js 22.12 이상과 마이크가 있는 Chrome 또는 Edge를 권장합니다. 인터넷 연결과 GPT-Live를 사용할 수 있는 개인 OpenAI API 키가 필요합니다.

1. 아래 명령으로 시연 브랜치를 받습니다. 이미 저장소가 있다면 프론트 폴더에서 `git fetch origin` 후 `git switch feat/voice-chart`로 전환합니다.

   ```bash
   git clone --branch feat/voice-chart --single-branch https://github.com/jungle4team/frontend.git frontend-voice
   cd frontend-voice
   ```

2. `npm ci`로 패키지를 설치합니다. [`.env.example`](.env.example)을 같은 폴더에 `.env.local`로 복사합니다. 기존 파일이 있다면 필요한 항목만 추가하세요.

   | 환경 | 처음 복사할 때 쓰는 명령 |
   | --- | --- |
   | PowerShell | `Copy-Item .env.example .env.local` |
   | macOS, Linux, Git Bash | `cp .env.example .env.local` |

3. `.env.local`의 `OPENAI_API_KEY=` 뒤에 본인 키를 입력하고 저장합니다. 키에 `VITE_` 접두사를 붙이거나 키가 들어 있는 파일을 공유하지 마세요. 기존 Voice Lab 설정을 재사용할 때만 `JAY_VOICE_ENV`를 지정하세요. 지정한 파일의 설정이 우선합니다.
4. `npm run dev`를 실행하고 터미널에 표시된 로컬 주소(기본 [localhost:5173](http://localhost:5173))를 엽니다. 환경 설정을 바꾼 뒤에는 개발 서버를 다시 시작하세요. 음성 기능은 로컬 개발 서버에서만 동작합니다.

### 시연 순서

상단 **AI에게 말하기 → 음성 → 마이크 켜기**를 누르고 마이크 사용을 허용합니다. 이때부터 음성이 OpenAI로 전송되고 API 비용이 발생할 수 있습니다. **듣는 중**이 뜨면 한 문장씩 말하고 차트가 바뀌는지 확인합니다.

| 말해 볼 문장 | 확인할 동작 |
| --- | --- |
| “하이닉스 주봉으로 바꾸고 RSI 켜 줘.” | SK하이닉스 상세 창에서 주봉과 RSI 표시 |
| “일봉으로 바꾸고 120일선 추가해 줘.” | 같은 종목의 일봉에 이동평균선 추가 |
| “다시 말해 줘.” | 차트를 바꾸지 않고 직전 처리 결과 다시 안내 |

**종료** 또는 Esc로 마이크를 끕니다. 기본 제한은 120초이며 `MAX_SESSION_SECONDS`로 15~120초 내에서 설정할 수 있습니다. 처리한 명령과 결과는 브라우저의 대화 기록에 남습니다. 음성 시연에서는 주문과 계좌 조회를 지원하지 않습니다.

연결할 때 `missing_scope`가 뜨면 키와 프로젝트의 Live 요청 권한을 확인하세요. `api.responses.write`가 표시되면 Responses 쓰기 권한도 확인하세요.

### 동작 방식

Vite 개발 서버가 `/__jay/voice`에서 API 키로 WebRTC 세션을 생성합니다. 브라우저는 GPT-Live의 전사 조각과 위임을 모아 기존 차트 명령을 실행하고 결과를 전달합니다. 대화 중 끼어들면 GPT-Live가 발화를 멈출 시점을 판단합니다. 프론트는 “잠깐”이라는 전사를 받으면 대기 중인 차트 요청만 취소하고, “삼전 말고 하닉”처럼 정정하면 뒤에 말한 종목을 우선합니다.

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
| `features/voice` | 음성 입출력 |
| `shared/api` | 백엔드 호출 도구 |
| `shared/ui` | 버튼, 카드 같은 공통 부품 |

## 규칙

- `shared`는 `features`를 가져오지 않고, `features`는 `pages`를 가져오지 않는다.
- `/api`로 시작하는 요청은 개발할 때 `localhost:8080`(backend)으로 넘어간다. AI 서버는 직접 부르지 않는다.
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
