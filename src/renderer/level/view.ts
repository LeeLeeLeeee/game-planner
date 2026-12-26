// 방, 지역, 덩어리를 놓는 판의 크기 맞추기. 저장하는 자리는 판의 좌표이고 화면에서는 모두 보이게 줄인다.

export interface Spot {
  x: number
  y: number
}
export interface View {
  scale: number
  left: number
  top: number
}
export interface Card {
  width: number
  height: number
}

/** 모든 조각이 보이도록 맞춘다. `pad`는 위아래에 남길 자리(px). */
export function fitView(spots: Spot[], card: Card, room: Card, pad = 46): View {
  if (!spots.length || !room.width) return { scale: 1, left: 0, top: 0 }
  const xs = spots.map((spot) => spot.x)
  const ys = spots.map((spot) => spot.y)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const width = Math.max(...xs) + card.width - x0
  const height = Math.max(...ys) + card.height - y0
  const scale = Math.max(0.2, Math.min((room.width - 56) / width, (room.height - pad * 2) / height, 1.2))
  return { scale, left: (room.width - width * scale) / 2 - x0 * scale, top: (room.height - height * scale) / 2 - y0 * scale }
}

/** 두 조각 사이의 빈틈을 잇는 선과 그 가운데. 크기가 다르면 `other`에 b의 크기를 준다. */
export function gapLine(a: Spot, b: Spot, card: Card, other: Card = card): { x1: number; y1: number; x2: number; y2: number; x: number; y: number } {
  const from = { x: a.x + card.width / 2, y: a.y + card.height / 2 }
  const to = { x: b.x + other.width / 2, y: b.y + other.height / 2 }
  const dx = to.x - from.x
  const dy = to.y - from.y
  const edge = (size: Card): number => Math.min(dx ? size.width / 2 / Math.abs(dx) : 0.5, dy ? size.height / 2 / Math.abs(dy) : 0.5, 0.5)
  const at = (part: number): Spot => ({ x: from.x + dx * part, y: from.y + dy * part })
  const start = at(edge(card))
  const end = at(1 - edge(other))
  return { x1: start.x, y1: start.y, x2: end.x, y2: end.y, x: from.x + dx / 2, y: from.y + dy / 2 }
}
