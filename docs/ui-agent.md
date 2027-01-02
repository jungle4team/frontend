# 내 탭 블록 제어 API

UI Agent가 현재 로그인한 사용자의 레이아웃만 읽고 변경할 때 쓰는 프론트 모듈이다. [control.ts](../src/features/workspace/control.ts)가 입력을 검사하고 [workspaceRequest.ts](../src/features/workspace/workspaceRequest.ts)가 대화창의 한국어 요청을 변환한다. 별도 HTTP 경로나 주문 요청은 없다.

## 연결

```ts
import { createUiAgent } from './features/workspace/control'

const agent = createUiAgent(() => owner !== undefined &&
  !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], .my-page[data-editing]'))

const state = agent.inspect()
const opened = agent.execute({ op: 'create', preset: 'short' })
if (opened.ok) controls.apply({ screen: 'my' })
```

`owner`와 `controls`는 [Notch.tsx](../src/features/chat/Notch.tsx)가 받는 값이다. 회원이 바뀔 때 이전 인스턴스를 재사용하지 않는다. 확인 창과 배치 편집기가 열려 있으면 변경을 막는다. 실제 서비스에서는 회원별 저장소 분리를 먼저 적용한다.

`inspect()`는 등록된 종류, 이름, 최소 크기, 중복 허용 여부와 탭별 좌표를 새 객체로 반환한다. 접근할 수 없으면 탭 목록은 비어 있다. 계좌·주문 값, 종목, 글 내용, 사용자가 붙인 탭 이름은 반환하지 않는다. 현재 화면에서 지원하는 블록과 템플릿은 `catalog`와 `presets`로 확인한다.

## 명령

| op | 필드 | 동작 |
| --- | --- | --- |
| `create` | `preset`, 선택 `name` | 기존 탭과 홈 연결을 보존하고 새 탭 선택 |
| `switch` | `tab` | 숫자 ID로 탭 선택 |
| `open`, `add` | `type` | 기존 블록 표시 또는 새 인스턴스 추가 |
| `close` | `id` | 블록 닫기. 자식이 있는 영역은 유지 |
| `place` | `id`, `rect` | x, y, w, h 중 하나 이상을 정수로 지정 |
| `beside` | `id`, `anchor`, 선택 `side`, `match` | 같은 영역에 나란히 놓기. left, right 중 하나로 방향을 고르고 match가 참이면 크기를 맞춤 |
| `pane` | `id`, `index` | 나눈 영역의 안쪽 탭 선택. 첫 탭은 0 |
| `undo`, `redo` | 없음 | 현재 탭의 블록 편집 내역 복원 |

`execute` 결과는 `{ ok: true, current }` 또는 `{ ok: false, message }`다. 여러 호가창이 있으면 `inspect()`에서 확인한 `book~1`, `book~2` 같이 구체적인 ID를 쓴다. 위치는 0부터 세며 가로 48칸, 세로는 24칸부터 늘어난다. 겹치는 나머지 블록은 기존 편집기의 규칙대로 아래로 민다. 영역 경계나 최소 크기를 벗어나면 변경을 저장하지 않는다.

```ts
agent.execute({ op: 'place', id: 'watch', rect: { w: 9 } })
agent.execute({ op: 'beside', id: 'watch', anchor: 'book', match: true })
agent.execute({ op: 'undo' })
```

## 주문과 데이터 경계

- 현재 develop의 내 탭에는 실주문서 블록이 없다. `acOrd`는 오늘 주문 내역이다. 단타 탭에는 관심 종목, 1분봉, 호가를 놓는다. 해당 브랜치에 없는 주문서 요청은 거절한다.
- 이 모듈은 가상 주문 API를 호출하지 않는다. 등록된 블록의 배치만 바꾸며 DOM 클릭, 매수·매도 선택, 가격·수량 입력, 접수·취소 명령은 허용하지 않는다.
- [테스트](../src/features/workspace/control.test.ts)에서 전체 블록 등록부를 순회해 조회·이동·크기 변경·닫기, 중복 구분, 세션 차단, 실행 취소, 주문 필드 거절을 확인한다.
