import { useEffect, useRef, type ReactNode } from 'react'
import { usePlan } from './context'
import { Lead } from './Lead'

/** 자세히 짜는 화면의 틀: 위에 고른 것의 줄, 아래에 내용. 빈 곳을 누르면 고른 것이 풀린다. */
export function Workspace({ className, children }: { className: string; children: ReactNode }) {
  const { selected, linking, select } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  // 다른 화면이나 「다시 볼 것」에서 고르고 왔으면 그 조각이 보이게 한다.
  useEffect(() => {
    if (!selected) return
    box.current?.querySelector(`[data-piece="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selected])
  return (
    <main className={`work ${className} ${selected ? 'picked' : ''} ${linking ? 'linking' : ''}`} onClick={() => select(null)}>
      <Lead />
      <div className="work-body" ref={box}>{children}</div>
    </main>
  )
}
