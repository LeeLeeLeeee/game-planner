import { gainPairs, startingDeck } from './gains'
import { josa, minutesText } from './korean'
import { active, activePieces, itemsOf, pieceName } from './pieces'
import type { Door, Item, Plan, Shape, Unit } from './plan'

// 레벨의 계산: 겪는 차례, 갈 수 있는 곳, 걸리는 시간.

export const activeUnits = (plan: Plan): Unit[] => active(plan.level.units)

/** 양 끝의 단위가 모두 서랍 밖에 있는 문. 필요한 것이 서랍에 들었으면 그냥 지나가는 문이 된다. */
export function activeDoors(plan: Plan): Door[] {
  const known = activePieces(plan)
  return plan.level.doors
    .filter((door) => known.get(door.a)?.kind === 'unit' && known.get(door.b)?.kind === 'unit')
    .map((door) => {
      if (!door.need) return door
      // 잠금을 바꾼 뒤 남은 열쇠는 저장한 값만 보존한다.
      if (door.opens === 'switch' || door.opens === 'enemy-clear' || !known.has(door.need)) return { ...door, need: null }
      return door
    })
}

/** 시작하는 단위. 정한 것이 없거나 서랍에 들었으면 첫 단위. */
export function startUnit(plan: Plan): Unit | null {
  const units = activeUnits(plan)
  return units.find((unit) => unit.id === plan.level.start) ?? units[0] ?? null
}

export function seasonalItems(plan: Plan): Item[] {
  const ids = new Set(plan.level.seasons.map((season) => season.id))
  return itemsOf(plan, 'item').filter((item) => item.seasonIds?.some((id) => ids.has(id)))
}

export const seasonIndex = (plan: Plan, unit: Unit): number =>
  Math.max(0, plan.level.seasons.findIndex((season) => season.id === unit.byShape.days?.season))
export const floorOf = (unit: Unit): number => unit.byShape.fork?.floor ?? 0

export interface PlayOrder {
  /** 플레이어가 겪는 차례. */
  order: Unit[]
  /** 영영 못 가는 단위. 이어진 방에서만 나온다. */
  stuck: Unit[]
  /** 시작 방으로 돌아올 수 있는 구역을 벗어나는 첫 방. */
  noReturn: Unit[]
}

/** 겪는 차례. 보통은 첫째 모양이 정한다. */
export function playOrder(plan: Plan, shape: Shape = plan.level.shapes[0]): PlayOrder {
  if (shape === 'rooms') return roomRoute(plan)
  const units = activeUnits(plan)
  if (shape === 'days') units.sort((a, b) => seasonIndex(plan, a) - seasonIndex(plan, b))
  if (shape === 'fork') units.sort((a, b) => floorOf(a) - floorOf(b))
  return { order: units, stuck: [], noReturn: [] }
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

export function levelTimeText(plan: Plan, minutes = levelMinutes(plan)): string {
  const estimate = plan.level.shapes[0] === 'fork' && floors(plan).some(({ units }) => units.some((unit) => unit.minutes !== units[0].minutes))
  return estimate ? `약 ${minutesText(Math.round(minutes * 60) / 60)}` : minutesText(minutes)
}

export const oddsOf = (unit: Unit): number => unit.byShape.fork?.odds ?? 30

export function forkPercentages(units: Unit[]): string[] {
  const sum = units.reduce((total, unit) => total + oddsOf(unit), 0)
  return units.map((unit) => `${Math.round(100 * (oddsOf(unit) / sum))}%`)
}

/** 레벨 화면과 같은 층 번호와 확률로 기획서와 AI 요약의 갈래를 묶는다. */
export function forkText(plan: Plan, describe: (unit: Unit, title: string, branch: boolean) => string, heading: string): string[] {
  return floors(plan).flatMap(({ units }, i) => {
    const name = (unit: Unit) => unit.name || '이름 없음'
    const floor = `${i + 1}층: `
    if (units.length === 1) return [describe(units[0], floor + name(units[0]), false)]
    const odds = forkPercentages(units)
    const title = `${floor}${units.map(name).join(' 또는 ')} 중 하나(${odds.join(', ')})`
    return [heading + title, ...units.map((unit) => describe(unit, name(unit), true))]
  })
}

// 지역은 전체 분량을 정하기 전까지 한 판을 기준으로 삼는다.
export const compareSession = (plan: Plan, shape = plan.level.shapes[0]): boolean =>
  shape === 'time' || shape === 'fork' || (shape === 'regions' && !plan.intro.totalMinutes)

export const saidMinutes = (plan: Plan, shape = plan.level.shapes[0]): number =>
  compareSession(plan, shape) ? plan.intro.sessionMinutes : plan.intro.totalMinutes

/** 하루와 계절: 단위를 지난 뒤에 남은 돈. */
export function moneyLeft(plan: Plan): Map<string, number> {
  const left = new Map<string, number>()
  let money = plan.level.startingMoney ?? 0
  for (const unit of playOrder(plan, 'days').order) {
    money += (unit.byShape.days?.income ?? 0) - (unit.byShape.days?.spend ?? 0)
    left.set(unit.id, money)
  }
  return left
}

// ── 이어진 방 ──

/** 열쇠는 a → b에만 필요하고, 능력은 양쪽에 필요하다. */
function roomPaths(plan: Plan) {
  const pieces = activePieces(plan)
  const { idOf } = gainPairs(plan, pieces)
  const deck = startingDeck(plan)
  const edges = new Map<string, { to: string; need: string | null }[]>()
  const add = (from: string, to: string, need: string | null): void => {
    const row = edges.get(from) ?? []
    row.push({ to, need })
    edges.set(from, row)
  }
  for (const { a, b, need, opens } of activeDoors(plan)) {
    const key = need && !deck.has(idOf(need)) ? idOf(need) : null
    add(a, b, key)
    add(b, a, opens ? null : key)
  }
  const paths = (have: ReadonlySet<string>): Map<string, string[]> => {
    const next = new Map<string, string[]>()
    for (const [from, row] of edges) {
      const open = row.filter(({ need }) => !need || have.has(need)).map(({ to }) => to)
      if (open.length) next.set(from, open)
    }
    return next
  }
  return { paths, idOf, edges }
}

/** 얻은 것이 `have`뿐일 때 갈 수 있는 단위. */
export function reachableWith(plan: Plan, have: ReadonlySet<string>): Set<string> {
  const start = startUnit(plan)
  if (!start) return new Set()
  const { paths, idOf } = roomPaths(plan)
  return new Set(distances(start.id, paths(new Set([...have].map(idOf)))).keys())
}

/** `from`에서 단위마다 문을 몇 개 지나야 하나. 못 가는 곳은 없다. */
function distances(from: string, paths: Map<string, string[]>): Map<string, number> {
  const steps = new Map([[from, 0]])
  const queue = [from]
  for (let here = queue.shift(); here !== undefined; here = queue.shift()) {
    for (const next of paths.get(here) ?? []) {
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
  const { paths, idOf } = roomPaths(plan)
  const start = startUnit(plan)
  if (!start) return { order: [], stuck: [], noReturn: [] }
  const have = new Set<string>()
  const order: Unit[] = []
  const x = (unit: Unit): number => unit.byShape.rooms?.x ?? 0
  for (let here: Unit | undefined = start; here;) {
    order.push(here)
    here.gains.forEach((id) => have.add(idOf(id)))
    const open = paths(have)
    let steps = distances(here.id, open)
    const rest = units.filter((unit) => !order.includes(unit))
    // 돌아갈 수 없는 끝에 닿아도 시작 방에서 갈 수 있는 다른 갈래는 남는다.
    if (rest.length && !rest.some((unit) => steps.has(unit.id))) steps = distances(start.id, open)
    const left = rest.filter((unit) => steps.has(unit.id))
    const far = (unit: Unit): number => steps.get(unit.id) ?? 0
    left.sort((a, b) => Number(a.boss) - Number(b.boss) || far(a) - far(b) || x(a) - x(b))
    // 다른 갈래에서 열쇠를 먼저 챙길 수 있다면, 돌아오는 쪽이 잠긴 방은 미룬다.
    here = left.find((unit) => {
      const after = unit.gains.length ? paths(new Set([...have, ...unit.gains.map(idOf)])) : open
      return distances(unit.id, after).has(start.id)
    }) ?? left[0]
  }
  const final = paths(have)
  const safe = order.filter((unit) => distances(unit.id, final).has(start.id))
  const exits = new Set(safe.flatMap((unit) => final.get(unit.id) ?? []))
  const noReturn = order.filter((unit) => exits.has(unit.id) && !safe.includes(unit))
  return { order, noReturn, stuck: units.filter((unit) => !order.includes(unit)).sort((a, b) => x(a) - x(b)) }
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
  const { idOf } = gainPairs(plan)
  const key = idOf(closed.need)
  const homes = [...units.values()].filter((unit) => unit.gains.some((id) => idOf(id) === key))
  if (!homes.length) return `${opens}, 얻을 수 있는 방이 없습니다`
  if (homes.some((unit) => unit.id === id)) return `${opens}, 바로 이 방 안에 있습니다`
  return `${opens}, 그것을 얻는 「${homes[0].name || '방'}」에도 갈 수 없습니다`
}

/** 각 층에서 얻지 못하는 갈래만 남긴다. 한 길은 각 줄의 첫 방을 이으면 된다. */
export function missedForks(forks: Unit[][], gives: (unit: Unit) => boolean): Unit[][] {
  return forks.map((fork) => fork.filter((unit) => !gives(unit)))
}

/** 돌아올 수 있는 방도 첫 방문까지만 본다. 열쇠를 어디서 챙길지 추측해서 문을 열지 않는다. */
export function roomBypass(plan: Plan) {
  const first = startUnit(plan)
  if (!first) return
  const start = first.id
  const { edges, idOf } = roomPaths(plan)
  // 시작 방에서는 두 방향, 그 뒤에는 들어온 문을 빼고도 두 방향이 있어야 갈림길이다.
  if (![...edges].some(([id, row]) => new Set(row.map(({ to }) => to)).size >= (id === start ? 2 : 3))) return
  const units = new Map(activeUnits(plan).map((unit) => [unit.id, unit]))

  function search(avoid: ReadonlySet<string>) {
    const parent = new Map<string, string>()
    if (avoid.has(start)) return parent
    parent.set(start, '')
    const carried = new Map<string, Set<string>>()
    for (const here of parent.keys()) {
      const have = carried.get(here) ?? new Set<string>()
      const gains = units.get(here)!.gains
      const after = gains.length ? new Set([...have, ...gains.map(idOf)]) : have
      for (const { to, need } of edges.get(here) ?? []) {
        if (avoid.has(to) || parent.has(to) || (need && !after.has(need))) continue
        parent.set(to, here)
        carried.set(to, after)
      }
    }
    return parent
  }

  return (plants: Set<string>, target: string): Unit[] => {
    const parent = search(plants)
    if (!parent.has(target)) return []
    // 한 줄로 이어진 방에서 목표 뒤에만 복선이 있으면 갈림길이 아니다.
    const before = search(new Set([target]))
    if (![...plants].some((id) => before.has(id))) return []
    const route: Unit[] = []
    for (let id = target; id; id = parent.get(id)!) route.push(units.get(id)!)
    return route.reverse()
  }
}

/** 층을 마칠 때 모든 갈래에서 얻은 것만 다음 층으로 넘긴다. */
export function visitGains(rows: Unit[][], idOf: (id: string) => string,
  visit: (unit: Unit, here: ReadonlySet<string>, have: ReadonlySet<string>) => void) {
  visitElements(rows, (unit) => unit.gains.map(idOf), visit)
}

/** 한 층을 모두 살핀 뒤에만 모든 길의 공통 요소와 한 번이라도 나온 요소를 갱신한다. */
export function visitElements(rows: Unit[][], elements: (unit: Unit) => string[],
  visit: (unit: Unit, here: ReadonlySet<string>, have: ReadonlySet<string>, seen: ReadonlySet<string>) => void) {
  const have = new Set<string>()
  const seen = new Set<string>()
  for (const row of rows) {
    const gains = row.map((unit) => new Set(elements(unit)))
    row.forEach((unit, i) => visit(unit, gains[i], have, seen))
    for (const set of gains) set.forEach((id) => seen.add(id))
    for (const id of gains[0]) {
      if (gains.every((set) => set.has(id))) have.add(id)
    }
  }
}

/** 옛 기획에 짝이 여러 번 적혔어도 겪는 차례에서 맨 먼저 얻은 곳에만 보인다. */
export function firstGains(plan: Plan, { twins, idOf } = gainPairs(plan)): (unit: Unit) => string[] {
  if (plan.level.shapes[0] === 'fork') {
    const first = new Map<string, string[]>()
    visitGains(floors(plan).map(({ units }) => units), idOf, (unit, here, have) => {
      first.set(unit.id, [...here].filter((id) => !twins.has(id) || !have.has(id)))
    })
    return (unit) => first.get(unit.id) ?? []
  }
  if (!twins.size) return (unit) => unit.gains
  const paired = activeUnits(plan).flatMap((unit) => unit.gains).filter((id) => twins.has(id)).map(idOf)
  if (new Set(paired).size === paired.length) return (unit) => unit.gains.map(idOf)

  const { order, stuck } = playOrder(plan)
  const first = new Map<string, string>()
  for (const unit of [...order, ...stuck]) {
    for (const id of unit.gains.map(idOf)) {
      if (twins.has(id) && !first.has(id)) first.set(id, unit.id)
    }
  }
  return (unit) => [...new Set(unit.gains.map(idOf))].filter((id) => !first.has(id) || first.get(id) === unit.id)
}

interface StageElements {
  gainLabel: string
  gains: string[]
  needs: string[]
  fresh: string[]
  learned: { label: string; ids: string[] }[]
}

/** 필수 도구는 앞에서 얻었을 때만 배운 요소다. 필요하다고 적는 것만으로는 배우지 않는다. */
export function stageElements(plan: Plan, pieces = activePieces(plan)) {
  const pairs = gainPairs(plan, pieces)
  const deck = startingDeck(plan)
  const gainsOf = firstGains(plan, pairs)
  const { order, stuck } = playOrder(plan)
  const fork = plan.level.shapes[0] === 'fork'
  const rows = fork ? floors(plan).map(({ units }) => units) : order.map((unit) => [unit])
  const stages = new Map<Unit, StageElements>()
  const elements = (unit: Unit) => [...gainsOf(unit), ...unit.foes].filter((id) => pieces.has(id))
  const record = (unit: Unit, here: ReadonlySet<string>, have: ReadonlySet<string>, seen: ReadonlySet<string>) => {
    const needs = [...new Set(unit.needs.map(pairs.idOf))]
    const gains = gainsOf(unit)
    const gainLabel = gains.some((id) => deck.has(id)) ? '얻는 것' : '처음 얻는 것'
    const used = [...new Set([...here, ...needs])]
    const other = used.filter((id) => !deck.has(id))
    const learned = [
      { label: '처음부터 가진 카드', ids: used.filter((id) => deck.has(id)) },
      { label: fork ? '모든 길에서 배운 요소' : '앞에서 배운 요소', ids: other.filter((id) => have.has(id)) },
      { label: '일부 길에서만 배운 요소', ids: other.filter((id) => seen.has(id) && !have.has(id)) }
    ].filter(({ ids }) => ids.length)
    const fresh = [...here].filter((id) => !deck.has(id) && !seen.has(id))
    stages.set(unit, { gainLabel, gains, needs, fresh, learned })
  }
  visitElements(rows, elements, record)
  if (stuck.length) visitElements([stuck], elements, record)
  return { order, stuck, elementsOf: (unit: Unit) => stages.get(unit)! }
}

/** 얻는 것 하나를 다른 단위로 옮긴다. `to`가 null이면 어디서도 얻지 않는다. */
export function moveGain(plan: Plan, gain: string, to: string | null): Plan {
  const { idOf } = gainPairs(plan)
  const target = idOf(gain)
  const units = plan.level.units.map((unit) => {
    const gains = unit.gains.filter((id) => idOf(id) !== target)
    if (unit.id === to) return { ...unit, gains: [...gains, target] }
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
