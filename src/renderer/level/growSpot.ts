// 고른 카드가 커질 자리. 이웃 카드를 가리면 끌 수 없으므로 빈 곳을 찾거나 이웃을 비킨다.

export interface Rect { left: number; top: number; width: number; height: number }
interface Room { width: number; height: number }

const EDGE = 8
const STEP = 12

const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top))

/** `own`에서 가장 가까우면서 `others`를 가리지 않는 자리. 빈 곳이 없으면 가장 덜 가리는 자리이고 `covered`가 0보다 크다. */
export function growSpot(own: Rect, others: Rect[], room: Room, size: Room): { at: Rect; covered: number } {
  const width = Math.min(size.width, room.width - EDGE * 2)
  const height = Math.min(size.height, room.height - EDGE * 2)
  let best = { at: { left: EDGE, top: EDGE, width, height }, covered: Infinity, far: Infinity }
  for (let left = EDGE; left <= room.width - width - EDGE; left += STEP) {
    for (let top = EDGE; top <= room.height - height - EDGE; top += STEP) {
      const at = { left, top, width, height }
      const covered = others.reduce((sum, other) => sum + overlap(at, other), 0)
      const far = Math.hypot(left + width / 2 - own.left - own.width / 2, top + height / 2 - own.top - own.height / 2)
      if (covered < best.covered || (covered === best.covered && far < best.far)) best = { at, covered, far }
    }
  }
  return { at: best.at, covered: best.covered }
}

/** 밀려난 카드와 다른 카드 사이에 남길 틈(px). */
const GAP = 14

/** 커진 카드가 덮는 이웃을 가장 가까운 빈 곳으로 비킨 자리들. 덮이지 않는 이웃은 그대로 둔다. */
export function pushAway(grown: Rect, others: (Rect & { id: string })[], room: Room): Map<string, Rect> {
  const wide = ({ left, top, width, height }: Rect): Rect => ({ left: left - GAP, top: top - GAP, width: width + GAP * 2, height: height + GAP * 2 })
  const hit = others.filter((one) => overlap(wide(grown), one) > 0)
  const placed = new Map<string, Rect>(others.filter((one) => !hit.includes(one)).map(({ id, ...at }) => [id, at]))
  for (const { id, ...own } of hit) {
    const taken = [grown, ...placed.values()].map(wide)
    const inside = growSpot(own, taken, room, own)
    // 판이 꽉 찼으면 아래로 넓혀서 놓는다.
    placed.set(id, inside.covered ? growSpot(own, taken, { width: room.width, height: room.height + grown.height + own.height * hit.length + GAP * 4 }, own).at : inside.at)
  }
  return placed
}
