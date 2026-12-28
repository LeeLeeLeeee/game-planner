import { FIRST_KEY, LOOP_TAGS, START_DAYS } from './blank'
import type { RoomSketch } from './game'
import { VIEW_LABELS } from './genres'
import { doorText } from './goal'
import { DAYS_EACH, hasInitialAxes } from './grid'
import { minutesText } from './korean'
import { activeDoors, forkText, startUnit } from './level'
import { HUD_LABELS } from './look'
import { countOf, doneProgress, isSource, SOURCES } from './make'
import { active, pieceName, type PieceRef } from './pieces'
import { planSchema, type Action, type Hud, type Item, type ItemSet, type Loop, type Plan, type Unit, type View } from './plan'

// 기획서와 AI 요약이 같은 칸을 읽는다. 조각을 가리킬 때만 이름과 번호를 달리 쓴다.
export const noted = (label: string, value: string): string => (value ? `${label}: ${value}` : '')

export function introLines({ intro, words, look }: Plan): string[] {
  return [
    noted('1회 플레이 시간', minutesText(intro.sessionMinutes)),
    noted('총 플레이 시간', intro.totalMinutes ? minutesText(intro.totalMinutes) : ''),
    noted('가장 걱정되는 점', intro.unknown), noted('테스트 방법', intro.test), noted('테스트 결과', intro.tested),
    noted('이 게임에서 쓰는 말', `레벨의 단위는 「${words.unit}」, 상대하는 것은 「${words.foe}」, 얻는 것은 「${words.item}」`),
    noted('화면', `${look.width}×${look.height}, ${VIEW_LABELS[look.view]}, 주인공 키는 화면 높이의 ${look.heroPercent}%`)
  ].filter(Boolean)
}

export const writtenLoops = ({ intro }: Plan): Loop[] => intro.loops.filter((loop, index) =>
  !loop.out && (loop.act || loop.gain || loop.change || loop.why || (loop.tag && loop.tag !== LOOP_TAGS[index])))

export const writtenActions = ({ look }: Plan): Action[] => active(look.actions).filter((action) =>
  action.name || action.pad || action.ability || (action.key && action.key !== FIRST_KEY))

export function loopText(loop: Loop): string {
  const steps = loop.act && loop.gain && loop.change
    ? [loop.act, loop.gain, loop.change].join(' → ')
    : [noted('행동', loop.act), noted('얻는 것', loop.gain), noted('달라지는 것', loop.change)].filter(Boolean).join(', ')
  return [noted('반복 주기', loop.tag), steps, noted('또 하고 싶은 이유', loop.why)].filter(Boolean).join('. ')
}

export const inDeckGenre = (plan: Plan, role: ItemSet['role']): boolean =>
  role === 'item' && plan.genres.includes('deckbuilder')

export function deckSummary(plan: Plan, set: ItemSet): string {
  if (!inDeckGenre(plan, set.role)) return ''
  const items = active(set.items)
  const total = items.reduce((sum, item) => sum + (item.startCopies ?? 0), 0)
  // 유물처럼 덱에 넣지 않는 목록에는 0장을 적지 않는다.
  return total ? `${items.length}종 · 시작 덱 ${total}장` : ''
}

export const deckCount = (plan: Plan, set: ItemSet, item: Item): string =>
  deckSummary(plan, set) ? `시작 덱 ${item.startCopies ?? 0}장` : ''

export const itemSeasonLabel = (plan: Plan): string => plan.genres.includes('farming') ? '심는 철' : '쓰는 철'

export function itemSeasonText(plan: Plan, set: ItemSet, item: Item): string {
  if (!item.seasonIds?.length || set.role !== 'item' || !plan.level.shapes.includes('days')) return ''
  const names = plan.level.seasons.filter(({ id }) => item.seasonIds?.includes(id)).map(({ name }) => name || '이름 없음')
  return names.length ? `${itemSeasonLabel(plan)} ${names.join(', ')}` : ''
}

export function criteria(plan: Plan, set: ItemSet): string[] {
  if (!active(set.items).length && hasInitialAxes(set, plan.genres[0])) return []
  const axes = set.axes.map((axis) => noted('기준', [axis.name, axis.options.map((option) => option.name).filter(Boolean).join(', ')].filter(Boolean).join(' · ')))
  return [deckSummary(plan, set), ...axes].filter(Boolean)
}

export const cellOf = (set: ItemSet, item: Item): string =>
  set.axes.flatMap((axis) => axis.options.filter((option) => option.id === item.at[axis.id] && option.name).map((option) => `${axis.name} ${option.name}`)).join(', ')

export function unitDetails({ level }: Plan, unit: Unit): string[] {
  const { regions, days, time } = unit.byShape
  const rows: string[] = []
  if (level.shapes.includes('regions') && regions) {
    for (const todo of regions.todos) {
      if (todo.text.trim()) rows.push(noted(todo.kind === 'story' ? '이야기' : '할 일', todo.text))
    }
  }
  if (level.shapes.includes('time')) rows.push(`도구 고르기 ${time?.picks ?? 0}회`)
  if (level.shapes.includes('days') && days) {
    const season = level.seasons.find((one) => one.id === days.season)
    rows.push(noted('계절', season?.name ?? ''), noted('날씨', days.sky), `번 돈 ${days.income}, 쓴 돈 ${days.spend}`)
  }
  return rows.filter(Boolean)
}

export function levelNotes(plan: Plan, order: Unit[], refs: (ids: string[]) => string): string[] {
  const { shapes, seasons, startingMoney } = plan.level
  const start = shapes[0] === 'days' ? order[0] : startUnit(plan)
  const first = shapes[0] !== 'fork' && start ? refs([start.id]) : ''
  const names = shapes.includes('days') ? seasons.map((season) => season.name).filter(Boolean) : []
  // 둘째 모양은 본문의 진행 순서를 바꾸지 않고 갈래와 확률만 따로 적는다.
  const branches = shapes[1] === 'fork' ? forkText(plan, (_, title, branch) => branch ? '' : title, '').filter(Boolean) : []
  const money = shapes.includes('days') && startingMoney ? noted('시작 자금', String(startingMoney)) : ''
  return [noted('시작', first), noted('계절 순서', names.join(' → ')), money, ...branches].filter(Boolean)
}

export function doorLines(plan: Plan, pieces: Map<string, PieceRef>, refs: (ids: string[]) => string): string[] {
  return activeDoors(plan).map((door) => {
    const condition = doorText(door, pieces)
    return `${refs([door.a])} ${door.opens ? '→' : '↔'} ${refs([door.b])}${condition ? ` (${condition} 필요)` : ''}`
  })
}

export function sketchText(view: View, sketch?: RoomSketch): string {
  return sketch ? `방 스케치: ${view === 'side' ? '발판' : '도형'} ${sketch.blocks.length}개를 그려 둠` : ''
}

export function actionText(action: Action): string {
  const keys = [action.key, action.pad && `패드 ${action.pad}`].filter(Boolean).join(', ')
  return [action.name || '행동 미정', keys && `(${keys})`, action.ability && '플레이 중 얻는 능력'].filter(Boolean).join(' ')
}

export const hudText = (hud: Hud): string => `${HUD_LABELS[hud.shape]} · 가로 ${hud.x}%, 세로 ${hud.y}%`

export function amountLines(plan: Plan): string[] {
  const { make } = plan
  const rows: string[] = []
  for (const amount of make.amounts) {
    const { counts, daysEach, done, said, recorded } = amount
    const count = countOf(plan, amount)
    // 인물이 없을 때 작업일 계산에만 넣는 가상의 주인공은 기획에서 정한 분량이 아니다.
    const assumed = counts === 'people' && amount.count === null && !active(plan.story.people).length
    if ((!count || assumed) && !done && !said && !recorded && daysEach === initialDays(plan, counts)) continue
    const unit = isSource(counts) ? SOURCES[counts].unit : '개'
    const { done: doneHere, marked, unnamed } = doneProgress(plan, amount)
    const names = marked.map(pieceName)
    if (unnamed) names.push(`${unnamed}개는 어느 것인지 안 정함`)
    rows.push(`${amount.name} ${count}${unit}, 하나에 ${daysEach}일, 완료 ${doneHere}${unit}${names.length ? ` (${names.join(', ')})` : ''}`)
  }
  if (!rows.length && !make.due && make.daysPerWeek === planSchema.shape.make.parse(undefined).daysPerWeek) return []
  return [[`주 ${make.daysPerWeek}일`, make.due && `목표일 ${make.due}`].filter(Boolean).join(', '), ...rows]
}

function initialDays(plan: Plan, counts: string | null): number | undefined {
  if (!counts) return START_DAYS.manual
  if (counts === 'people' || counts === 'units') return START_DAYS[counts]
  if (isSource(counts)) return SOURCES[counts].daysEach
  const set = plan.sets.find((one) => one.id === counts)
  return set && DAYS_EACH[set.role]
}

export function workGroups({ make }: Plan): [string, string[]][] {
  const work = active(make.work)
  const rows = (when: 'now' | 'next' | 'never') => work.filter((one) => one.when === when)
    .map((one) => [one.name || '작업 이름 미정', `${one.days}일`, one.clash && '기획 원칙과 충돌'].filter(Boolean).join(' · '))
  return [['이번에 만들 것', rows('now')], ['다음 게임으로', rows('next')], ['만들지 않기로 한 것', rows('never')]]
}
