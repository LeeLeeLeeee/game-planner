import { useLayoutEffect, useRef } from 'react'
import { usePlan } from '../plan/context'
import { besideSpot, EDGE } from './besideSpot'
import { Detail } from './Detail'

/** 고른 조각 옆에 뜨는 창. 오른쪽, 왼쪽, 아래, 위 차례로 조각을 가리지 않는 자리를 찾는다. */
export function BesideDetail() {
  const { selected, linking, plan } = usePlan()
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const place = (): void => {
      const box = panel.current
      const target = selected && document.querySelector(`.board [data-piece="${CSS.escape(selected)}"]`)
      if (!box) return
      box.hidden = !target
      if (!target) return
      const at = target.getBoundingClientRect()
      const top = document.querySelector('.board')?.getBoundingClientRect().top ?? 0
      const { left, top: y } = besideSpot(at, { width: box.offsetWidth, height: box.offsetHeight }, { top: top + EDGE, width: innerWidth, height: innerHeight })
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
  }, [selected, linking, plan])

  if (!selected || linking) return null
  return <aside ref={panel} className="beside" onClick={(event) => event.stopPropagation()}><Detail /></aside>
}
