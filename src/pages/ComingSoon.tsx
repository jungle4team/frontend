/** 아직 옮기지 않은 화면의 자리 */
export function ComingSoon({ title }: { title: string }) {
  return (
    <section aria-label={title}>
      <p className="sub">{title} 화면은 준비 중이에요.</p>
    </section>
  )
}
