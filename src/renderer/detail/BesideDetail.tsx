import { useLayoutEffect, useRef } from 'react'
import { useAi } from '../ai/context'
import { usePlan } from '../plan/context'
import { besideSpot, EDGE } from './besideSpot'
import { Detail } from './Detail'

/** 고른 조각 옆에 뜨는 창. 오른쪽, 왼쪽, 아래, 위 차례로 조각을 가리지 않는 자리를 찾는다. */
export function BesideDetail() {
  const { selected, linking, plan } = usePlan()
  const { view } = useAi()
  // 고른 것을 채우는 후보가 열려 있으면 그쪽을 본다.
  const isFilling = view.open === `fill:${selected}`
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const place = (): void => {
      const box = panel.current
      const target = selected && document.querySelector(`.board [data-piece="${CSS.escape(selected)}"]`)
      if (!box) return
      box.hidden = !target
      if (!target) return
      // 고리의 세 칸은 떨어져 있어서, 나머지 칸을 가리지 않게 고리 전체의 바깥에 뜬다.
      const at = (target.closest('.rings') ?? target).getBoundingClientRect()
      const top = document.querySelector('.board')?.getBoundingClientRect().top ?? 0
      // 후보 띠가 있으면 띠의 위나 아래 가운데 넓은 쪽에 뜬다.
      const dock = document.querySelector('.ai-dock')?.getBoundingClientRect()
      const isBelow = dock && innerHeight - dock.bottom > dock.top - top
      const from = (isBelow ? dock.bottom : top) + EDGE
      const to = dock && !isBelow ? Math.min(dock.top, innerHeight) : innerHeight
      box.style.maxHeight = `${to - from - EDGE}px`
      const { left, top: y } = besideSpot(at, { width: box.offsetWidth, height: box.offsetHeight }, { top: from, width: innerWidth, height: to })
      box.style.left = `${left}px`
      box.style.top = `${y}px`
    }
    place()
    const board = document.querySelector('.board-scroll')
    window.addEventListener('resize', place)
    board?.addEventListener('scroll', place)
    return () => {
      window.removeEventListener('resize', place)
      board?.removeEventListener('scroll', place)
    }
  }, [selected, linking, plan, view])

  if (!selected || linking || isFilling) return null
  return <aside ref={panel} className="beside" onClick={(event) => event.stopPropagation()}><Detail /></aside>
}
