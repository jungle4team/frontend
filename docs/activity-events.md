# 프론트 행동 기록 연동

[프론트 #71](https://github.com/jungle4team/frontend/issues/71)과 [행동 로그 기획서](https://app.notion.com/p/440c061d385080828eeff92dd7e782ba)를 기준으로 한다. 분석과 투자 유형 판정, 주문·체결과 열람 기록의 연결은 백엔드가 맡는다.

## 현재 연결 상태

- 프론트 모듈은 [collector.ts](../src/features/activity/collector.ts)와 [observe.ts](../src/features/activity/observe.ts)에 있다. `observeBlocks`의 세 번째 인자가 없으면 수신 서버에 요청하지 않는다. 운영 중인 HTTP 경로나 API 서버를 추가하지 않았다.
- React에서는 내 계좌 → 행동 로그, 로컬 Jay 화면에서는 설정 → 블록별 사용 횟수에서 선택적으로 집계한다. 시작할 때는 꺼져 있다. 이 창의 메모리에서만 집계하고 끄기, 새로고침, 로그아웃, 회원 전환 시 폐기한다. 기존 브라우저의 맞춤 탭용 기록과 과거 예시 데이터는 가져오지 않는다.
- 팀 develop의 가상 주문 칸은 제외한다. 실제 주문 화면에서만 `data-intent`로 매수·매도 방향 선택과 주문 검토를 구분한다. API가 반환하는 접수·체결·취소 기록을 재전송하거나 클릭으로 체결을 추정하지 않는다.

## 기록 항목

| 호출 | 기록 시점과 값 |
| --- | --- |
| `activity.view({type:'stock_view',symbol}, sectorName)` | 직접 고른 종목이 열렸을 때 한 번. 업종명은 로컬 집계에만 사용 |
| `activity.view({type:'sector_view',sectorId})` | 직접 업종을 열었을 때. 서버 종목 분류의 코드 사용 |
| `activity.view({type:'screen_view',symbol,screen,contentId})` | 사용자가 해당 화면을 직접 열었을 때. `chart`, `book`, `news`, `fin`, `file`, `ai` 지원. 문서 ID는 기사·공시만 허용 |
| `activity.count(block,action)` | 블록별 클릭, 외부에서 진입한 횟수, 휠 이벤트, 매수·매도 선택과 검토의 합계 |
| `activity.snapshot()` | 현재 창의 집계 사본, 전송 대기 건수, 서버 연결 여부와 수신한 분석 결과 |
| `activity.setLocal(on)`, `clearLocal()` | 창별 집계를 선택하거나 비운다. 이 선택으로 서버 전송에 동의하지 않는다 |

상세 화면에 자동으로 따라붙은 패널, 호가 갱신, 렌더링, 목록 미리 읽기는 화면 열람에서 제외한다. 브리핑은 사용자가 선택한 ID와 버전의 상세를 받아 표시했을 때만 처리한다. 여러 종목이 연결된 문서는 특정 종목의 열람으로 추정하지 않는다. 마우스 좌표, 휠 이동 거리, 입력 내용, 주문 값, 계좌번호, 회원 ID, 인증 정보는 행동 데이터에 담지 않는다.

## 백엔드에 넘기는 계약

`ActivityPort`는 프론트 안의 연결 지점이다. 실제 주소가 병합되면 로그인 세션과 CSRF 처리를 맡은 클라이언트를 주입한다. 허용 상태와 저장 성공은 서버 응답으로 확인한다. 서버도 요청마다 세션 회원과 동의 상태를 다시 검사해야 한다.

| 함수 | 데이터와 규칙 |
| --- | --- |
| `settings(signal)` | `views`와 `screens`가 각각 허용된 경우에만 해당 이벤트를 큐에 담는다. 확인 실패 시 전송하지 않는다 |
| `sendEvents({events},signal)` | `eventId`는 UUID, `occurredAt`은 ISO 8601 UTC 시각. 한 번에 최대 50건. 인증 계정과 이벤트 ID로 중복 방지 |
| `sendUsage({eventId,occurredAt,blocks},signal)` | #71 범위 밖의 선택적 확장이다. 서버가 `usage: true`를 명시하고 수신 함수도 있을 때만 동작한다. `blocks[블록 키]`에는 `click, hover, wheel, buySelect, sellSelect, buyReview, sellReview`의 구간별 증가분만 담는다. 클릭 합계에는 버튼 클릭이 포함된다 |
| `report(signal)` | 서버 응답을 `{title,description,evidence,asOf}`로 매핑한다. 결과가 없으면 null. `activity.refreshReport()`로 조회한다 |

실패한 요청은 예외를 던지고, 성공한 항목만 큐에서 뺀다. 연결 시 10초마다 또는 페이지를 숨길 때 전송을 시도한다. 재시도는 같은 ID와 시각을 유지하며, 대기 열람 200건 이후에는 추가 저장하지 않는다. 창을 닫으면 미전송 기록이 사라질 수 있다. 철회 시 `activity.revoke(kind)`로 해당 항목의 수집과 재시도를 즉시 중단한다. 세션이 끝나면 `observeBlocks`가 반환한 해제 함수를 실행한다. 서버에 저장된 기록의 삭제와 동의 변경은 별도 서버 API가 필요하다.

매수 이유·투자 기준은 행동 이벤트로 보내지 않는다. 개별 매수 이유는 [백엔드 #51](https://github.com/jungle4team/backend/pull/51)의 원주문 식별자를 기준으로 연결한다. 해당 PR의 병합 전에는 이 브랜치에서 호출하지 않는다.
