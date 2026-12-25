import { josa } from './korean'
import { active, activePieces, pieceName } from './pieces'
import type { Door, Plan, Shape, Unit } from './plan'

// 레벨의 계산: 겪는 차례, 갈 수 있는 곳, 걸리는 시간.

export const activeUnits = (plan: Plan): Unit[] => active(plan.level.units)

/** 양 끝의 단위가 모두 서랍 밖에 있는 문. 필요한 것이 서랍에 들었으면 그냥 지나가는 문이 된다. */
export function activeDoors(plan: Plan): Door[] {
  const known = activePieces(plan)
  return plan.level.doors
    .filter((door) => known.get(door.a)?.kind === 'unit' && known.get(door.b)?.kind === 'unit')
    .map((door) => (door.need && !known.has(door.need) ? { ...door, need: null } : door))
}

/** 시작하는 단위. 정한 것이 없거나 서랍에 들었으면 첫 단위. */
export function startUnit(plan: Plan): Unit | null {
  const units = activeUnits(plan)
  return units.find((unit) => unit.id === plan.level.start) ?? units[0] ?? null
}

export const seasonIndex = (plan: Plan, unit: Unit): number =>
  Math.max(0, plan.level.seasons.findIndex((season) => season.id === unit.byShape.days?.season))
export const floorOf = (unit: Unit): number => unit.byShape.fork?.floor ?? 0

export interface PlayOrder {
  /** 플레이어가 겪는 차례. */
  order: Unit[]
  /** 영영 못 가는 단위. 이어진 방에서만 나온다. */
  stuck: Unit[]
}

/** 겪는 차례. 보통은 첫째 모양이 정한다. */
export function playOrder(plan: Plan, shape: Shape = plan.level.shapes[0]): PlayOrder {
  if (shape === 'rooms') return roomRoute(plan)
  const units = activeUnits(plan)
  if (shape === 'days') units.sort((a, b) => seasonIndex(plan, a) - seasonIndex(plan, b))
  if (shape === 'fork') units.sort((a, b) => floorOf(a) - floorOf(b))
  return { order: units, stuck: [] }
}

/** 한 판의 시간에서 단위마다 시작하는 분. */
export function startsOf(plan: Plan): Map<string, number> {
  const starts = new Map<string, number>()
  let at = 0
  for (const unit of activeUnits(plan)) {
    starts.set(unit.id, at)
    at += unit.minutes
  }
  return starts
}

/** 갈림길의 층. 빈 층은 없다. */
export function floors(plan: Plan): { floor: number; units: Unit[] }[] {
  const units = activeUnits(plan)
  const numbers = [...new Set(units.map(floorOf))].sort((a, b) => a - b)
  return numbers.map((floor) => ({ floor, units: units.filter((unit) => floorOf(unit) === floor) }))
}

/** 레벨을 모두 지나는 데 걸리는 시간. 갈림길은 층마다 하나만 지나므로 나올 확률로 평균을 낸다. */
export function levelMinutes(plan: Plan): number {
  if (plan.level.shapes[0] !== 'fork') return activeUnits(plan).reduce((sum, unit) => sum + unit.minutes, 0)
  return floors(plan).reduce((sum, { units }) => {
    const weight = units.reduce((all, unit) => all + oddsOf(unit), 0)
    return sum + units.reduce((all, unit) => all + unit.minutes * oddsOf(unit), 0) / weight
  }, 0)
}

export const oddsOf = (unit: Unit): number => unit.byShape.fork?.odds ?? 30

/** 소개에 적은 시간 가운데 레벨과 견줄 것. 한 판에 끝나는 모양은 한 번 하는 시간, 나머지는 끝까지 하는 시간. */
export const saidMinutes = (plan: Plan): number =>
  ['time', 'fork'].includes(plan.level.shapes[0]) ? plan.intro.sessionMinutes : plan.intro.totalMinutes

/** 하루와 계절: 단위를 지난 뒤에 남은 돈. */
export function moneyLeft(plan: Plan): Map<string, number> {
  const left = new Map<string, number>()
  let money = 0
  for (const unit of playOrder(plan, 'days').order) {
    money += (unit.byShape.days?.income ?? 0) - (unit.byShape.days?.spend ?? 0)
    left.set(unit.id, money)
  }
  return left
}

// ── 이어진 방 ──

/** 얻은 것이 `have`뿐일 때 갈 수 있는 단위. */
export function reachableWith(plan: Plan, have: ReadonlySet<string>): Set<string> {
  const start = startUnit(plan)
  if (!start) return new Set()
  return new Set(distances(start.id, openDoors(activeDoors(plan), have)).keys())
}

const openDoors = (doors: Door[], have: ReadonlySet<string>): Door[] => doors.filter((door) => !door.need || have.has(door.need))

/** `from`에서 단위마다 문을 몇 개 지나야 하나. 못 가는 곳은 없다. */
function distances(from: string, doors: Door[]): Map<string, number> {
  const steps = new Map([[from, 0]])
  const queue = [from]
  for (let here = queue.shift(); here !== undefined; here = queue.shift()) {
    for (const door of doors) {
      if (door.a !== here && door.b !== here) continue
      const next = door.a === here ? door.b : door.a
      if (steps.has(next)) continue
      steps.set(next, (steps.get(here) ?? 0) + 1)
      queue.push(next)
    }
  }
  return steps
}

/** 가는 곳마다 얻는 것을 챙기면서 끝까지 갈 수 있는 단위. */
export function reachable(plan: Plan): Set<string> {
  const units = activeUnits(plan)
  const have = new Set<string>()
  for (;;) {
    const seen = reachableWith(plan, have)
    const before = have.size
    for (const unit of units) if (seen.has(unit.id)) unit.gains.forEach((id) => have.add(id))
    if (have.size === before) return seen
  }
}

/** 방을 도는 차례: 지금 갈 수 있는 가장 가까운 곳부터, 큰 고비는 다른 갈 곳이 없을 때. */
function roomRoute(plan: Plan): PlayOrder {
  const units = activeUnits(plan)
  const doors = activeDoors(plan)
  const have = new Set<string>()
  const order: Unit[] = []
  const x = (unit: Unit): number => unit.byShape.rooms?.x ?? 0
  for (let here: Unit | null | undefined = startUnit(plan); here;) {
    order.push(here)
    here.gains.forEach((id) => have.add(id))
    const steps = distances(here.id, openDoors(doors, have))
    const left = units.filter((unit) => steps.has(unit.id) && !order.includes(unit))
    const calm = left.filter((unit) => !unit.boss)
    const far = (unit: Unit): number => steps.get(unit.id) ?? 0
    here = (calm.length ? calm : left).sort((a, b) => far(a) - far(b) || x(a) - x(b))[0]
  }
  return { order, stuck: units.filter((unit) => !order.includes(unit)).sort((a, b) => x(a) - x(b)) }
}

/** 이 방에 영영 못 가는 까닭. 갈 수 있으면 null. */
export function whyStuck(plan: Plan, id: string): string | null {
  const seen = reachable(plan)
  if (seen.has(id)) return null
  const units = new Map(activeUnits(plan).map((unit) => [unit.id, unit]))
  const mine = activeDoors(plan).filter((door) => door.a === id || door.b === id)
  if (!mine.length) return '연결된 문이 없습니다'
  const other = (door: Door): string => (door.a === id ? door.b : door.a)
  const closed = mine.find((door) => door.need && seen.has(other(door)))
  if (!closed?.need) return `앞에 있는 ${josa(units.get(other(mine[0]))?.name || '방', '이', '가')} 막혀 있어 갈 수 없습니다`
  const need = activePieces(plan).get(closed.need)
  const opens = `문을 열려면 ${josa(need ? pieceName(need) : '무언가', '이', '가')} 필요한데`
  const homes = [...units.values()].filter((unit) => unit.gains.includes(closed.need ?? ''))
  if (!homes.length) return `${opens}, 얻을 수 있는 방이 없습니다`
  if (homes.some((unit) => unit.id === id)) return `${opens}, 바로 이 방 안에 있습니다`
  return `${opens}, 그것을 얻는 「${homes[0].name || '방'}」에도 갈 수 없습니다`
}

/** 얻는 것 하나를 다른 단위로 옮긴다. `to`가 null이면 어디서도 얻지 않는다. */
export function moveGain(plan: Plan, gain: string, to: string | null): Plan {
  const units = plan.level.units.map((unit) => {
    const gains = unit.gains.filter((id) => id !== gain)
    if (unit.id === to) return { ...unit, gains: [...gains, gain] }
    return gains.length === unit.gains.length ? unit : { ...unit, gains }
  })
  return { ...plan, level: { ...plan.level, units } }
}

/** 그것을 거기서 얻으면 모든 방에 갈 수 있게 되는 방들. 끄는 동안 놓을 만한 곳을 밝힌다. */
export function goodHomes(plan: Plan, gain: string): Set<string> {
  const units = activeUnits(plan)
  const good = units.filter((unit) => reachable(moveGain(plan, gain, unit.id)).size === units.length)
  return new Set(good.map((unit) => unit.id))
}
