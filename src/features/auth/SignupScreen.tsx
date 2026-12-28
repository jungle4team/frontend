import type { Session } from './session'
import { SignupFlow } from './SignupFlow'

type Props = { session: Session; onCancel: () => Promise<string | void> }

/** 계정마다 가입 화면을 새로 만든다. 다른 탭에서 계정이 바뀌어도 앞 사람이 고른 값이 넘어가지 않는다 */
export function SignupScreen({ session, onCancel }: Props) {
  const userId = session.status === 'pending' ? session.me.userId : undefined
  return <SignupFlow key={userId ?? 'local'} userId={userId} onCancel={onCancel} />
}
