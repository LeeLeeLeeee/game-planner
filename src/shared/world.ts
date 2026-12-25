import { addLink, removeLink, type Connections } from './links'
import { active, activePieces, pieceName, type PieceKind, type PieceRef, updatePiece } from './pieces'
import type { Plan } from './plan'

// 세계관 화면: 규칙, 세력, 장소에 이을 수 있는 것과 잇고 끊기.

/** 무언가를 끌어다 놓을 수 있는 조각. */
export type WorldTarget = 'law' | 'side' | 'place'

/** 잇는다. 장소에 레벨의 단위를 놓으면 그 단위가 일어나는 장소가 된다. */
export function joinWorld(plan: Plan, target: string, id: string): Plan {
  const pieces = activePieces(plan)
  if (pieces.get(target)?.kind === 'place' && pieces.get(id)?.kind === 'unit') return updatePiece(plan, 'unit', id, { place: target })
  return addLink(plan, target, id)
}

export function cutWorld(plan: Plan, target: string, id: string): Plan {
  const unit = plan.level.units.find((one) => one.id === id)
  const cut = removeLink(plan, target, id)
  return unit?.place === target ? updatePiece(cut, 'unit', id, { place: null }) : cut
}

/** `id`와 이어진 것 가운데 `except`가 아닌 종류. */
export function joinedTo(pieces: ReadonlyMap<string, PieceRef>, links: Connections, id: string, except: PieceKind[] = []): PieceRef[] {
  return [...(links.get(id)?.keys() ?? [])].flatMap((other) => {
    const ref = pieces.get(other)
    return ref && !except.includes(ref.kind) ? [ref] : []
  })
}

export interface TrayGroup {
  /** 목록의 id나 조각의 종류. */
  key: string
  name: string
  /** 아직 그 종류의 어디에도 안 이어진 것. */
  loose: PieceRef[]
  used: PieceRef[]
}

/** `target` 종류에 이을 수 있는 것을 묶음마다. 규칙, 세력, 장소 가운데 어디와 이어졌는지로 `loose`와 `used`를 가른다. */
export function trayGroups(plan: Plan, links: Connections, target: WorldTarget): TrayGroup[] {
  const pieces = activePieces(plan)
  // 새 기획에 처음부터 있는, 아직 안 적은 고리와 행동은 이을 것이 아니다.
  const all = [...pieces.values()].filter((ref) => pieceName(ref) !== '이름 없음')
  const isUsed = (ref: PieceRef): boolean => joinedTo(pieces, links, ref.piece.id).some((other) => other.kind === target)
  const group = (key: string, name: string, refs: PieceRef[]): TrayGroup => ({ key, name, loose: refs.filter((ref) => !isUsed(ref)), used: refs.filter(isUsed) })
  const of = (name: string, ...kinds: PieceKind[]): TrayGroup => group(kinds[0], name, all.filter((ref) => kinds.includes(ref.kind)))

  const units = of(plan.words.unit, 'unit')
  if (target === 'place') return units.loose.length + units.used.length ? [units] : []
  const sets = plan.sets.map((set) => group(set.id, set.name, all.filter((ref) => ref.set?.id === set.id)))
  const scenes = plan.folded.includes('story') ? [] : [of('장면', 'scene')]
  const play = [of('규칙과 성장', 'system', 'step'), ...sets, units, ...scenes, of('행동', 'action'), of('재미', 'loop')]
  const groups = target === 'side'
    ? [of('인물', 'person'), of('세계의 규칙', 'law'), ...play]
    : [of('과거 사건', 'past'), ...play.slice(0, -2), of('인물', 'person'), ...play.slice(-2)]
  return groups.filter((one) => one.loose.length + one.used.length)
}

export const isWorldEmpty = ({ world }: Plan): boolean => ![world.laws, world.places, world.sides, world.past].some((list) => active<{ out: boolean }>(list).length)
