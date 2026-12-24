import { createContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { usePlan } from '../plan/context'

/** 칸이 넘칠 때 하나씩 올라가는 접기 단계. 목록마다 단계별로 몇 개를 보일지 정해 둔다. */
export const FoldLevel = createContext(0)
const MAX_FOLD = 4

/** 판의 양옆 칸. 창 높이에 다 들어갈 때까지 목록을 접고, 그래도 넘치면 칸 안에서만 굴린다. */
export function Side({ children }: { children: ReactNode }) {
  const { plan, selected } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  const [level, setLevel] = useState(0)

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(() => setHeight(element.clientHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => setLevel(0), [plan, selected, height])
  useLayoutEffect(() => {
    const element = box.current
    if (!element || level >= MAX_FOLD || element.scrollHeight <= element.clientHeight + 1) return
    setLevel(level + 1)
  }, [level, plan, selected, height])

  return <FoldLevel.Provider value={level}><div className={`board-side fold${level}`} ref={box}>{children}</div></FoldLevel.Provider>
}
