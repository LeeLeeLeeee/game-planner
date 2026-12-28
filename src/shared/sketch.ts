import type { RoomSketch } from './game'
import type { Block, Unit } from './plan'

// 방 스케치: 96×54 칸에 놓은 네모들. 게임 화면 하나에 해당한다.

export const SKETCH = { width: 96, height: 54 } as const
export const OVERHEAD_SKETCH_USE = '도형마다 ‘막힌 바닥’과 ‘장식’ 중 하나를 고릅니다'

/** 이어진 방을 처음 늘어놓을 때 앱이 넣는 바닥과 발판. */
export const starterBlocks = (i: number): Block[] => [[0, 44, 96, 10], [12 + ((i * 17) % 48), 28, 26, 3]]

/** 앱이 넣은 그림 그대로인지. 사람이 그린 적이 없으므로 게임에 보내지 않는다. */
function isStarter(blocks: Block[]): boolean {
  const [floor, step] = blocks
  if (blocks.length !== 2 || String(floor) !== '0,44,96,10') return false
  return step[0] >= 12 && step[0] < 60 && String(step.slice(1)) === '28,26,3'
}

/** 사람이나 AI 에이전트가 그린 도형. 앱이 넣은 그림뿐이면 빈 목록이다. */
export function drawnBlocks({ sketch, byShape }: Unit): Block[] {
  if (sketch) return sketch
  const blocks = byShape.rooms?.blocks ?? []
  return isStarter(blocks) ? [] : blocks
}

const within = (value: number, max: number): number => Math.max(0, Math.min(max, Math.round(value)))

/** 칸에 맞추고 밖으로 나간 데를 잘라 낸다. 남는 것이 없으면 null. */
export function fitBlock([x, y, width, height]: Block): Block | null {
  const [left, top] = [within(x, SKETCH.width), within(y, SKETCH.height)]
  const [right, bottom] = [within(x + width, SKETCH.width), within(y + height, SKETCH.height)]
  return right > left && bottom > top ? [left, top, right - left, bottom - top] : null
}

export function sketchOf(unit: Unit): RoomSketch | undefined {
  const blocks = drawnBlocks(unit).flatMap((block) => { const fit = fitBlock(block); return fit ? [fit] : [] })
  return blocks.length ? { size: [SKETCH.width, SKETCH.height], blocks } : undefined
}

/** 누른 칸에서 놓은 칸까지의 네모. 두 칸을 모두 덮는다. */
export function blockBetween(from: Spot, to: Spot): Block {
  const [left, top] = [Math.min(from.x, to.x), Math.min(from.y, to.y)]
  return [left, top, Math.max(from.x, to.x) - left + 1, Math.max(from.y, to.y) - top + 1]
}

/** 크기를 지키며 옮긴다. 가장자리에서 멈춘다. */
export const moveBlock = ([x, y, width, height]: Block, dx: number, dy: number): Block =>
  [within(x + dx, SKETCH.width - width), within(y + dy, SKETCH.height - height), width, height]

/** 오른쪽 아래를 끌어 크기를 바꾼다. */
export const resizeBlock = ([x, y, width, height]: Block, dx: number, dy: number): Block =>
  [x, y, Math.max(1, within(width + dx, SKETCH.width - x)), Math.max(1, within(height + dy, SKETCH.height - y))]

export interface Spot { x: number; y: number }
