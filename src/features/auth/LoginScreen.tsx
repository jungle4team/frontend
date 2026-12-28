import './auth.css'

const FEATURES = [
  ['뉴스 브리핑', '내 종목과 시장 이슈를 먼저 정리해서 보여줘요.'],
  ['음성 에이전트', '말로 화면을 바꾸고, 종목을 찾고, 이어서 질문해요.'],
  ['주식 거래', '차트와 호가를 보면서 주문해요. 제출은 항상 직접 눌러요.'],
]

export function LoginScreen() {
  return (
    <div className="login">
      <header className="login-logo">
        Jay <span className="sub">Just Say</span>
      </header>
      <div className="login-hero">
        <h1>
          먼저 알려주고, 말로 확인하고,
          <br />
          내가 직접 주문합니다
        </h1>
        <p className="sub">뉴스와 차트, 계좌를 오가던 일을 한곳에서. 화면은 내 방식대로 만들고 말로 다룹니다.</p>
        {/* 로그인은 백엔드가 처리한다(backend#6). 페이지를 옮겨야 해서 fetch가 아니라 링크다 */}
        <a className="login-google" href="/oauth2/authorization/google">
          <span aria-hidden="true">G</span>Google로 시작하기
        </a>
        <p className="login-note sub">처음이어도 같은 단추로 가입해요.</p>
      </div>
      <ul className="login-features">
        {FEATURES.map(([title, text]) => (
          <li key={title}>
            <h2>{title}</h2>
            <p className="sub">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
