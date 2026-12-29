// 글 블록과 구분선 블록. 편집할 때 글 블록은 그 자리에서 적는다
import type { CSSProperties } from 'react'
import { LINE_WEIGHT, TEXT_LENGTH, TEXT_SIZE, type Deco } from './deco'
import './Deco.css'

const custom = (color?: string) => (color?.startsWith('#') ? color : undefined)

type Props = {
  deco: Deco
  /** 편집 중이면 글을 적을 수 있다. 다 적고 칸을 벗어나면 한 번에 저장한다 */
  onText?: (text: string) => void
  /** 방금 넣었으면 바로 적게 한다 */
  focused?: boolean
}

export function TextBlock({ deco, onText, focused }: Props) {
  const text = deco.text ?? ''
  const look = {
    className: 'my-text',
    'data-color': deco.color,
    style: { fontSize: deco.size ?? TEXT_SIZE.first, fontWeight: deco.bold ? 800 : 500, textAlign: deco.align ?? 'center', color: custom(deco.color) } as CSSProperties,
  }
  if (!onText) return <p {...look}>{text}</p>
  return (
    <textarea
      // 되돌리기로 글이 바뀌면 다시 만든다
      key={text}
      {...look}
      rows={1}
      maxLength={TEXT_LENGTH}
      defaultValue={text}
      autoFocus={focused}
      placeholder="글을 적어 주세요"
      aria-label="글 내용"
      spellCheck={false}
      onBlur={(event) => event.target.value !== text && onText(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
        event.preventDefault()
        event.currentTarget.blur()
      }}
    />
  )
}

export function LineBlock({ deco }: { deco: Deco }) {
  const width = `${deco.weight ?? LINE_WEIGHT.first}px`
  const style = deco.dash ?? 'solid'
  return (
    <div className="my-line" data-dir={deco.dir ?? 'h'} data-color={deco.color} role="separator" aria-orientation={deco.dir === 'v' ? 'vertical' : 'horizontal'}>
      <i style={{ '--line-width': width, '--line-style': style, borderColor: custom(deco.color) } as CSSProperties} />
    </div>
  )
}
