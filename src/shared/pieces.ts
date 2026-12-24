import type { Action, DayPart, Hud, Item, ItemSet, Law, Loop, Music, Past, Person, Place, Plan, Scene, Seed, Side, Similar, Step, System, Unit, Work } from './plan'

// 어느 영역의 조각이든 id 하나로 찾고 고친다. 모든 함수는 받은 기획을 그대로 두고 새 기획을 돌려준다.

export interface PieceTypes {
  loop: Loop
  similar: Similar
  law: Law
  place: Place
  side: Side
  past: Past
  scene: Scene
  seed: Seed
  person: Person
  system: System
  step: Step
  item: Item
  foe: Item
  unit: Unit
  day: DayPart
  action: Action
  hud: Hud
  music: Music
  work: Work
}
export type PieceKind = keyof PieceTypes
export type Piece = PieceTypes[PieceKind]
/** 조각 하나와 그 종류. 아이템과 적은 든 목록도 함께 온다. */
export type PieceRef = { [K in PieceKind]: { kind: K; piece: PieceTypes[K]; set: ItemSet | null } }[PieceKind]

type ListChange = <K extends PieceKind>(kind: K, list: PieceTypes[K][], set: ItemSet | null) => PieceTypes[K][]

/** 조각 목록마다 `change`가 돌려준 것으로 바꾼 새 기획. 조각이 어디에 있는지는 여기에만 적는다. */
export function changeLists(plan: Plan, change: ListChange): Plan {
  const { intro, world, story, rules, level, look, make } = plan
  return {
    ...plan,
    intro: { ...intro, loops: change('loop', intro.loops, null), similar: change('similar', intro.similar, null) },
    world: {
      ...world,
      laws: change('law', world.laws, null),
      places: change('place', world.places, null),
      sides: change('side', world.sides, null),
      past: change('past', world.past, null)
    },
    story: {
      ...story,
      scenes: change('scene', story.scenes, null),
      seeds: change('seed', story.seeds, null),
      people: change('person', story.people, null)
    },
    rules: { ...rules, systems: change('system', rules.systems, null), steps: change('step', rules.steps, null) },
    sets: plan.sets.map((set) => ({ ...set, items: change(set.role, set.items, set) })),
    level: { ...level, units: change('unit', level.units, null), day: change('day', level.day, null) },
    look: { ...look, actions: change('action', look.actions, null), hud: change('hud', look.hud, null), music: change('music', look.music, null) },
    make: { ...make, work: change('work', make.work, null) }
  }
}

/** 서랍에 든 것까지 모든 조각. */
export function allPieces(plan: Plan): PieceRef[] {
  const found: PieceRef[] = []
  changeLists(plan, (kind, list, set) => {
    // kind와 list는 changeLists가 짝지어 넘기지만, 하나씩 묶으면 TypeScript가 그 짝을 잃는다.
    for (const piece of list) found.push({ kind, piece, set } as PieceRef)
    return list
  })
  return found
}

/** 서랍에 들지 않은 조각을 id로 찾는 표. */
export const activePieces = (plan: Plan): Map<string, PieceRef> =>
  new Map(allPieces(plan).filter((ref) => !ref.piece.out).map((ref) => [ref.piece.id, ref]))

export const findPiece = (plan: Plan, id: string): PieceRef | null => allPieces(plan).find((ref) => ref.piece.id === id) ?? null

/** 서랍: 뺀 조각 모두. */
export const drawer = (plan: Plan): PieceRef[] => allPieces(plan).filter((ref) => ref.piece.out)

export const active = <T extends { out: boolean }>(list: T[]): T[] => list.filter((piece) => !piece.out)

export const itemsOf = (plan: Plan, role: ItemSet['role']): Item[] => plan.sets.filter((set) => set.role === role).flatMap((set) => active(set.items))

/** 조각을 부르는 말. 종류마다 이름이 든 칸이 다르다. */
export function pieceName({ kind, piece }: PieceRef): string {
  if (kind === 'loop') return piece.act || '이름 없음'
  if (kind === 'scene') return piece.title || '이름 없음'
  if (kind === 'law' || kind === 'seed') return piece.text || '이름 없음'
  return piece.name || '이름 없음'
}

/** 조각 하나의 칸을 고친다. `values`에 적은 칸만 바뀐다. */
export function updatePiece<K extends PieceKind>(plan: Plan, kind: K, id: string, values: Partial<PieceTypes[K]>): Plan {
  return changeLists(plan, (listKind, list) => {
    if ((listKind as PieceKind) !== kind) return list
    return list.map((piece) => (piece.id === id ? { ...piece, ...values } : piece))
  })
}
