// 재미의 고리가 놓이는 자리. 모두 백분율이라 판의 크기에 따라 함께 늘어난다.

export interface Ring {
  rx: number
  ry: number
  /** 하는 일, 얻는 것, 달라지는 것이 놓이는 각도. */
  angles: readonly [number, number, number]
}

const LOOP_RINGS: readonly Ring[] = [
  { rx: 19, ry: 21, angles: [-90, 28, 152] },
  { rx: 32.5, ry: 34.5, angles: [-32, 90, 212] },
  { rx: 46.5, ry: 47, angles: [-90, 33, 147] }
]
const ARC_RINGS: readonly Ring[] = [
  { rx: 16.5, ry: 17, angles: [-34, 90, 214] },
  { rx: 34, ry: 31, angles: [-90, 27, 153] }
]
/** 처음에서 끝으로 가는 길: 왼쪽 아래에서 위를 지나 오른쪽 아래로. */
export const WAY = { rx: 47, ry: 57, from: 197, to: 343 }

export const ringsFor = (center: 'loop' | 'arc'): readonly Ring[] => (center === 'arc' ? ARC_RINGS : LOOP_RINGS)
export const centerY = (center: 'loop' | 'arc'): number => (center === 'arc' ? 64 : 50)

export function pointOn(ring: { rx: number; ry: number }, cy: number, degrees: number): { x: number; y: number } {
  const angle = (degrees * Math.PI) / 180
  return { x: 50 + ring.rx * Math.cos(angle), y: cy + ring.ry * Math.sin(angle) }
}

/** 고리를 따라 도는 화살표의 자리와 기울기. `aspect`는 판의 높이 ÷ 너비. */
export function arrowOn(ring: { rx: number; ry: number }, cy: number, degrees: number, aspect: number): { x: number; y: number; turn: number } {
  const angle = (degrees * Math.PI) / 180
  const turn = (Math.atan2(Math.cos(angle) * ring.ry * aspect, -Math.sin(angle) * ring.rx) * 180) / Math.PI
  return { ...pointOn(ring, cy, degrees), turn }
}

/** 길 위에 장면을 고르게 놓는다. */
export const wayAngle = (index: number, count: number): number =>
  WAY.from + (WAY.to - WAY.from) * (count < 2 ? 0.5 : index / (count - 1))
