// 고른 조각 옆에 뜨는 창의 자리.

const GAP = 12
/** 창 가장자리에서 띄우는 틈 */
export const EDGE = 8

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
