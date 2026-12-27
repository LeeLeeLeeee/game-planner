import { addDoor, addPiece, removeDoor, takeOut } from './edit'
import type { AssetKind, GameAsset, GamePicture, GameReading, GameRoom, KnownGame } from './game'
import { VIEW_LABELS } from './genres'
import { activeDoors, activeUnits } from './level'
import { amountFor, updateAmount } from './make'
import { active, activePieces, findPiece, itemsOf, pieceName, updatePiece, type PieceRef } from './pieces'
import type { GameLink, Plan, Unit, View } from './plan'

// 기획과 게임을 짝짓고 견준다.
//
// - 에셋 하나를 여러 조각이 함께 쓸 수 있다(인물이자 적). 방은 단위 하나와만 짝짓는다.
// - 짝은 사람이 직접 이은 것이 먼저고, 그다음이 만들 때 남은 표시다. 이름이 같다고 잇지는 않고 권하기만 한다.
// - 파일로 알 수 없는 것은 다르다고 하지 않고 `unknown`에 까닭과 함께 넣는다.

/** none: 아직. making: aixel이나 Workbench에서 만드는 중. inGame: 게임에 있음. noArt: 그림 없이 쓰기로 해서 만들 것이 아님. */
export type MakeState = 'none' | 'making' | 'inGame' | 'noArt'

/** 기획의 조각 하나(인물, 적, 아이템, 레벨의 단위)가 어디까지 만들어졌나. */
export interface Made {
  piece: string
  state: MakeState
  asset: GameAsset | null
  room: GameRoom | null
  picture: GamePicture | null
  /** hand: 사람이 직접 이음. mark: 만들 때 남은 표시. */
  by: 'hand' | 'mark' | null
  /** 직접 이었던 에셋이나 방이 이제 없다. */
  lost: boolean
  /** 이름이 같아 이어 보라고 권할 것. `id`를 linkPiece에 넘긴다. */
  suggest: { id: string; name: string } | null
}

type GameChange =
  | { kind: 'screen'; width: number; height: number }
  | { kind: 'view'; view: View }
  | { kind: 'hero'; percent: number }
  | { kind: 'boss'; piece: string; boss: boolean }
  | { kind: 'foes'; unit: string; missing: string[]; extra: GameAsset[] }
  | { kind: 'door'; a: string; b: string; isInGame: boolean }

/** 기획과 게임이 다른 곳. */
export interface Difference {
  /** 같은 곳이면 다시 읽어도 같다. */
  id: string
  what: string
  plan: string
  game: string
  picture: GamePicture | null
  /** 할 일로 이미 남김. */
  isTodo: boolean
  change: GameChange
}

export interface Unknown { id: string; what: string; why: string }

export interface GameView {
  /** 만들 조각마다 하나. 서랍에 든 것은 없다. */
  made: Map<string, Made>
  /** 이 게임의 것인데 기획의 어느 조각과도 안 이어진 것. aixel에서 만드는 중인 것도 있다(`where`). */
  loose: { assets: GameAsset[]; rooms: GameRoom[] }
  differences: Difference[]
  unknown: Unknown[]
}

/** 이 기획의 게임. 직접 이은 것이 없으면 이 기획에서 만든 게임을 찾는다. */
export const gameLinkOf = (plan: Plan, games: KnownGame[]): GameLink | null =>
  plan.game ?? games.find((game) => game.plan === plan.id)?.link ?? null

export function compareGame(plan: Plan, game: GameReading): GameView {
  const matched = matchPieces(plan, game)
  const facts: Facts = { plan, game, ...matched }
  const found = [...screenGaps(facts), ...bossGaps(facts), ...foeGaps(facts), ...doorGaps(facts)]
  const todos = new Set(active(plan.make.work).map((work) => work.gap))
  return {
    ...matched,
    differences: found.map((one) => ({ ...one, isTodo: todos.has(one.id) })),
    unknown: unknowns(facts)
  }
}

// ── 짝짓기 ──

const NOT_MADE = { state: 'none', asset: null, room: null, picture: null, by: null } as const

function matchPieces(plan: Plan, game: GameReading): Pick<GameView, 'made' | 'loose'> {
  const pieces = [...activePieces(plan).values()]
  const makers = pieces.filter((ref) => ref.kind === 'person' || ref.kind === 'foe' || ref.kind === 'item')
  const assets = makers.map((ref): Made => {
    const { id, asset: linked, noArt } = ref.piece
    const hand = linked === null ? undefined : game.assets.find((asset) => asset.assetId === linked)
    const marked = game.assets.filter(({ plannedAs }) => plannedAs?.id === plan.id && plannedAs.piece === id)
    const asset = hand ?? marked.find((one) => one.where === 'game') ?? marked[0]
    const lost = linked !== null && !hand
    // 그림 없이 쓰기로 했어도 진짜로 만들어진 것이 있으면 그것을 보인다.
    if (!asset) return { ...NOT_MADE, state: noArt ? 'noArt' : 'none', piece: id, lost, suggest: null }
    return { piece: id, state: asset.where === 'game' ? 'inGame' : 'making', asset, room: null, picture: asset.picture, by: hand ? 'hand' : 'mark', lost, suggest: null }
  })

  const units = activeUnits(plan)
  const handledRooms = new Set(units.map((unit) => unit.room))
  const marks = game.planned?.plan === plan.id ? game.planned.rooms : {}
  const rooms = units.map((unit): Made => {
    const hand = unit.room === null ? undefined : game.rooms.find((room) => room.folder === unit.room)
    const room = hand ?? game.rooms.find(({ folder }) => folder === marks[unit.id] && !handledRooms.has(folder))
    const lost = unit.room !== null && !hand
    if (!room) return { ...NOT_MADE, piece: unit.id, lost, suggest: null }
    return { piece: unit.id, state: room.inGame ? 'inGame' : 'making', asset: null, room, picture: room.picture, by: hand ? 'hand' : 'mark', lost, suggest: null }
  })

  const all = [...assets, ...rooms]
  const loose = {
    assets: game.assets.filter((asset) => (asset.isForGame || asset.plannedAs?.id === plan.id) && !assets.some((made) => made.asset === asset)),
    rooms: game.rooms.filter((room) => !rooms.some((made) => made.room === room))
  }
  const refs = new Map(pieces.map((ref) => [ref.piece.id, ref]))
  return { made: new Map(all.map((made) => [made.piece, { ...made, suggest: suggestFor(refs.get(made.piece), made, loose) }])), loose }
}

const FITS: Record<'person' | 'foe' | 'item', readonly AssetKind[]> = {
  person: ['character'],
  foe: ['character', 'prop', 'effect'],
  item: ['item', 'prop', 'effect']
}

/** 이름이 같은 것이 하나뿐일 때만 권한다. */
function suggestFor(ref: PieceRef | undefined, made: Made, loose: GameView['loose']): Made['suggest'] {
  if (!ref || made.state !== 'none') return null
  const name = plainName(pieceName(ref))
  const same = ref.kind === 'unit'
    ? loose.rooms.filter((room) => plainName(room.name) === name).map((room) => ({ id: room.folder, name: room.name }))
    : ref.kind === 'person' || ref.kind === 'foe' || ref.kind === 'item'
      ? loose.assets.flatMap((asset) => (asset.assetId && FITS[ref.kind].includes(asset.kind) && plainName(asset.name) === name ? [{ id: asset.assetId, name: asset.name }] : []))
      : []
  return same.length === 1 ? same[0] : null
}

export const plainName = (name: string): string => name.normalize('NFC').replace(/\s+/g, '').toLowerCase()

/** 인물, 적, 아이템을 그림 없이 쓰기로 하거나 되돌린다. 목록 하나를 통째로 넘겨도 된다. */
export function setNoArt(plan: Plan, pieceIds: string[], noArt: boolean): Plan {
  return pieceIds.reduce((next, id) => {
    const ref = findPiece(next, id)
    if (ref?.kind !== 'person' && ref?.kind !== 'foe' && ref?.kind !== 'item') return next
    const changed = updatePiece(next, ref.kind, id, { noArt })
    const amount = amountFor(next, ref)
    return amount && (amount.doneIds || amount.done) ? updateAmount(changed, amount.id, {}) : changed
  }, plan)
}

/** 조각을 에셋(assetId)이나 방(폴더 이름)에 직접 잇는다. null이면 직접 이은 것을 끊는다. */
export function linkPiece(plan: Plan, id: string, target: string | null): Plan {
  const ref = findPiece(plan, id)
  if (ref?.kind === 'unit') return updatePiece(plan, 'unit', id, { room: target })
  if (ref?.kind === 'person' || ref?.kind === 'foe' || ref?.kind === 'item') return updatePiece(plan, ref.kind, id, { asset: target })
  return plan
}

// ── 다른 곳 ──

interface Facts extends Pick<GameView, 'made' | 'loose'> { plan: Plan; game: GameReading }
type Gap = Omit<Difference, 'isTodo'>

const percentOf = (part: number, whole: number): number => Math.round((part / whole) * 1000) / 10

/** 게임에 넣은 주인공. 여럿이면 기획의 인물과 이어진 것만 본다. 그래도 하나가 아니면 알 수 없다. */
function heroes({ plan, game, made }: Facts): GameAsset[] {
  const players = game.assets.filter((asset) => asset.where === 'game' && asset.role === 'player')
  if (players.length < 2) return players
  const people = active(plan.story.people).map((person) => made.get(person.id)?.asset)
  const linked = players.filter((asset) => people.includes(asset))
  return linked.length ? linked : players
}

function screenGaps(facts: Facts): Gap[] {
  const { plan: { look }, game: { screen, view } } = facts
  const found: Gap[] = []
  const basis = (isDefault: boolean): string => (isDefault ? ' (기본값)' : '')
  if (look.width !== screen.width || look.height !== screen.height) {
    found.push({
      id: 'screen', what: '화면 크기', plan: `${look.width}×${look.height}`, game: `${screen.width}×${screen.height}${basis(screen.isDefault)}`, picture: null,
      change: { kind: 'screen', width: screen.width, height: screen.height }
    })
  }
  if (look.view !== view.value) {
    found.push({ id: 'view', what: '시점', plan: VIEW_LABELS[look.view], game: `${VIEW_LABELS[view.value]}${basis(view.isDefault)}`, picture: null, change: { kind: 'view', view: view.value } })
  }
  const [hero, other] = heroes(facts)
  if (!hero?.height || other) return found
  const percent = percentOf(hero.height, screen.height)
  if (Math.abs(percent - look.heroPercent) < 1) return found
  return [...found, {
    id: 'hero', what: '주인공 키', plan: `화면 높이의 ${look.heroPercent}%`, game: `화면 높이의 ${percent}% (${hero.height}px)`, picture: hero.picture, change: { kind: 'hero', percent }
  }]
}

function bossGaps({ plan, made }: Facts): Gap[] {
  return itemsOf(plan, 'foe').flatMap((foe): Gap[] => {
    const asset = made.get(foe.id)?.asset
    if (asset?.where !== 'game' || (asset.role !== 'enemy' && asset.role !== 'boss') || foe.boss === (asset.role === 'boss')) return []
    const word = (isBoss: boolean): string => (isBoss ? '보스' : '보통 적')
    return [{ id: `boss:${foe.id}`, what: `${foe.name || asset.name}의 역할`, plan: word(foe.boss), game: word(!foe.boss), picture: asset.picture, change: { kind: 'boss', piece: foe.id, boss: !foe.boss } }]
  })
}

const COUNT_WORDS = ['없음', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열']

interface RoomFoes {
  unit: Unit
  room: GameRoom
  /** `pieces`는 이 에셋을 쓰는 적 조각들. 에셋 하나를 여럿이 함께 쓰기도 한다. */
  placed: { asset: GameAsset | undefined; folder: string; count: number; pieces: string[] }[]
  /** 기획에는 나오고 게임에도 만들어 두었는데 이 방에는 안 놓인 적. */
  missing: string[]
}

/** 게임에 넣은 방마다 기획한 적과 놓인 적. */
function roomFoes({ plan, game, made }: Facts): RoomFoes[] {
  const foes = itemsOf(plan, 'foe')
  return activeUnits(plan).flatMap((unit): RoomFoes[] => {
    const room = made.get(unit.id)?.room
    if (!room?.inGame || !room.foes) return []
    const placed = room.foes.map(({ folder, count }) => {
      const asset = game.assets.find((one) => one.folder === folder)
      const pieces = asset ? foes.filter((foe) => made.get(foe.id)?.asset === asset).map((foe) => foe.id) : []
      return { asset, folder, count, pieces }
    })
    const missing = foes.filter((foe) => unit.foes.includes(foe.id) && made.get(foe.id)?.state === 'inGame' && !placed.some((one) => one.pieces.includes(foe.id)))
    return [{ unit, room, placed, missing: missing.map((foe) => foe.id) }]
  })
}

/** 코드로 짠 게임의 빈 방. 적이 놀다가 나오는지 파일로 알 수 없다. */
const mayComeLater = ({ isCoded }: GameReading, { placed, missing }: RoomFoes): boolean => isCoded && !placed.length && missing.length > 0

function foeGaps(facts: Facts): Gap[] {
  const { plan, game } = facts
  const names = new Map(itemsOf(plan, 'foe').map((foe) => [foe.id, foe.name || '이름 없음']))
  return roomFoes(facts).flatMap((one): Gap[] => {
    const { unit, room, placed, missing } = one
    const extra = placed.filter(({ pieces }) => !pieces.some((id) => unit.foes.includes(id)))
    if ((!missing.length && !extra.length) || mayComeLater(game, one)) return []
    const planned = unit.foes.flatMap((id) => names.get(id) ?? [])
    const inGame = placed.map(({ asset, folder, count, pieces }) => {
      const piece = pieces.find((id) => unit.foes.includes(id)) ?? pieces[0]
      return `${names.get(piece) ?? asset?.name ?? folder} ${COUNT_WORDS[count] ?? `${count}마리`}`
    })
    return [{
      id: `foes:${unit.id}`, what: `${unit.name || room.name}의 ${plan.words.foe}`, plan: planned.join(', ') || '없음', game: inGame.join(', ') || '없음', picture: room.picture,
      change: { kind: 'foes', unit: unit.id, missing, extra: extra.flatMap(({ asset }) => asset ?? []) }
    }]
  })
}

const pairId = (a: string, b: string): string => [a, b].sort().join('+')

/** 문을 쓰는 모양에서, 양쪽 방이 모두 만들어진 문만 견준다. */
function doorPairs({ plan, made }: Facts): { a: Unit; b: Unit; isPlanned: boolean; isInGame: boolean }[] {
  if (!plan.level.shapes.some((shape) => shape === 'rooms' || shape === 'free')) return []
  const planned = new Set(activeDoors(plan).map((door) => pairId(door.a, door.b)))
  const built = activeUnits(plan).flatMap((unit) => {
    const room = made.get(unit.id)?.room
    return room?.leads ? [{ unit, folder: room.folder, leads: room.leads }] : []
  })
  return built.flatMap((from, i) => built.slice(i + 1).map((to) => ({
    a: from.unit, b: to.unit,
    isPlanned: planned.has(pairId(from.unit.id, to.unit.id)),
    isInGame: from.leads.includes(to.folder) || to.leads.includes(from.folder)
  })))
}

/** 코드로 짠 게임에 이어진 문이 하나도 없으면, 방의 차례도 코드가 정하는 것일 수 있다. */
const mayJoinInCode = ({ game }: Facts): boolean => game.isCoded && game.rooms.every((room) => !room.leads?.length)

function doorGaps(facts: Facts): Gap[] {
  if (mayJoinInCode(facts)) return []
  return doorPairs(facts).filter((pair) => pair.isPlanned !== pair.isInGame).map(({ a, b, isInGame }) => ({
    id: `door:${pairId(a.id, b.id)}`, what: `${a.name || '이름 없음'}, ${b.name || '이름 없음'} 사이의 문`, plan: isInGame ? '없음' : '연결됨', game: isInGame ? '연결됨' : '없음', picture: null,
    change: { kind: 'door', a: a.id, b: b.id, isInGame }
  }))
}

function unknowns(facts: Facts): Unknown[] {
  const { plan, game } = facts
  const found: Unknown[] = []
  const players = heroes(facts)
  if (players.length > 1) found.push({ id: 'hero', what: '주인공 키', why: `게임에 주인공이 여럿입니다(${players.map(({ name }) => name).join(', ')}). 맞는 캐릭터를 연결하면 비교합니다.` })
  for (const one of roomFoes(facts).filter((one) => mayComeLater(game, one))) {
    found.push({ id: `foes:${one.unit.id}`, what: `${one.unit.name || one.room.name}의 ${plan.words.foe}`, why: '방에 배치된 것이 없습니다. 코드에서 등장시킨다면 파일만으로는 확인할 수 없습니다.' })
  }
  if (mayJoinInCode(facts) && doorPairs(facts).some((pair) => pair.isPlanned)) {
    found.push({ id: 'doors', what: `${plan.words.unit} 사이의 문`, why: '연결된 문이 하나도 없습니다. 코드에서 연결했다면 파일만으로는 확인할 수 없습니다.' })
  }
  const rules = [...active(plan.rules.systems), ...active(plan.rules.steps)].filter((rule) => rule.name)
  return [...found, ...rules.map(({ id, name, line }) => ({ id, what: [name, line].filter(Boolean).join('. '), why: '코드로 구현한 규칙은 직접 플레이해 확인해야 합니다.' }))]
}

// ── 다른 곳을 다루는 두 가지 ──

/** 기획을 게임에 맞춘다. 같은 곳을 할 일로 남겼으면 그 할 일은 서랍에 넣는다. */
export function fitToGame(plan: Plan, { id, change }: Difference): Plan {
  const fitted = applyChange(plan, change)
  return active(plan.make.work).filter((work) => work.gap === id).reduce((next, work) => takeOut(next, work.id), fitted)
}

function applyChange(plan: Plan, change: GameChange): Plan {
  if (change.kind === 'screen') return { ...plan, look: { ...plan.look, width: change.width, height: change.height } }
  if (change.kind === 'view') return { ...plan, look: { ...plan.look, view: change.view } }
  if (change.kind === 'hero') return { ...plan, look: { ...plan.look, heroPercent: change.percent } }
  if (change.kind === 'boss') return updatePiece(plan, 'foe', change.piece, { boss: change.boss })
  if (change.kind === 'foes') return fitFoes(plan, change.unit, change.missing, change.extra)
  if (change.isInGame) return addDoor(plan, change.a, change.b).plan
  return plan.level.doors.filter((door) => pairId(door.a, door.b) === pairId(change.a, change.b)).reduce((next, door) => removeDoor(next, door.id), plan)
}

/** 게임에 놓인 적이 기획에 없으면 적 조각을 새로 만들어 잇는다. */
function fitFoes(plan: Plan, unitId: string, missing: string[], extra: GameAsset[]): Plan {
  let next = plan
  const added = extra.map((asset) => {
    const old = itemsOf(next, 'foe').find((foe) => (asset.assetId && foe.asset === asset.assetId) || (asset.plannedAs?.id === plan.id && asset.plannedAs.piece === foe.id))
    if (old) return old.id
    const made = addPiece(next, 'foe', { name: asset.name, asset: asset.assetId, boss: asset.role === 'boss' })
    next = made.plan
    return made.id
  })
  const unit = next.level.units.find((one) => one.id === unitId)
  if (!unit) return plan
  return updatePiece(next, 'unit', unitId, { foes: [...unit.foes.filter((id) => !missing.includes(id)), ...added] })
}

/** 기획이 맞고 게임을 고쳐야 할 때, 만들 일에 남긴다. */
export function leaveTodo(plan: Plan, { id, what }: Difference): Plan {
  if (active(plan.make.work).some((work) => work.gap === id)) return plan
  return addPiece(plan, 'work', { name: `${what}: 게임을 기획에 맞추기`, days: 1, gap: id }).plan
}
