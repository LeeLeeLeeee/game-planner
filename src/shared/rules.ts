import { gainPairs, namesakes, startingDeck } from './gains'
import { newId } from './id'
import { minutesText } from './korean'
import { activeUnits, floorOf, floors, moveGain, playOrder, visitGains } from './level'
import { addLink, joins } from './links'
import { active, activePieces, pieceName, type PieceRef } from './pieces'
import type { Link, Plan, System, Unit } from './plan'
import { playSeconds, playTimes } from './playTime'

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
  return changeLink(plan, old.id, old.flow ? { flow: 'both', reverseNote: '' } : { a: from, b: to, flow: 'to' })
}

/** 화살표를 뒤집는다. 양쪽이면 한쪽으로, 그냥 이은 것이면 화살표로 바꾼다. */
export function turnFlow(plan: Plan, id: string): Plan {
  const link = plan.links.find((one) => one.id === id)
  if (!link) return plan
  return changeLink(plan, id, link.flow === 'to' ? { a: link.b, b: link.a } : { flow: 'to', reverseNote: undefined })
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
export interface Gain { ref: PieceRef; same: PieceRef | null; outside?: string }

export interface GrowthColumn {
  unit: Unit
  /** 언제쯤 오나. 갈림길은 시각 대신 층을 보인다. */
  when: string
  gains: Gain[]
  fromDeck: { ref: PieceRef; count: number }[]
  /** 있어야 하는데 이때까지 얻지 못한 것. */
  missing: PieceRef[]
  /** 일부 길에서만 갖출 수 있는 것과 그 획득처. */
  only?: Map<string, string>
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

/** 성장표와 필수 능력 검사가 같은 기준으로 부족한 것을 찾는다. */
export function gainProgress(plan: Plan, pieces: Map<string, PieceRef>, rows: Unit[][], idOf: (id: string) => string, includeFoes: boolean) {
  const basic = new Set(active(plan.look.actions).filter((action) => !action.ability).map((action) => action.id))
  const sources = new Map<string, Unit[]>()
  const deck = startingDeck(plan)
  const progress = new Map<Unit, Pick<GrowthColumn, 'missing' | 'fromDeck' | 'only'> & { first: string[] }>()
  visitGains(rows, idOf, (unit, here, have) => {
    const tested = includeFoes ? unit.foes.flatMap((id) => {
      const foe = pieces.get(id)
      return foe?.kind === 'foe' && foe.piece.tests ? [foe.piece.tests] : []
    }) : []
    const needs = new Set([...unit.needs, ...tested].map(idOf))
    const fromDeck: GrowthColumn['fromDeck'] = []
    const missing: PieceRef[] = []
    const only = new Map<string, string>()
    for (const id of needs) {
      const need = pieces.get(id)
      if (!need || basic.has(id)) continue
      const count = deck.get(id)
      if (count) {
        fromDeck.push({ ref: need, count })
        continue
      }
      if (have.has(id) || here.has(id)) continue
      missing.push(need)
      const from = sources.get(id)?.filter((one) => floorOf(one) !== floorOf(unit))
      if (from?.length) only.set(id, from.map((one) => one.name || plan.words.unit).join(' 또는 '))
    }
    const first = [...here].filter((id) => !have.has(id))
    progress.set(unit, { first, fromDeck, missing, only: only.size ? only : undefined })
    for (const id of here) {
      const from = sources.get(id) ?? []
      from.push(unit)
      sources.set(id, from)
    }
  })
  return progress
}

/** 겪는 차례대로 놓은 레벨과, 거기서 처음 얻는 것. `loose`는 언제 얻는지 안 정한 성장과 능력. */
export function growthLine(plan: Plan): { columns: GrowthColumn[]; loose: Gain[] } {
  const pieces = activePieces(plan)
  const { twins, idOf } = gainPairs(plan, pieces)
  const shown = new Set<string>()
  // 갈림길에서는 같은 것을 처음 얻을 수 있는 곳이 여럿이다.
  const cards = (refs: PieceRef[], branch = false): Gain[] => refs.flatMap((ref) => {
    const twin = twins.get(ref.piece.id) ?? null
    if (!branch && shown.has(ref.piece.id)) return []
    shown.add(ref.piece.id)
    if (twin) shown.add(twin.piece.id)
    return twin && ref.kind !== 'step' ? [{ ref: twin, same: ref }] : [{ ref, same: twin }]
  })
  const find = (ids: string[]): PieceRef[] => ids.flatMap((id) => pieces.get(id) ?? [])
  const { order, stuck } = playOrder(plan)
  const fork = plan.level.shapes[0] === 'fork'
  const rows = fork ? floors(plan).map(({ units }) => units) : [...order, ...stuck].map((unit) => [unit])
  const progress = gainProgress(plan, pieces, rows, idOf, fork)
  let at = 0
  const columns = rows.flatMap((row, i) => row.map((unit): GrowthColumn => {
    const floor = `${i + 1}층${row.length > 1 ? ` · ${row.length}곳 중 하나` : ''}`
    const when = stuck.includes(unit) ? '아직 갈 수 없음' : fork ? floor : at ? `${minutesText(at)}쯤` : '시작'
    const start = at
    at += unit.minutes
    const { first, ...status } = progress.get(unit)!
    const gains = cards(find(fork ? first : unit.gains), fork)
    if (plan.level.shapes[0] === 'time') {
      for (const gain of gains) {
        if (gain.ref.kind !== 'step') continue
        const [time] = playTimes(gain.ref.piece.at, 'step')
        if (!time) continue
        if (time.seconds >= playSeconds(start) && time.seconds <= playSeconds(at)) continue
        gain.outside = Number.isInteger(start) && Number.isInteger(at) ? `${start}~${at}분` : `${minutesText(start)}~${minutesText(at)}`
      }
    }
    return { unit, when, gains, ...status }
  }))
  return { columns, loose: cards([...pieces.values()].filter((ref) => ref.kind === 'step' || (ref.kind === 'action' && ref.piece.ability))) }
}

/** 처음 얻는 곳을 옮긴다. 하나로 보이는 성장이면 아이템이나 행동 쪽에만 적어, 레벨에서도 한 번만 나온다. */
export const moveOpening = moveGain
