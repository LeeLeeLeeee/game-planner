import { activeUnits } from './level'
import type { GameView } from './match'
import { active, findPiece, updatePiece, type PieceRef } from './pieces'
import { putBack, takeOut } from './edit'
import { newId } from './id'
import { amountSchema, type Amount, type Plan, type Work } from './plan'

// 만들 양을 개수와 짐작한 날수로 센다. 「다시 볼 것」과 「만들 양」 화면이 같은 셈을 쓴다.

/** 인물, 단위, 목록 말고도 기획에서 셀 수 있는 것. `daysEach`는 앱의 짐작이다. */
export const SOURCES = {
  places: { name: '배경', unit: '곳', daysEach: 3 },
  actions: { name: '주인공 동작', unit: '가지', daysEach: 1 },
  music: { name: '음악', unit: '곡', daysEach: 2 },
  words: { name: '대사 (백 자)', unit: '백 자', daysEach: 0.1 }
} as const
export type Source = keyof typeof SOURCES
export const isSource = (counts: string | null): counts is Source => counts !== null && Object.hasOwn(SOURCES, counts)

/** 이 양이 세는 조각들. 그림 없이 쓰기로 한 것은 뺀다. 조각으로 세지 않는 양은 빈 목록이다. */
export function piecesOf(plan: Plan, { counts }: Amount): PieceRef[] {
  const refs = (list: { id: string; out: boolean; noArt?: boolean }[]): PieceRef[] =>
    active(list).filter((piece) => !piece.noArt).flatMap(({ id }) => findPiece(plan, id) ?? [])
  if (counts === 'units') return refs(plan.level.units)
  if (counts === 'people') return refs(plan.story.people)
  if (counts === 'places') return refs(plan.world.places)
  if (counts === 'actions') return refs(plan.look.actions)
  if (counts === 'music') return refs(plan.look.music)
  return refs(plan.sets.find((set) => set.id === counts)?.items ?? [])
}

/** 기획에 적은 것에서 센 개수. */
export function plannedCount(plan: Plan, amount: Amount): number {
  if (amount.counts === 'words') return Math.ceil(active(plan.story.scenes).reduce((sum, scene) => sum + scene.words, 0) / 100)
  // 인물이 없는 게임에도 움직이는 주인공은 하나 있다.
  if (amount.counts === 'people' && !active(plan.story.people).length) return 1
  return piecesOf(plan, amount).length
}

/** 이번에 만들 개수. 사람이 적은 것이 없으면 기획에 있는 것을 센다. */
export const countOf = (plan: Plan, amount: Amount): number => amount.count ?? plannedCount(plan, amount)

/** 옛 기획의 완료 칸과 숫자를 고칠 때 모두 화면에 보이는 순서를 쓴다. */
export function rowPieces(plan: Plan, amount: Amount, view: GameView | null): PieceRef[] {
  const made = (ref: PieceRef): number => Number(view?.made.get(ref.piece.id)?.state === 'inGame')
  const pieces = piecesOf(plan, amount).sort((a, b) => made(b) - made(a))
  // 직접 정한 개수가 적어도 완료한 조각은 보이게 한다.
  if (amount.count === null || amount.count >= pieces.length || !amount.doneIds) return pieces
  const done = new Set(amount.doneIds)
  return pieces.sort((a, b) => Number(done.has(b.piece.id)) - Number(done.has(a.piece.id)))
}

/** 이름을 채워도 완료 수는 그대로다. 총수를 줄이면 그 안에서 이름을 정한 것부터 센다. */
export function doneProgress(plan: Plan, amount: Amount): { done: number; marked: PieceRef[]; unnamed: number } {
  const count = countOf(plan, amount)
  if (!amount.doneIds) return { done: Math.min(count, amount.done), marked: [], unnamed: 0 }
  const ids = new Set(amount.doneIds)
  const marked = piecesOf(plan, amount).filter(({ piece }) => ids.has(piece.id)).slice(0, count)
  const unnamed = Math.min(amount.doneUnnamed ?? 0, count - marked.length)
  return { done: marked.length + unnamed, marked, unnamed }
}

export const doneCount = (plan: Plan, amount: Amount): number => doneProgress(plan, amount).done

/** 완료 수를 조각에 배정한다. 미룬 조각의 표시는 건드리지 않는다. */
function assignDone(plan: Plan, amount: Amount, view: GameView | null, answer?: { id: string; done: boolean }): Amount {
  const ids = rowPieces(plan, amount, view).map(({ piece }) => piece.id)
  if (!ids.length && !amount.doneIds) return amount
  const active = new Set(ids)
  const kept = (amount.doneIds ?? []).filter((id) => !active.has(id))
  const marked = new Set(amount.doneIds)
  const order = ids.filter((id) => id !== answer?.id).sort((a, b) => Number(marked.has(b)) - Number(marked.has(a)))
  if (answer?.done) order.unshift(answer.id)
  // 어느 것인지 정하지 않은 채 수만 고치면 이미 정한 이름만 남긴다.
  const choices = amount.doneUnnamed ? order.filter((id) => marked.has(id)) : order
  const chosen = choices.slice(0, amount.done)
  const limit = amount.doneUnnamed ? amount.done : Math.max(0, countOf(plan, amount) - ids.length)
  const extra = Math.min(amount.done - chosen.length, limit)
  return { ...amount, doneIds: [...kept, ...chosen], doneUnnamed: extra || undefined }
}

/** 이름보다 완료 수가 많으면 새 이름에 완료 표시가 붙기 전에 따로 기록한다. */
function recordUnnamed(plan: Plan, amount: Amount): Amount {
  if (amount.doneIds || !amount.done || !amount.counts || amount.counts === 'words') return amount
  const pieces = piecesOf(plan, amount)
  if (amount.done <= pieces.length || amount.done > countOf(plan, amount)) return amount
  return { ...amount, doneIds: pieces.map(({ piece }) => piece.id), doneUnnamed: amount.done - pieces.length }
}

/** 옛 앱에서 마지막으로 저장한 완료 수를 따른다. 열기만 하면 파일은 그대로 둔다. */
export function restoreDone(plan: Plan, amount: Amount): Amount {
  if (!amount.doneIds) return recordUnnamed(plan, amount)
  // 빈칸이 줄어 더는 세지 않던 완료분은 총수를 늘려도 돌아오지 않게 한다.
  const blanks = Math.max(0, countOf(plan, amount) - piecesOf(plan, amount).length)
  if ((amount.doneUnnamed ?? 0) > blanks && amount.done === doneCount(plan, { ...amount, doneUnnamed: blanks })) {
    return { ...amount, doneUnnamed: blanks || undefined }
  }
  if (amount.done === doneCount(plan, amount)) return amount
  // 개별 표시를 모르던 앱에서 수만 고쳤으면 처음 미룰 때 다시 묻는다.
  return recordUnnamed(plan, { ...amount, doneIds: undefined, doneUnnamed: undefined })
}

/** 이름을 처음 정할 때는 미지정 완료분부터 옮긴다. 미룬 조각의 표시는 유지한다. */
export function toggleDone(plan: Plan, amount: Amount, id: string, view: GameView | null): Plan {
  const marked = new Set(amount.doneIds ?? rowPieces(plan, amount, view).slice(0, amount.done).map(({ piece }) => piece.id))
  let unnamed = amount.doneUnnamed ?? 0
  if (!marked.delete(id)) {
    marked.add(id)
    unnamed = Math.max(0, unnamed - 1)
  }
  return updateAmount(plan, amount.id, { doneIds: [...marked], doneUnnamed: unnamed || undefined })
}

/** 이 양에 남은 날수. */
export const amountDays = (plan: Plan, amount: Amount): number => (countOf(plan, amount) - doneCount(plan, amount)) * amount.daysEach

const workNow = (plan: Plan): Work[] => active(plan.make.work).filter((one) => one.when === 'now')

/** 앞으로 일할 날수. */
export const daysLeft = (plan: Plan): number =>
  plan.make.amounts.reduce((sum, amount) => sum + amountDays(plan, amount), 0) + workNow(plan).reduce((sum, one) => sum + one.days, 0)

const after = (plan: Plan, today: Date, days: number): Date =>
  new Date(today.getFullYear(), today.getMonth(), today.getDate() + Math.ceil((days / plan.make.daysPerWeek) * 7))

export const endDate = (plan: Plan, today: Date): Date => after(plan, today, daysLeft(plan))

/** 날수가 어긋나는 폭. 게임에 만든 기록으로 센 것은 좁게, 짐작은 넓게 잡는다. */
const SPREAD = { recorded: { least: 0.85, most: 1.25 }, guess: { least: 0.7, most: 1.5 } }

/** 끝나는 때의 폭. endDate는 늘 이 사이에 있다. */
export function endRange(plan: Plan, today: Date): { from: Date; to: Date } {
  const recorded = plan.make.amounts.filter((amount) => amount.recorded).reduce((sum, amount) => sum + amountDays(plan, amount), 0)
  const guessed = daysLeft(plan) - recorded
  const at = (side: 'least' | 'most'): Date => after(plan, today, recorded * SPREAD.recorded[side] + guessed * SPREAD.guess[side])
  return { from: at('least'), to: at('most') }
}

/** 「2027년 3월에서 5월 사이」. */
export function betweenText({ from, to }: { from: Date; to: Date }): string {
  const [year, month] = [from.getFullYear(), from.getMonth() + 1]
  if (year !== to.getFullYear()) return `${year}년 ${month}월에서 ${to.getFullYear()}년 ${to.getMonth() + 1}월 사이`
  return month === to.getMonth() + 1 ? `${year}년 ${month}월쯤` : `${year}년 ${month}월에서 ${to.getMonth() + 1}월 사이`
}

const DAY = 86_400_000
export const daysBetween = (from: Date, to: Date): number => Math.round((to.getTime() - from.getTime()) / DAY)

/** 달력의 날수를 부르는 말. */
export function spanText(days: number): string {
  if (days < 7) return `${days}일`
  return days > 45 ? `${Math.round(days / 30)}달` : `${Math.round(days / 7)}주`
}

export const dueDate = ({ make }: Plan): Date | null => (make.due ? new Date(`${make.due}T00:00`) : null)

/** 끝내려는 날보다 늦는 날수. 정한 날이 없거나 한 주 안쪽이면 0. */
export function lateDays(plan: Plan, today: Date): number {
  const due = dueDate(plan)
  if (!due || !activeUnits(plan).length) return 0
  const late = daysBetween(due, endDate(plan, today))
  return late < 7 ? 0 : late
}

const WHEN_BY_MONTH = ['초', '초', '봄', '봄', '봄', '여름', '여름', '여름', '가을', '가을', '가을', '말']

/** 「2027년 봄쯤」. 날수가 짐작이라 날짜로 말하지 않는다. 겨울은 해가 걸쳐 헷갈리므로 초와 말로 말한다. */
export function aboutWhen(date: Date): string {
  return `${date.getFullYear()}년 ${WHEN_BY_MONTH[date.getMonth()]}쯤`
}

// ── 나누고 고치기 ──

export type When = Work['when']

/** 할 일은 칸만 바꾸고, 기획의 조각은 서랍에 넣거나 되살린다. */
export function sortInto(plan: Plan, id: string, when: When, finished?: boolean, view: GameView | null = null): Plan {
  const ref = findPiece(plan, id)
  if (!ref || whenOf(ref) === when) return plan
  if (ref.kind === 'work') return updatePiece(plan, 'work', id, { when })
  const next = when === 'now' ? putBack(plan, id) : takeOut(plan, id, when === 'next')
  const amount = amountFor(plan, ref)
  if (!amount) return next
  const planned = plannedCount(plan, amount)
  const change = plannedCount(next, amount) - planned
  if (!change && ref.piece.out && when !== 'now') return next
  // 개수만 적힌 줄은 옮기기 전의 순서와 답으로 완료한 조각을 정한다.
  const recorded = !ref.piece.out && !amount.doneIds && amount.done > 0
    ? assignDone(plan, amount, view, finished === undefined ? undefined : { id, done: finished })
    : amount
  // 개수를 기획보다 적게 정한 줄은 그 개수를 유지한다.
  const count = amount.count !== null && amount.count >= planned ? amount.count + change : amount.count
  return updateAmount(next, amount.id, { count, doneIds: recorded.doneIds, doneUnnamed: recorded.doneUnnamed })
}

/** 이 조각이 든 칸. 서랍에 든 것은 다음 게임으로 미룬 것이 아니면 버린 것이다. */
export function whenOf({ kind, piece }: PieceRef): When {
  if (kind === 'work') return piece.when
  if (!piece.out) return 'now'
  return piece.later ? 'next' : 'never'
}

/** 이 조각을 세는 양. 서랍에 든 것도 찾는다. */
export const amountFor = (plan: Plan, { kind, piece }: PieceRef): Amount | undefined => {
  const counts = kind === 'unit' ? 'units' : kind === 'person' ? 'people' : kind === 'place' ? 'places' : kind === 'action' ? 'actions' : kind === 'music' ? 'music'
    : plan.sets.find((set) => set.items.some((item) => item.id === piece.id))?.id
  return counts === undefined ? undefined : plan.make.amounts.find((amount) => amount.counts === counts)
}

export function updateAmount(plan: Plan, id: string, values: Partial<Amount>, view: GameView | null = null): Plan {
  const amounts = plan.make.amounts.map((amount) => {
    if (amount.id !== id) return amount
    let next = { ...amount, ...values }
    if (values.name !== undefined) next.customName = true
    if (values.done !== undefined) {
      next.done = Math.min(countOf(plan, next), values.done)
      next = next.doneIds ? assignDone(plan, next, view) : recordUnnamed(plan, next)
    }
    return next.doneIds ? { ...next, done: doneCount(plan, next) } : next
  })
  return { ...plan, make: { ...plan.make, amounts } }
}

/** 개수를 정한다. 기획에서 센 것과 같으면 적지 않고 기획을 따라간다. */
export function setCount(plan: Plan, amount: Amount, count: number): Plan {
  const isPlanned = amount.counts !== null && count === plannedCount(plan, amount)
  return updateAmount(plan, amount.id, { count: isPlanned ? null : count })
}

/** 기획에 적었는데 어느 양도 세지 않는 것. */
export const uncounted = (plan: Plan): { source: Source; count: number }[] =>
  (Object.keys(SOURCES) as Source[]).filter((source) => !plan.make.amounts.some((amount) => amount.counts === source))
    .map((source) => ({ source, count: plannedCount(plan, amountOfSource(source)) })).filter(({ count }) => count > 0)

const amountOfSource = (source: Source): Amount => amountSchema.parse({ id: newId('amount'), name: SOURCES[source].name, daysEach: SOURCES[source].daysEach, counts: source })
export const countSource = (plan: Plan, source: Source): Plan => ({ ...plan, make: { ...plan.make, amounts: [...plan.make.amounts, amountOfSource(source)] } })
export const removeAmount = (plan: Plan, id: string): Plan => ({ ...plan, make: { ...plan.make, amounts: plan.make.amounts.filter((amount) => amount.id !== id) } })

// ── 게임에 만든 기록 ──

export interface MadeRecord { count: number; from: Date; to: Date; daysEach: number }

/** 게임에 넣은 것들의 날짜로 센 속도. 만드는 중이던 날을 겹치지 않게 세어 개수로 나눈다. 하나로는 속도를 알 수 없어 둘부터 센다. */
export function madeRecord(plan: Plan, view: GameView | null, amount: Amount): MadeRecord | null {
  const spans = piecesOf(plan, amount).flatMap(({ piece }) => {
    const made = view?.made.get(piece.id)
    const dates = made?.state === 'inGame' ? (made.asset ?? made.room)?.dates : undefined
    return dates ? [{ from: dayOf(dates.from), to: dayOf(dates.to) }] : []
  }).sort((a, b) => a.from - b.from)
  if (spans.length < 2) return null
  let [days, last] = [0, -Infinity]
  for (const { from, to } of spans) {
    days += Math.max(0, to - Math.max(from - 1, last))
    last = Math.max(last, to)
  }
  // 한 주를 넘으면 쉬는 날이 섞여 있다.
  const worked = days < 7 ? days : (days * plan.make.daysPerWeek) / 7
  return { count: spans.length, from: dateOf(spans[0].from), to: dateOf(last), daysEach: Math.max(0.1, Math.round((worked / spans.length) * 10) / 10) }
}

const dayOf = (time: string): number => {
  const date = new Date(time)
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY)
}
const dateOf = (day: number): Date => {
  const date = new Date(day * DAY)
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/** 이 양의 조각 가운데 이은 게임에 있는 개수. 조각으로 세지 않거나 게임에서 볼 수 없는 양은 null. */
export function inGameCount(plan: Plan, view: GameView | null, amount: Amount): number | null {
  const seen = piecesOf(plan, amount).flatMap(({ piece }) => view?.made.get(piece.id) ?? [])
  return seen.length ? seen.filter((made) => made.state === 'inGame').length : null
}
