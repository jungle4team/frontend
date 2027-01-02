import './StarButton.css'

export function StarButton({ name, on, onClick }: { name: string; on: boolean; onClick: () => void }) {
  const label = on ? '관심에서 빼기' : '관심에 넣기'
  return (
    <button type="button" className="star" aria-pressed={on} aria-label={`${name} ${label}`} title={label} onClick={onClick}>
      {on ? '★' : '☆'}
    </button>
  )
}
