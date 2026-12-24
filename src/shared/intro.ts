import { addLink, joins, type Connections } from './links'
import { active, activePieces, pieceName, updatePiece, type PieceKind, type PieceRef } from './pieces'
import type { Link, LoopPart, Plan } from './plan'
import { joinedTo, type TrayGroup } from './world'

// 소개와 재미 화면: 고리의 칸에 잇기, 칸끼리 바꾸기, 이을 것의 목록, 시간의 눈금.

/** 고리의 칸 하나. */
export interface LoopCell { loop: string; part: LoopPart }

const linkOf = (plan: Plan, a: string, b: string): Link | undefined => plan.links.find((link) => joins(link, a, b))

/** 고리의 칸에 잇는다. 그 고리의 다른 칸에 이미 이었으면 이 칸으로 옮긴다. */
export function joinCell(plan: Plan, { loop, part }: LoopCell, id: string): Plan {
  const linked = addLink(plan, loop, id)
  return { ...linked, links: linked.links.map((link) => (joins(link, loop, id) ? { ...link, part } : link)) }
}

/** 이 고리와 이어진 것을 칸마다. 칸을 고르지 않고 이은 것은 `whole`에 든다. */
export function loopLinks(plan: Plan, links: Connections, loop: string): Record<LoopPart | 'whole', PieceRef[]> {
  const found: Record<LoopPart | 'whole', PieceRef[]> = { act: [], gain: [], change: [], whole: [] }
  for (const ref of joinedTo(activePieces(plan), links, loop)) found[linkOf(plan, loop, ref.piece.id)?.part ?? 'whole'].push(ref)
  return found
}

/** 두 칸의 글과, 그 칸에 이은 것을 맞바꾼다. */
export function swapCells(plan: Plan, from: LoopCell, to: LoopCell): Plan {
  const loops = active(plan.intro.loops)
  const [a, b] = [loops.find((loop) => loop.id === from.loop), loops.find((loop) => loop.id === to.loop)]
  if (!a || !b || (a === b && from.part === to.part)) return plan
  const put = (now: Plan, cell: LoopCell, text: string): Plan => updatePiece(now, 'loop', cell.loop, { [cell.part]: text })
  const swapped = put(put(plan, from, b[to.part]), to, a[from.part])
  return { ...swapped, links: withoutTwins(plan.links.map((link) => moved(link, from, to) ?? moved(link, to, from) ?? link)) }
}

/** `from` 칸에 이은 것이면 `to` 칸으로 옮긴 이음. 아니면 null. */
function moved(link: Link, from: LoopCell, to: LoopCell): Link | null {
  if (link.part !== from.part || (link.a !== from.loop && link.b !== from.loop)) return null
  return { ...link, part: to.part, a: link.a === from.loop ? to.loop : link.a, b: link.b === from.loop ? to.loop : link.b }
}

const withoutTwins = (links: Link[]): Link[] => links.filter((link, i) => links.findIndex((other) => joins(other, link.a, link.b)) === i)

/** 고리의 칸에 이을 수 있는 것. 어느 고리에도 안 이어진 것이 `loose`다. */
export function loopTray(plan: Plan, links: Connections): TrayGroup[] {
  const pieces = activePieces(plan)
  const all = [...pieces.values()].filter((ref) => pieceName(ref) !== '이름 없음')
  const isUsed = (ref: PieceRef): boolean => joinedTo(pieces, links, ref.piece.id).some((other) => other.kind === 'loop')
  const group = (key: string, name: string, refs: PieceRef[]): TrayGroup => ({ key, name, loose: refs.filter((ref) => !isUsed(ref)), used: refs.filter(isUsed) })
  const of = (name: string, ...kinds: PieceKind[]): TrayGroup => group(kinds[0], name, all.filter((ref) => kinds.includes(ref.kind)))
  return [
    of('규칙과 성장', 'system', 'step'),
    ...plan.sets.map((set) => group(set.id, set.name, all.filter((ref) => ref.set?.id === set.id))),
    of('행동', 'action'), of('세계의 규칙', 'law')
  ].filter((one) => one.loose.length + one.used.length)
}

// ── 시간의 눈금 ──

export interface Stop { value: number; label: string }

/** 한 번 하는 시간(분)과, 그만큼이면 어떤 때인지. */
export const SESSION_STOPS: Stop[] = [
  { value: 3, label: '줄 서는 동안' }, { value: 5, label: '' }, { value: 10, label: '버스 안' }, { value: 15, label: '' }, { value: 20, label: '' },
  { value: 30, label: '점심시간' }, { value: 45, label: '' }, { value: 60, label: '자기 전' }, { value: 90, label: '' }, { value: 120, label: '저녁 내내' }, { value: 180, label: '' }
]
/** 끝까지 하는 시간(분). 0은 아직 안 정함. */
export const TOTAL_STOPS: Stop[] = [
  { value: 0, label: '안 정함' }, { value: 30, label: '' }, { value: 60, label: '1시간' }, { value: 120, label: '' }, { value: 180, label: '하루에 끝' }, { value: 300, label: '' },
  { value: 480, label: '' }, { value: 720, label: '주말 이틀' }, { value: 1200, label: '20시간' }, { value: 1800, label: '' }, { value: 3000, label: '50시간' }, { value: 6000, label: '100시간' }
]

/** 눈금은 값과 상관없이 고르게 놓인다. 눈금 사이의 값은 두 눈금 사이에 놓는다(0~1). */
export function placeOnStops(stops: Stop[], value: number): number {
  const last = stops.length - 1
  if (value <= stops[0].value) return 0
  const after = stops.findIndex((stop) => stop.value >= value)
  if (after < 0) return 1
  const [low, high] = [stops[after - 1].value, stops[after].value]
  return (after - 1 + (value - low) / (high - low)) / last
}

/** 자리(0~1)에서 가장 가까운 눈금의 값. */
export const stopAt = (stops: Stop[], place: number): number =>
  stops[Math.max(0, Math.min(stops.length - 1, Math.round(place * (stops.length - 1))))].value
