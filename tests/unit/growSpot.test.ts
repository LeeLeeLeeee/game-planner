import { expect, test } from 'vitest'
import { growSpot, pushAway, type Rect } from '../../src/renderer/level/growSpot'

const room = { width: 900, height: 460 }
const size = { width: 300, height: 260 }
const card = (left: number, top: number): Rect => ({ left, top, width: 110, height: 100 })
const hits = (a: Rect, b: Rect): boolean => a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top

test('둘레가 비었으면 고른 카드 위에서 그대로 커진다', () => {
  const own = card(400, 180)
  const { at } = growSpot(own, [], room, size)
  expect(at).toMatchObject(size)
  expect(Math.abs(at.left + at.width / 2 - 455)).toBeLessThan(12)
})

test('이웃 카드를 가리지 않고, 판 밖으로 나가지 않는다', () => {
  const others = [card(180, 110), card(330, 250), card(460, 100), card(620, 220), card(740, 90), card(770, 270)]
  const { at, covered } = growSpot(card(20, 230), others, room, { width: 300, height: 220 })
  expect(covered).toBe(0)
  expect(others.some((other) => hits(at, other))).toBe(false)
  expect(at.left).toBeGreaterThanOrEqual(0)
  expect(at.top + at.height).toBeLessThanOrEqual(room.height)
})

test('빈 곳이 없으면 가린다고 알린다', () => {
  const others = [0, 1, 2, 3, 4, 5, 6].map((i) => card(i * 120, 110))
  expect(growSpot(card(300, 0), others, { width: 840, height: 330 }, size).covered).toBeGreaterThan(0)
})

test('제자리에서 커지면 덮이는 이웃만 비키고, 서로 겹치지 않는다', () => {
  const others = [{ id: 'far', ...card(700, 300) }, { id: 'a', ...card(420, 200) }, { id: 'b', ...card(420, 310) }]
  const grown = { left: 250, top: 180, width: 300, height: 200 }
  const placed = pushAway(grown, others, room)
  expect(placed.get('far')).toEqual(card(700, 300))
  const all = [grown, ...placed.values()]
  expect(all.some((one, i) => all.slice(i + 1).some((other) => hits(one, other)))).toBe(false)
  expect(placed.get('a')?.top).toBeLessThan(330)
})

test('판이 꽉 찼으면 비킨 카드를 아래에 놓는다', () => {
  const others = [0, 1, 2, 3].map((i) => ({ id: String(i), ...card(i * 112, 10) }))
  const grown = { left: 8, top: 8, width: 430, height: 100 }
  const placed = [...pushAway(grown, others, { width: 450, height: 130 }).values()]
  expect(placed.some((one) => hits(one, grown))).toBe(false)
  expect(Math.max(...placed.map((one) => one.top))).toBeGreaterThan(108)
})
