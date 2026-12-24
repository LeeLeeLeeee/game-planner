const EDGE_PX = 48
const MAX_STEP_PX = 14
/** 가장자리에서 멀어졌다가 이만큼 되돌아와야 굴린다. */
const BACK_PX = 8

/** 포인터에서 칸의 네 가장자리까지의 거리(px). */
interface Edges { left: number; right: number; top: number; bottom: number }

/**
 * 끄는 동안 포인터가 스크롤되는 칸의 가장자리로 가면 그쪽으로 굴린다. 굴릴 때마다 `onScroll`을 부른다.
 * 밖에서 들어오거나 가장자리에 있던 것을 집어 안으로 가는 동안에는 굴리지 않는다. 보고 가던 자리가 밀려나기 때문이다.
 */
export function edgeScroll(onScroll: () => void): { at: (x: number, y: number) => void; stop: () => void } {
  let spot: { x: number; y: number } | null = null
  /** 포인터가 든 칸마다, 들어온 뒤로 각 가장자리에서 가장 멀어진 거리. 칸에서 나가면 잊는다. */
  let farthest = new Map<Element, Edges>()
  let frame = 0
  const tick = (): void => {
    if (spot && scrollAt(spot.x, spot.y, farthest)) onScroll()
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return {
    at: (x, y) => {
      spot = { x, y }
      farthest = new Map(scrollersAt(x, y).map((box) => {
        const now = edgesOf(box, x, y)
        const far = farthest.get(box) ?? now
        return [box, { left: Math.max(far.left, now.left), right: Math.max(far.right, now.right), top: Math.max(far.top, now.top), bottom: Math.max(far.bottom, now.bottom) }]
      }))
    },
    stop: () => cancelAnimationFrame(frame)
  }
}

/** 이 자리에 있는 스크롤되는 칸들. 안쪽부터. */
function scrollersAt(x: number, y: number): Element[] {
  const found: Element[] = []
  for (let box = document.elementFromPoint(x, y); box; box = box.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(box)
    if (overflowX === 'auto' || overflowY === 'auto') found.push(box)
  }
  return found
}

function edgesOf(box: Element, x: number, y: number): Edges {
  const { left, right, top, bottom } = box.getBoundingClientRect()
  return { left: x - left, right: right - x, top: y - top, bottom: bottom - y }
}

function scrollAt(x: number, y: number, farthest: ReadonlyMap<Element, Edges>): boolean {
  for (const box of scrollersAt(x, y)) {
    const far = farthest.get(box)
    if (!far) continue
    const now = edgesOf(box, x, y)
    const { overflowX, overflowY } = getComputedStyle(box)
    const dx = overflowX === 'auto' ? step(now.left, now.right, far.left, far.right) : 0
    const dy = overflowY === 'auto' ? step(now.top, now.bottom, far.top, far.bottom) : 0
    if (!dx && !dy) continue
    const { scrollLeft, scrollTop } = box
    box.scrollBy(dx, dy)
    if (box.scrollLeft !== scrollLeft || box.scrollTop !== scrollTop) return true
  }
  return false
}

/** 가까운 쪽으로 되돌아왔을 때만, 가장자리에 가까울수록 빠르게. */
function step(start: number, end: number, farStart: number, farEnd: number): number {
  if (start + end < EDGE_PX * 3) return 0
  if (start < end) return farStart - start < BACK_PX ? 0 : -speed(start)
  return farEnd - end < BACK_PX ? 0 : speed(end)
}

const speed = (near: number): number => (near >= EDGE_PX ? 0 : Math.ceil(((EDGE_PX - Math.max(0, near)) / EDGE_PX) * MAX_STEP_PX))
