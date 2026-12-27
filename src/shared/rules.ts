import { gainPairs, namesakes } from './gains'
import { newId } from './id'
import { minutesText } from './korean'
import { activeUnits, moveGain, playOrder } from './level'
import { addLink, joins } from './links'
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

/** 처음 얻는 것 하나. `same`은 같은 것을 가리키는 아이템이나 행동으로, 둘을 카드 하나로 보인다. */
export interface Gain { ref: PieceRef; same: PieceRef | null }

export interface GrowthColumn {
  unit: Unit
  /** 언제쯤 오나. 갈림길은 지나는 길마다 달라 빈 글이다. */
  when: string
  gains: Gain[]
  /** 있어야 하는데 이때까지 얻지 못한 것. */
  missing: PieceRef[]
}

/** 성장과 같은 것으로 이은 아이템이나 행동, 또는 그 반대. 없으면 null. */
export function sameAs(plan: Plan, id: string): PieceRef | null {
  return gainPairs(plan).twins.get(id) ?? null
}

/** 이름만 같고 아직 안 이어진 아이템이나 행동. */
export function maybeSame(plan: Plan, id: string): PieceRef | null {
  const pieces = activePieces(plan)
  const ref = pieces.get(id)
  return ref?.kind === 'step' ? namesakes(plan, pieces, ref).maybe : null
}

/** 성장을 이름이 같은 것과 하나로 합친다. 얻는 곳은 아이템이나 행동의 것을 남긴다. */
export function joinSame(plan: Plan, step: string, id: string): Plan {
  const homeOf = (one: string): string | null => activeUnits(plan).find((unit) => unit.gains.includes(one))?.id ?? null
  return moveOpening(addLink(plan, step, id), step, homeOf(id) ?? homeOf(step))
}

/** 겪는 차례대로 놓은 레벨과, 거기서 처음 얻는 것. `loose`는 언제 얻는지 안 정한 성장과 능력. */
export function growthLine(plan: Plan): { columns: GrowthColumn[]; loose: Gain[] } {
  const pieces = activePieces(plan)
  const { twins, idOf } = gainPairs(plan, pieces)
  const shown = new Set<string>()
  // 같은 것이 두 곳에 적혀 있으면 먼저 오는 곳에 한 번만 보인다.
  const cards = (refs: PieceRef[]): Gain[] => refs.flatMap((ref) => {
    const twin = twins.get(ref.piece.id) ?? null
    if (shown.has(ref.piece.id)) return []
    shown.add(ref.piece.id)
    if (twin) shown.add(twin.piece.id)
    return twin && ref.kind !== 'step' ? [{ ref: twin, same: ref }] : [{ ref, same: twin }]
  })
  const find = (ids: string[]): PieceRef[] => ids.flatMap((id) => pieces.get(id) ?? [])
  const { order, stuck } = playOrder(plan)
  const have = new Set(active(plan.look.actions).filter((action) => !action.ability).map((action) => action.id))
  let at = 0
  const columns = [...order, ...stuck].map((unit): GrowthColumn => {
    const when = stuck.includes(unit) ? '아직 갈 수 없음' : plan.level.shapes[0] === 'fork' ? '' : at ? `${minutesText(at)}쯤` : '시작'
    at += unit.minutes
    unit.gains.forEach((id) => have.add(idOf(id)))
    return { unit, when, gains: cards(find(unit.gains)), missing: find([...new Set(unit.needs.map(idOf))].filter((id) => !have.has(id))) }
  })
  return { columns, loose: cards([...pieces.values()].filter((ref) => ref.kind === 'step' || (ref.kind === 'action' && ref.piece.ability))) }
}

/** 처음 얻는 곳을 옮긴다. 하나로 보이는 성장이면 아이템이나 행동 쪽에만 적어, 레벨에서도 한 번만 나온다. */
export const moveOpening = moveGain
