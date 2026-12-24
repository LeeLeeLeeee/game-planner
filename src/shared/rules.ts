import { newId } from './id'
import { minutesText } from './korean'
import { playOrder } from './level'
import { joins } from './links'
import { active, activePieces, pieceName, type PieceRef } from './pieces'
import type { Link, Plan, System, Unit } from './plan'

// 규칙과 성장 화면: 무엇이 들고 나는지, 무엇이 언제 열리는지.

// ── 판의 자리 ──

const COLUMNS = [14, 38, 62, 86]
const ROWS = [18, 50, 82]

/** 새 규칙을 놓을 빈자리(백분율). 판이 다 찼으면 조금씩 비켜 놓는다. */
export function freeRuleSpot(systems: Pick<System, 'x' | 'y'>[]): { x: number; y: number } {
  const spots = ROWS.flatMap((y) => COLUMNS.map((x) => ({ x, y })))
  const free = spots.find((spot) => systems.every((one) => Math.abs(one.x - spot.x) >= 22 || Math.abs(one.y - spot.y) >= 24))
  return free ?? { x: 20 + ((systems.length * 23) % 60), y: 20 + ((systems.length * 31) % 60) }
}

// ── 들고 남 ──

/** `from`에서 `to`로 가는 것을 잇는다. 반대로 가는 것이 이미 있으면 양쪽으로 가는 하나가 된다. */
export function addFlow(plan: Plan, from: string, to: string): Plan {
  if (from === to) return plan
  const old = plan.links.find((link) => joins(link, from, to))
  if (!old) return { ...plan, links: [...plan.links, { id: newId('link'), a: from, b: to, note: '', flow: 'to' }] }
  if (old.flow === 'both' || (old.flow && old.a === from)) return plan
  return changeLink(plan, old.id, old.flow ? { flow: 'both' } : { a: from, b: to, flow: 'to' })
}

/** 화살표를 뒤집는다. 양쪽이면 한쪽으로, 그냥 이은 것이면 화살표로 바꾼다. */
export function turnFlow(plan: Plan, id: string): Plan {
  const link = plan.links.find((one) => one.id === id)
  if (!link) return plan
  return changeLink(plan, id, link.flow === 'to' ? { a: link.b, b: link.a } : { flow: 'to' })
}

export const changeLink = (plan: Plan, id: string, values: Partial<Link>): Plan =>
  ({ ...plan, links: plan.links.map((link) => (link.id === id ? { ...link, ...values } : link)) })

/** 이 조각으로 들어오는 것과 여기서 나가는 것. 서랍에 든 것은 빼고 센다. */
export function flowsOf(plan: Plan, id: string, pieces: Map<string, PieceRef> = activePieces(plan)): { in: PieceRef[]; out: PieceRef[] } {
  const found: { in: PieceRef[]; out: PieceRef[] } = { in: [], out: [] }
  for (const { a, b, flow } of plan.links) {
    const other = pieces.get(a === id ? b : a)
    if (!flow || !other || (a !== id && b !== id)) continue
    if (b === id || flow === 'both') found.in.push(other)
    if (a === id || flow === 'both') found.out.push(other)
  }
  return found
}

/** 들어오기만 하거나 나가기만 하는 자원인지. 아직 아무것도 안 이었으면 null. */
export function oneSided(plan: Plan, system: System): 'in' | 'out' | null {
  if (system.kind !== 'resource') return null
  const flows = flowsOf(plan, system.id)
  if (flows.in.length && !flows.out.length) return 'in'
  return flows.out.length && !flows.in.length ? 'out' : null
}

/** 규칙에 이을 수 있는 규칙 밖의 것. */
export function flowTray(plan: Plan): { key: string; name: string; refs: PieceRef[] }[] {
  const all = [...activePieces(plan).values()].filter((ref) => pieceName(ref) !== '이름 없음')
  const of = (key: string, name: string, isIn: (ref: PieceRef) => boolean): { key: string; name: string; refs: PieceRef[] } => ({ key, name, refs: all.filter(isIn) })
  return [
    of('action', '행동', (ref) => ref.kind === 'action'),
    ...plan.sets.map((set) => of(set.id, set.name, (ref) => ref.set?.id === set.id)),
    of('unit', plan.words.unit, (ref) => ref.kind === 'unit')
  ].filter((group) => group.refs.length)
}

// ── 성장의 줄 ──

export interface GrowthColumn {
  unit: Unit
  /** 언제쯤 오나. 갈림길은 지나는 길마다 달라 빈 글이다. */
  when: string
  gains: PieceRef[]
  /** 있어야 하는데 이때까지 얻지 못한 것. */
  missing: PieceRef[]
}

/** 겪는 차례대로 놓은 레벨과, 거기서 처음 얻는 것. `loose`는 언제 얻는지 안 정한 성장과 능력. */
export function growthLine(plan: Plan): { columns: GrowthColumn[]; loose: PieceRef[] } {
  const pieces = activePieces(plan)
  const find = (ids: string[]): PieceRef[] => ids.flatMap((id) => pieces.get(id) ?? [])
  const { order, stuck } = playOrder(plan)
  const have = new Set(active(plan.look.actions).filter((action) => !action.ability).map((action) => action.id))
  let at = 0
  const columns = [...order, ...stuck].map((unit): GrowthColumn => {
    const when = stuck.includes(unit) ? '아직 못 감' : plan.level.shapes[0] === 'fork' ? '' : at ? `${minutesText(at)}쯤` : '처음'
    at += unit.minutes
    unit.gains.forEach((id) => have.add(id))
    return { unit, when, gains: find(unit.gains), missing: find(unit.needs.filter((id) => !have.has(id))) }
  })
  const placed = new Set(columns.flatMap(({ gains }) => gains.map((ref) => ref.piece.id)))
  const loose = [...pieces.values()].filter((ref) => (ref.kind === 'step' || (ref.kind === 'action' && ref.piece.ability)) && !placed.has(ref.piece.id))
  return { columns, loose }
}

/** 처음 얻는 곳을 옮긴다. `unit`이 null이면 아직 안 정한 것이 된다. */
export function moveGain(plan: Plan, id: string, unit: string | null): Plan {
  const units = plan.level.units.map((one) => {
    const has = one.gains.includes(id)
    if (one.id === unit) return has ? one : { ...one, gains: [...one.gains, id] }
    return has ? { ...one, gains: one.gains.filter((gain) => gain !== id) } : one
  })
  return { ...plan, level: { ...plan.level, units } }
}
