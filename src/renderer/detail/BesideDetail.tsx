import { useLayoutEffect, useRef } from 'react'
import { useAi } from '../ai/context'
import { usePlan } from '../plan/context'
import { besideSpot, EDGE } from './besideSpot'
import { Detail } from './Detail'

/** 고른 조각 옆에 뜨는 창. 오른쪽, 왼쪽, 아래, 위 차례로 조각을 가리지 않는 자리를 찾는다. */
export function BesideDetail({ docked = false }: { docked?: boolean } = {}) {
  const { selected, linking, plan } = usePlan()
  const { view } = useAi()
  // 고른 것을 채우는 후보가 열려 있으면 그쪽을 본다.
  const isFilling = view.open === `fill:${selected}`
  const panel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (docked) return
    const place = (): void => {
      const box = panel.current
      const targets = selected ? Array.from(document.querySelectorAll(`.board [data-piece="${CSS.escape(selected)}"], .level [data-flag="${CSS.escape(selected)}"]`)) : []
      if (!box) return
      box.hidden = !targets.length
      if (!targets.length) return
      // 고리의 세 칸은 떨어져 있어서, 나머지 칸을 가리지 않게 고리 전체의 바깥에 뜬다.
      // 장면처럼 두 곳에 나오는 조각은 두 곳을 모두 피한다.
      const spots = targets.map((target) => (target.closest('.rings') ?? target).getBoundingClientRect())
      const at = {
        left: Math.min(...spots.map((one) => one.left)), right: Math.max(...spots.map((one) => one.right)),
        top: Math.min(...spots.map((one) => one.top)), bottom: Math.max(...spots.map((one) => one.bottom))
      }
      // 위쪽 줄은 스크롤해도 붙어 있으므로 언제나 그 아래에서 자리를 찾는다.
      const top = document.querySelector('.lead')?.getBoundingClientRect().bottom ?? 0
      // 후보 띠가 있으면 띠의 위나 아래 가운데 넓은 쪽에 뜬다.
      const dock = document.querySelector('.ai-dock')?.getBoundingClientRect()
      const isBelow = dock && innerHeight - dock.bottom > dock.top - top
      const from = (isBelow ? dock.bottom : top) + EDGE
      const to = dock && !isBelow ? Math.min(dock.top, innerHeight) : innerHeight
      box.style.maxHeight = `${to - from - EDGE}px`
      const { left, top: y, maxHeight } = besideSpot(at, { width: box.offsetWidth, height: box.offsetHeight }, { top: from, width: innerWidth, height: to })
      box.style.maxHeight = `${maxHeight}px`
      box.style.left = `${left}px`
      box.style.top = `${y}px`
    }
    place()
    const board = document.querySelector('.board-scroll, .timeline')
    const fork = document.querySelector('.fork-score')
    // 후보 띠가 길어지거나 짧아지면 판의 높이가 바뀐다.
    const observer = new ResizeObserver(place)
    const inner = document.querySelector('.board')
    if (inner) observer.observe(inner)
    window.addEventListener('resize', place)
    board?.addEventListener('scroll', place)
    fork?.addEventListener('scroll', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      board?.removeEventListener('scroll', place)
      fork?.removeEventListener('scroll', place)
    }
  }, [selected, linking, plan, view, docked])

  if (!selected || linking || isFilling) return null
  return <aside ref={panel} className="beside" onClick={(event) => event.stopPropagation()}><Detail /></aside>
}
