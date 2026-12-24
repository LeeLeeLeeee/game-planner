const EDGE_PX = 48
const MAX_STEP_PX = 14

/** 끄는 동안 포인터가 스크롤되는 칸의 가장자리에 있으면 그쪽으로 굴린다. 굴릴 때마다 `onScroll`을 부른다. */
export function edgeScroll(onScroll: () => void): { at: (x: number, y: number) => void; stop: () => void } {
  let spot: { x: number; y: number } | null = null
  let frame = 0
  const tick = (): void => {
    if (spot && scrollAt(spot.x, spot.y)) onScroll()
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return {
    at: (x, y) => {
      spot = { x, y }
    },
    stop: () => cancelAnimationFrame(frame)
  }
}

function scrollAt(x: number, y: number): boolean {
  for (let box = document.elementFromPoint(x, y); box; box = box.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(box)
    const at = box.getBoundingClientRect()
    const dx = overflowX === 'auto' ? step(x, at.left, at.right) : 0
    const dy = overflowY === 'auto' ? step(y, at.top, at.bottom) : 0
    if (!dx && !dy) continue
    const { scrollLeft, scrollTop } = box
    box.scrollBy(dx, dy)
    if (box.scrollLeft !== scrollLeft || box.scrollTop !== scrollTop) return true
  }
  return false
}

/** 가장자리에 가까울수록 빠르게. */
function step(at: number, from: number, to: number): number {
  if (to - from < EDGE_PX * 3) return 0
  const near = Math.min(at - from, to - at)
  if (near >= EDGE_PX) return 0
  const size = Math.ceil(((EDGE_PX - Math.max(0, near)) / EDGE_PX) * MAX_STEP_PX)
  return at - from < to - at ? -size : size
}
