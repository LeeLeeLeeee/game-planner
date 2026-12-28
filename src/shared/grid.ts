import { gainPairs } from './gains'
import { GENRE_AXES, type AxisIdea } from './genres'
import { newId } from './id'
import { playOrder } from './level'
import { addLink, connections, removeLink, type Connections } from './links'
import { active, activePieces, updatePiece } from './pieces'
import { amountSchema, setSchema, type Axis, type Genre, type Item, type ItemSet, type Plan, type Unit } from './plan'

// 아이템과 적의 격자. 목록마다 기준 둘을 골라 가로와 세로로 놓는다. 기준이나 칸을 빼도 물건은 남고 「아직 자리 없음」에 모인다.

/** 격자의 칸 하나: 기준 id → 그 기준의 칸 id. 기준이 하나뿐이면 하나만 든다. */
export type Cell = Record<string, string>
export type Side = 'x' | 'y'

/** 격자에 놓을 기준. 고른 기준이 없어졌으면 남은 것을 쓴다. 기준이 하나면 y가, 없으면 둘 다 null이다. */
export function gridAxes({ axes, x, y }: ItemSet): Record<Side, Axis | null> {
  const down = axes.find((axis) => axis.id === y && axis.id !== x)
  const across = axes.find((axis) => axis.id === x) ?? axes.find((axis) => axis !== down) ?? down ?? null
  return { x: across, y: [down, ...axes].find((axis) => axis && axis !== across) ?? null }
}

export interface Grid {
  x: Axis
  y: Axis | null
  /** 세로 기준의 칸마다 한 줄. 세로 기준이 없으면 한 줄이다. */
  rows: { cell: Cell; items: Item[] }[][]
  /** 두 기준 가운데 하나라도 안 정한 것. */
  unplaced: Item[]
}

/** 기준을 아직 안 정한 목록은 null. 격자 대신 그냥 목록으로 보인다. */
export function gridOf(set: ItemSet): Grid | null {
  const { x, y } = gridAxes(set)
  if (!x) return null
  const items = active(set.items)
  const cells = (y ? y.options.map((down): Cell => ({ [y.id]: down.id })) : [{}]).map((row) => x.options.map((across): Cell => ({ ...row, [x.id]: across.id })))
  const rows = cells.map((row) => row.map((cell) => ({ cell, items: items.filter((item) => isIn(item, cell)) })))
  const placed = new Set(rows.flat().flatMap((one) => one.items))
  return { x, y, rows, unplaced: items.filter((item) => !placed.has(item)) }
}

export const isIn = (item: Item, cell: Cell): boolean => Object.entries(cell).every(([axis, option]) => item.at[axis] === option)

/** 칸을 부르는 말: 「몇 걸음, 둥글게」. 그사이 없어진 기준과 칸은 빠진다. */
export const cellName = (set: ItemSet, cell: Cell): string => cellParts(set, cell).map(({ option }) => option).join(', ')

/** 칸을 이루는 기준과 칸의 이름. 가로를 먼저 적는다. */
export function cellParts(set: ItemSet, cell: Cell): { id: string; axis: string; optionId: string; option: string }[] {
  const { x } = gridAxes(set)
  return set.axes.toSorted((a, b) => Number(b === x) - Number(a === x)).flatMap((axis) => axis.options
    .filter((option) => cell[axis.id] === option.id)
    .map((option) => ({ id: axis.id, axis: axis.name || '기준', optionId: option.id, option: option.name || '이름 없는 칸' })))
}

/** 아직 있는 기준과 칸만 남긴다. */
export const knownCell = (set: ItemSet, cell: Cell): Cell =>
  Object.fromEntries(Object.entries(cell).filter(([id, option]) => set.axes.some((axis) => axis.id === id && axis.options.some((one) => one.id === option))))

const changeSet = (plan: Plan, id: string, change: (set: ItemSet) => ItemSet): Plan =>
  ({ ...plan, sets: plan.sets.map((set) => (set.id === id ? change(set) : set)) })
const changeAxis = (plan: Plan, setId: string, axisId: string, change: (axis: Axis) => Axis): Plan =>
  changeSet(plan, setId, (set) => ({ ...set, axes: set.axes.map((axis) => (axis.id === axisId ? change(axis) : axis)) }))

/** 물건에서 `isGone`인 자리를 지운다. 서랍에 든 것도 함께 고쳐, 되살리면 「아직 자리 없음」에 놓인다. */
const forgetPlaces = (set: ItemSet, isGone: (axis: string, option: string) => boolean): ItemSet => ({
  ...set, items: set.items.map((item) => ({ ...item, at: Object.fromEntries(Object.entries(item.at).filter(([axis, option]) => !isGone(axis, option))) }))
})

// ── 물건 옮기기 ──

/** 칸으로 옮긴다. 격자에 안 보이는 기준의 자리는 그대로 둔다. null이면 「아직 자리 없음」으로. */
export function placeItem(plan: Plan, id: string, cell: Cell | null): Plan {
  const ref = activePieces(plan).get(id)
  if (!ref || (ref.kind !== 'item' && ref.kind !== 'foe')) return plan
  const { piece, set } = ref
  if (!set) return plan
  if (cell && isIn(piece, cell)) return plan
  if (cell) return updatePiece(plan, ref.kind, id, { at: { ...piece.at, ...cell }, ...testedBy(plan, set, piece.at, cell) })
  const { x, y } = gridAxes(set)
  const at = Object.fromEntries(Object.entries(piece.at).filter(([axis]) => axis !== x?.id && axis !== y?.id))
  return updatePiece(plan, ref.kind, id, { at })
}

/** 기준 하나의 칸만 정하거나(option) 비운다(null). */
export function setPlace(plan: Plan, id: string, axisId: string, option: string | null): Plan {
  if (option) return placeItem(plan, id, { [axisId]: option })
  const ref = activePieces(plan).get(id)
  if (ref?.kind !== 'item' && ref?.kind !== 'foe') return plan
  const { [axisId]: _gone, ...at } = ref.piece.at
  return updatePiece(plan, ref.kind, id, { at })
}

/** 옮긴 행과 열에서 행동이 하나로 정해질 때만 요구 행동을 바꾼다. */
function testedBy(plan: Plan, set: ItemSet, from: Cell, cell: Cell): Pick<Item, 'tests'> | null {
  if (set.role !== 'foe') return null
  const { x, y } = gridAxes(set)
  const axes = set.axes.filter((axis) => axis === x || axis === y)
  const actions = active(plan.look.actions)
  const matches = axes.flatMap((axis) => {
    if (!cell[axis.id] || cell[axis.id] === from[axis.id]) return []
    const name = axis.options.find((option) => option.id === cell[axis.id])?.name
    // 같은 이름이 양쪽에 있으면 가로·세로를 맞바꿔도 먼저 만든 기준만 행동에 연결한다.
    if (!name || axes.find((one) => one.options.some((option) => option.name === name)) !== axis) return []
    return actions.filter((action) => action.name === name)
  })
  return matches.length === 1 ? { tests: matches[0].id } : null
}

/** 적이 시험하는 행동을 정한다. 이름이 같은 칸이 있으면 그 칸으로 함께 옮긴다. */
export function setTested(plan: Plan, id: string, actionId: string | null): Plan {
  const ref = activePieces(plan).get(id)
  if (ref?.kind !== 'foe') return plan
  const names = new Set(active(plan.look.actions).map((action) => action.name).filter(Boolean))
  const wanted = plan.look.actions.find((action) => action.id === actionId)?.name
  const at = { ...ref.piece.at }
  for (const axis of ref.set?.axes ?? []) {
    const same = axis.options.find((option) => wanted && option.name === wanted)
    const now = axis.options.find((option) => option.id === at[axis.id])
    if (same) at[axis.id] = same.id
    else if (now && names.has(now.name)) delete at[axis.id]
  }
  return updatePiece(plan, 'foe', id, { tests: actionId, at })
}

/**
 * 방향키로 옆 칸에 간다(dx, dy는 -1, 0, 1). 맨 아래 줄에서 더 내려가면 「아직 자리 없음」(null)이고, 거기서는 맨 아래 줄의 첫 칸으로 돌아온다.
 * 더 갈 곳이 없으면 undefined.
 */
export function stepFrom({ rows }: Grid, id: string, dx: number, dy: number): Cell | null | undefined {
  const row = rows.findIndex((cells) => cells.some((one) => one.items.some((item) => item.id === id)))
  if (row < 0) return dy < 0 ? rows.at(-1)?.[0]?.cell : undefined
  const column = rows[row].findIndex((one) => one.items.some((item) => item.id === id))
  if (row + dy === rows.length) return null
  return rows[row + dy]?.[column + dx]?.cell
}

// ── 기준과 칸 ──

const newAxis = ([name, options]: AxisIdea): Axis => ({ id: newId('axis'), name, options: options.map((option) => ({ id: newId('option'), name: option })) })

/** 그 장르의 새 목록이 처음에 갖는 기준. 장르를 안 정했으면 없다. */
export function genreAxes(genre: Genre | null | undefined, role: ItemSet['role']): Pick<ItemSet, 'axes' | 'x' | 'y'> {
  const axes = genre ? GENRE_AXES[genre][role].map(newAxis) : []
  return { axes, x: axes[0]?.id ?? null, y: axes[1]?.id ?? null }
}

export function hasInitialAxes(set: ItemSet, genre: Genre | null | undefined): boolean {
  const names = set.axes.map((axis): AxisIdea => [axis.name, axis.options.map((option) => option.name)])
  return JSON.stringify(names) === JSON.stringify(genre ? GENRE_AXES[genre][set.role] : [])
}

/** 장르를 바꿀 때: 아직 아무것도 안 적고 기준도 안 고친 목록이면 새 장르의 기준으로 바꾼다. */
export function regenreAxes(set: ItemSet, from: Genre | null, to: Genre | null): ItemSet {
  const isTouched = set.items.length > 0 || !hasInitialAxes(set, from)
  return isTouched ? set : { ...set, ...genreAxes(to, set.role) }
}

/** 메뉴를 연 쪽에 기준을 더한다. 방향을 지정하지 않으면 빈 쪽부터 채운다. */
export function addAxis(plan: Plan, setId: string, name: string, options: string[], side?: Side): { plan: Plan; id: string } {
  const axis = newAxis([name, options])
  const { id } = axis
  const added = changeSet(plan, setId, (set) => {
    const { x, y } = gridAxes(set)
    const axes = [...set.axes, axis]
    if (x && (side === 'y' || (!side && !y))) return { ...set, axes, x: x.id, y: id }
    return { ...set, axes, x: id, y: y?.id ?? x?.id ?? null }
  })
  return { plan: added, id }
}

export const renameAxis = (plan: Plan, setId: string, axisId: string, name: string): Plan => changeAxis(plan, setId, axisId, (axis) => ({ ...axis, name }))

export function removeAxis(plan: Plan, setId: string, axisId: string): Plan {
  return changeSet(plan, setId, (set) => {
    const left = { ...forgetPlaces(set, (axis) => axis === axisId), axes: set.axes.filter((axis) => axis.id !== axisId) }
    const { x, y } = gridAxes(left)
    return { ...left, x: x?.id ?? null, y: y?.id ?? null }
  })
}

/** 가로나 세로에 놓을 기준을 고른다. 다른 쪽에 있던 것이면 둘을 맞바꾼다. */
export function chooseAxis(plan: Plan, setId: string, side: Side, axisId: string): Plan {
  return changeSet(plan, setId, (set) => {
    const now = gridAxes(set)
    const other = side === 'x' ? 'y' : 'x'
    const rest = now[other]?.id === axisId ? now[side] : now[other]
    return { ...set, [side]: axisId, [other]: rest?.id ?? null }
  })
}

export function addOption(plan: Plan, setId: string, axisId: string, name = ''): { plan: Plan; id: string } {
  const id = newId('option')
  return { plan: changeAxis(plan, setId, axisId, (axis) => ({ ...axis, options: [...axis.options, { id, name }] })), id }
}

export const renameOption = (plan: Plan, setId: string, axisId: string, optionId: string, name: string): Plan =>
  changeAxis(plan, setId, axisId, (axis) => ({ ...axis, options: axis.options.map((option) => (option.id === optionId ? { ...option, name } : option)) }))

export function removeOption(plan: Plan, setId: string, axisId: string, optionId: string): Plan {
  const left = changeAxis(plan, setId, axisId, (axis) => ({ ...axis, options: axis.options.filter((option) => option.id !== optionId) }))
  return changeSet(left, setId, (set) => forgetPlaces(set, (axis, option) => axis === axisId && option === optionId))
}

// ── 목록 ──

/** 하나 만드는 날수의 처음 짐작. 새 기획에서도 쓴다. */
export const DAYS_EACH: Record<ItemSet['role'], number> = { item: 1, foe: 3 }

/** 기준 없이 이름만 있는 목록을 더한다. 만들 양에서도 센다. */
export function addSet(plan: Plan, role: ItemSet['role'], name: string): { plan: Plan; id: string } {
  const set = setSchema.parse({ id: newId('set'), name, role, customName: true })
  const amount = amountSchema.parse({ id: newId('amount'), name, daysEach: DAYS_EACH[role], counts: set.id })
  return { plan: { ...plan, sets: [...plan.sets, set], make: { ...plan.make, amounts: [...plan.make.amounts, amount] } }, id: set.id }
}

/** 만들 양에서 같은 이름으로 세던 것도 함께 바꾼다. 거기서 따로 지은 이름은 그대로다. */
export function renameSet(plan: Plan, id: string, name: string): Plan {
  const old = plan.sets.find((set) => set.id === id)?.name
  const amounts = plan.make.amounts.map((amount) => (amount.counts === id && !amount.customName && amount.name === old ? { ...amount, name } : amount))
  return changeSet({ ...plan, make: { ...plan.make, amounts } }, id, (set) => ({ ...set, name, customName: true }))
}

/** 빈 목록만 없앤다. 서랍에 든 것이 남아 있으면 되살릴 자리가 필요하므로 그대로 둔다. */
export function removeEmptySet(plan: Plan, id: string): Plan {
  if (plan.sets.some((set) => set.id === id && set.items.length)) return plan
  return {
    ...plan,
    sets: plan.sets.filter((set) => set.id !== id),
    make: { ...plan.make, amounts: plan.make.amounts.filter((amount) => amount.counts !== id) }
  }
}

// ── 짝과 나오는 곳 ──

/** 어울리는 짝: 같은 목록 안에서 이어진 것. */
export function pairsOf(set: ItemSet, id: string, links: Connections): Item[] {
  return active(set.items).filter((item) => links.get(id)?.has(item.id))
}

export function togglePair(plan: Plan, a: string, b: string): Plan {
  return connections(plan).get(a)?.get(b) ? removeLink(plan, a, b) : addLink(plan, a, b)
}

/** 겪는 차례로 늘어놓은 레벨의 단위. 못 가는 곳은 뒤에 온다. */
export function unitsInOrder(plan: Plan): Unit[] {
  const { order, stuck } = playOrder(plan)
  return [...order, ...stuck]
}

/** 처음 얻는 곳: 겪는 차례에서 이것을 얻는 첫 단위. */
export function firstHome(plan: Plan, id: string): Unit | null {
  const { idOf } = gainPairs(plan)
  return unitsInOrder(plan).find((unit) => unit.gains.some((gain) => idOf(gain) === idOf(id))) ?? null
}

/** 적이 나오는 곳. */
export const homesOf = (plan: Plan, id: string): Unit[] => unitsInOrder(plan).filter((unit) => unit.foes.includes(id))

/** 이 단위에 적이 나오게 하거나 빼낸다. */
export function toggleHome(plan: Plan, foe: string, unitId: string): Plan {
  const unit = plan.level.units.find((one) => one.id === unitId)
  if (!unit) return plan
  const foes = unit.foes.includes(foe) ? unit.foes.filter((id) => id !== foe) : [...unit.foes, foe]
  return updatePiece(plan, 'unit', unitId, { foes })
}
