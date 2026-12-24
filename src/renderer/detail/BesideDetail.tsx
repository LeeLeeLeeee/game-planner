import { useLayoutEffect, useRef } from 'react'
import { usePlan } from '../plan/context'
import { Detail } from './Detail'

const GAP = 12
const EDGE = 8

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

interface Size { width: number; height: number }

export function besideSpot(at: { left: number; right: number; top: number; bottom: number }, box: Size, room: Size & { top: number }): { left: number; top: number } {
  const clampX = (x: number): number => Math.max(EDGE, Math.min(x, room.width - box.width - EDGE))
  const clampY = (y: number): number => Math.max(room.top, Math.min(y, room.height - box.height - EDGE))
  const middle = clampY((at.top + at.bottom) / 2 - box.height / 2)
  if (at.right + GAP + box.width + EDGE <= room.width) return { left: at.right + GAP, top: middle }
  if (at.left - GAP - box.width >= EDGE) return { left: at.left - GAP - box.width, top: middle }
  if (at.bottom + GAP + box.height + EDGE <= room.height) return { left: clampX(at.left), top: at.bottom + GAP }
  return { left: clampX(at.left), top: clampY(at.top - GAP - box.height) }
}
