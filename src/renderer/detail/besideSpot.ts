// 고른 조각 옆에 뜨는 창의 자리.

const GAP = 12
/** 창 가장자리에서 띄우는 틈 */
export const EDGE = 8

export interface Spot {
  left: number
  top: number
  /** 조각을 가리지 않으려면 이 높이를 넘지 않아야 한다. 넘는 내용은 창 안에서 스크롤한다. */
  maxHeight: number
}
interface Size { width: number; height: number }

export function besideSpot(at: { left: number; right: number; top: number; bottom: number }, box: Size, room: Size & { top: number }): Spot {
  const clampX = (x: number): number => Math.max(EDGE, Math.min(x, room.width - box.width - EDGE))
  const clampY = (y: number): number => Math.max(room.top, Math.min(y, room.height - box.height - EDGE))
  const middle = clampY((at.top + at.bottom) / 2 - box.height / 2)
  const maxHeight = room.height - EDGE - room.top
  if (at.right + GAP + box.width + EDGE <= room.width) return { left: at.right + GAP, top: middle, maxHeight }
  if (at.left - GAP - box.width >= EDGE) return { left: at.left - GAP - box.width, top: middle, maxHeight }
  // 옆에 자리가 없으면 아래나 위. 둘 다 모자라면 넓은 쪽에 높이를 줄여 놓는다.
  const below = room.height - EDGE - at.bottom - GAP
  const above = at.top - GAP - room.top
  if (box.height <= below || below >= above) return { left: clampX(at.left), top: at.bottom + GAP, maxHeight: below }
  return { left: clampX(at.left), top: at.top - GAP - Math.min(box.height, above), maxHeight: above }
}
