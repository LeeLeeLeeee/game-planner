import { addPiece, addUnit } from './edit'
import { SYSTEM_KIND_LABELS, tensionLabel } from './genres'
import { knownCell, placeItem, type Cell } from './grid'
import { josa } from './korean'
import { addLink, connections } from './links'
import { activePieces, updatePiece, type PieceKind, type PieceRef } from './pieces'
import { SYSTEM_KINDS, type ItemSet, type Plan, type Shape } from './plan'

// AI 후보: 무엇의 후보를 부르나, 후보의 모양, 고른 것을 기획에 넣기, 거절 기록. 후보는 고르기 전까지 기획의 조각이 아니다.

export const ADDABLE = ['similar', 'law', 'place', 'side', 'past', 'person', 'scene', 'system', 'step', 'action', 'hud', 'music', 'item', 'foe', 'unit'] as const
export type AddableKind = (typeof ADDABLE)[number]
export type IntroField = 'who' | 'does' | 'but' | 'audience' | 'unknown' | 'test'

/**
 * 무엇의 후보인가. 채우기는 빈 칸이 있으면 빈 칸만 채우고 적은 칸은 건드리지 않는다. 빈 칸이 없으면 주된 칸을 같은 뜻으로 다르게 적는다(rewriting).
 * `fields`를 적으면 그 칸들만 본다.
 */
export type IdeaTarget =
  | { do: 'add'; kind: Exclude<AddableKind, 'item' | 'foe' | 'unit'> }
  /** `setId`가 없으면 그 종류의 첫 목록. `at`은 격자에서 부른 칸이고, 후보는 모두 그 칸에 들어간다. */
  | { do: 'add'; kind: 'item' | 'foe'; setId?: string; at?: Cell }
  /** `after` 다음에 놓는다. null이면 끝. `shape`는 보고 있는 모양. */
  | { do: 'add'; kind: 'unit'; after: string | null; shape: Shape }
  | { do: 'fill'; piece: string; fields?: string[] }
  | { do: 'intro'; fields?: IntroField[] }
  | { do: 'pillar' }

/** 후보의 칸 하나. `options`가 있으면 그 가운데 하나만 된다. */
export interface IdeaPart {
  field: string
  label: string
  text: string
  options?: string[]
}

export interface Idea {
  id: string
  parts: IdeaPart[]
  /** 다르게 적기일 때만: 어떻게 다듬었나(WAYS). 이때 `basis`와 `uses`는 비고, `cost`는 다듬으면서 빠진 뜻이다. */
  way?: string
  /** 기댄 것을 적은 글과, 고르면 이을 조각의 id. */
  basis: string
  uses: string[]
  /** 포기: 더 만들거나 잃는 것. 빈 글이면 보이지 않는다. */
  cost: string
}

/** AI에게 채워 달라고 할 칸. `values`는 고를 말과 기획에 넣을 값의 짝이다. */
export interface IdeaField {
  field: string
  label: string
  /** 글자 수의 한도. */
  max: number
  guide: string
  values?: Record<string, string | number>
}

/** 화면이 대상마다 만들던 후보를 따로 들고 있을 때 쓰는 열쇠. */
export function targetKey(target: IdeaTarget): string {
  if (target.do === 'fill') return ['fill', target.piece, ...(target.fields ?? [])].join(':')
  if (target.do === 'intro') return ['intro', ...(target.fields ?? [])].join(':')
  if (target.do === 'pillar') return 'pillar'
  if (target.kind === 'unit') return `add:unit:${target.after ?? ''}`
  if (target.kind !== 'item' && target.kind !== 'foe') return `add:${target.kind}`
  return ['add', target.kind, ...(target.setId ? [target.setId] : []), ...Object.values(target.at ?? {}).sort()].join(':')
}

/** 한 줄 소개가 없으면 지어내지 않고 먼저 묻는다. 답은 그대로 소개의 세 칸에 들어간다. */
export const INTRO_QUESTIONS: { field: 'who' | 'does' | 'but'; question: string }[] = [
  { field: 'who', question: '플레이어는 누구인가요?' },
  { field: 'does', question: '무엇을 가장 자주 하나요?' },
  { field: 'but', question: '무엇이 그것을 막나요?' }
]
export const isTooEmpty = ({ intro }: Plan): boolean => ![intro.who, intro.does, intro.but].some((text) => text.trim())

// ── 칸 ──

const NAME = 14
const LINE = 45
const field = (name: string, label: string, guide: string, max = LINE): IdeaField => ({ field: name, label, max, guide })
const named = (name: string, line: string): IdeaField[] => [field('name', '이름', name, NAME), field('line', '한 줄', line)]

const INTRO_FIELDS: IdeaField[] = [
  field('who', '누가', '플레이어가 누구인지. 「~이/가」로 끝낸다. 세 칸을 이어 읽으면 한 문장이 된다', 20),
  field('does', '무엇을 하는데', '가장 자주 하는 일. 「~하는데」처럼 다음 칸으로 이어지게 끝낸다', 35),
  field('but', '무엇이 막는다', '그 일을 막거나 어렵게 하는 것. 문장을 끝맺는다', 35)
]
/** 한 줄 소개 말고 따로 부르는 칸. `fields`로 가리킬 때만 쓴다. */
const INTRO_MORE: IdeaField[] = [
  field('audience', '누가 하나', '어떤 때 어떤 사람이 하는 게임인지. 나이나 성별로 나누지 않는다', 35),
  field('unknown', '가장 모르는 것', '만들어 해 보기 전에는 답할 수 없는, 이 게임이 재미있을지를 가르는 물음 하나'),
  field('test', '해 볼 방법', '그 물음에 답할 가장 작은 판과, 무엇을 볼지')
]
const PILLAR = field('pillar', '지킬 것', '무엇을 넣고 뺄지 가르는 이 게임만의 원칙. 짧은 한 문장', 20)

/** 조각마다 AI가 채울 수 있는 글 칸. */
const PIECE_FIELDS: Record<Exclude<PieceKind, 'work'>, IdeaField[]> = {
  loop: [
    field('act', '무엇을 하면', '플레이어가 하는 일', 25), field('gain', '무엇을 얻고', '그 일로 바로 얻는 것', 25),
    field('change', '무엇이 달라지나', '얻은 것 때문에 다음에 달라지는 것', 25), field('why', '왜 또 하고 싶나', '바로 한 번 더 하고 싶어지는 까닭')
  ],
  similar: [field('name', '이름', '정말 나와 있는 게임의 이름', 40), field('same', '닮은 점', '이 게임과 닮은 점'), field('different', '다른 점', '이 게임이 다르게 하는 점')],
  law: [field('text', '규칙', '이 세계에서만 참인 것 하나. 플레이어가 눈으로 보거나 당하는 일로'), field('why', '까닭', '세계 안에서 왜 그렇게 되었나')],
  place: named('장소 이름', '거기 가면 무엇이 있고 무엇을 하게 되나'),
  side: named('세력 이름', '무엇을 원하고, 그래서 플레이어를 돕거나 막나'),
  past: named('지난 일의 이름', '언제 무슨 일이 있었고 지금 무엇이 남았나'),
  scene: [field('title', '제목', '장면의 이름', 16), field('line', '한 줄', '플레이어 앞에서 일어나는 일')],
  seed: [field('text', '심는 것', '나중에 뜻이 드러나는 것')],
  person: [field('name', '이름', '인물의 이름', NAME), field('want', '원하는 것', '이 인물이 바라는 것 하나. 「~고 싶다」로 끝낸다'), field('can', '할 수 있는 것', '이 인물이라서 할 수 있는 것 하나')],
  system: named('규칙 이름', '무엇을 하면 무엇이 어떻게 되나'),
  step: named('성장 이름', '무엇이 새로 되거나 달라지나'),
  item: [...named('이름', '쓰면 생기는 일 하나'), field('lose', '대신 잃는 것', '고르거나 쓰면 놀이에서 잃는 것')],
  foe: named('이름', '이것이 하는 짓 하나. 플레이어가 어떻게 맞서는지는 적지 않는다'),
  unit: named('이름', '여기서 플레이어가 겪는 일 하나'),
  day: named('때의 이름', '그때 하는 일'),
  action: [field('name', '행동', '플레이어가 버튼으로 하는 일', NAME)],
  hud: named('보이는 것의 이름', '플레이어가 이것을 보고 무엇을 정하나'),
  music: named('음악 이름', '어떤 소리가 들리나')
}
/** 더할 때는 카드를 짧게 두려고 덜 받는 종류. 나머지 칸은 넣은 뒤 채우기로 부른다. */
const ADD_FIELDS: Partial<Record<AddableKind, string[]>> = { law: ['text'], person: ['name', 'want'], item: ['name', 'line'] }
/** 채울 빈 칸이 없을 때 바꿀 칸. 여기 없으면 `line`. */
const MAIN_FIELDS: Partial<Record<PieceKind, string[]>> = {
  loop: ['act', 'gain', 'change', 'why'], similar: ['different'], law: ['text'], seed: ['text'], person: ['want'], action: ['name']
}

const AXIS = 'axis:'
const targetSet = (plan: Plan, role: ItemSet['role'], setId?: string): ItemSet | undefined => plan.sets.find((set) => (setId ? set.id === setId : set.role === role))

/** 목록의 기준마다 한 칸. 격자에서 후보의 뜻에 맞는 자리에 놓이게 한다. 부른 칸이 이미 정한 기준은 묻지 않는다. */
function axisFields(set: ItemSet | undefined, asked: Cell = {}): IdeaField[] {
  return (set?.axes ?? []).filter((axis) => !(axis.id in asked)).flatMap((axis) => {
    const options = axis.options.filter((option) => option.name.trim())
    if (options.length < 2) return []
    return [{ ...field(AXIS + axis.id, axis.name || '기준', '한 줄의 내용에 맞는 것'), values: Object.fromEntries(options.map((option) => [option.name, option.id])) }]
  })
}

function addFields(plan: Plan, target: Extract<IdeaTarget, { do: 'add' }>): IdeaField[] {
  const { kind } = target
  const wanted = ADD_FIELDS[kind]
  const fields = PIECE_FIELDS[kind].filter((one) => !wanted || wanted.includes(one.field))
  if (kind === 'item' || kind === 'foe') return [...fields, ...axisFields(targetSet(plan, kind, target.setId), target.at)]
  if (kind === 'system') return [...fields, { ...field('kind', '종류', '하는 일에 맞는 것. 「이김」과 「짐」은 판이나 게임이 끝나는 조건일 때만'), values: Object.fromEntries(SYSTEM_KINDS.map((one) => [SYSTEM_KIND_LABELS[one], one])) }]
  if (kind === 'unit') return [...fields, { ...field('tension', '긴장', '앞뒤와 견주어 알맞은 것'), values: Object.fromEntries([1, 2, 3, 4, 5].map((level) => [tensionLabel(plan, level), level])) }]
  return fields
}

const written = (now: Record<string, unknown>, name: string): string => String(now[name] ?? '').trim()

/** 빈 칸이 있으면 빈 칸들만. 모두 적었으면 `wanted`, 그것도 없으면 `main`. */
function chooseFields(all: IdeaField[], now: Record<string, unknown>, main: string[], wanted?: string[]): IdeaField[] {
  const pool = wanted?.length ? all.filter((one) => wanted.includes(one.field)) : all
  const blank = pool.filter((one) => !written(now, one.field))
  if (blank.length) return blank
  return wanted?.length ? pool : all.filter((one) => main.includes(one.field))
}

/** 다르게 적기 셋의 방향. AI는 이 차례대로 답한다. */
export const WAYS = ['더 또렷하게', '플레이어가 겪는 일로', '더 짧고 날카롭게'] as const

/** 채울 칸이 모두 이미 적혀 있으면 그 글들. 이때 후보는 같은 뜻을 다르게 적은 것이다. 더하기와 빈 칸 채우기는 빈 목록. */
export function rewriting(plan: Plan, target: IdeaTarget): IdeaPart[] {
  if (target.do === 'add') return []
  const now: Record<string, unknown> = target.do === 'fill' ? { ...activePieces(plan).get(target.piece)?.piece } : { ...plan.intro }
  const parts = ideaFields(plan, target).map((one) => ({ field: one.field, label: one.label, text: written(now, one.field) }))
  return parts.every((part) => part.text) ? parts : []
}

const pieceFields = (kind: PieceKind): IdeaField[] => (kind === 'work' ? [] : PIECE_FIELDS[kind])

/** 이 대상의 후보가 채울 칸들. 채울 것이 없거나 대상이 사라졌으면 빈 목록이다. 이때는 단추를 보이지 않는다. */
export function ideaFields(plan: Plan, target: IdeaTarget): IdeaField[] {
  if (target.do === 'add') return addFields(plan, target)
  if (target.do === 'pillar') return [PILLAR]
  if (target.do === 'intro') return chooseFields(target.fields ? [...INTRO_FIELDS, ...INTRO_MORE] : INTRO_FIELDS, { ...plan.intro }, ['who', 'does', 'but'], target.fields)
  const ref = activePieces(plan).get(target.piece)
  if (!ref) return []
  return chooseFields(pieceFields(ref.kind), { ...ref.piece }, MAIN_FIELDS[ref.kind] ?? ['line'], target.fields)
}

// ── 기획에 넣기 ──

export type Applied =
  | {
      ok: true
      plan: Plan
      /** 넣거나 고친 조각. 소개와 지킬 것은 null. */
      id: string | null
      /** 되돌리기에 보일 한 줄. */
      label: string
      /** 넣기는 했지만 사람에게 알릴 것. */
      notice: string | null
    }
  | { ok: false; reason: string }

/**
 * 후보를 「지금」 기획에 짐작으로 넣고, 기댄 조각과 잇는다. 사람이 글을 고친 후보도 그대로 받는다.
 * 다르게 적기는 뜻이 그대로이므로 확신과 이음을 건드리지 않는다.
 */
export function applyIdea(plan: Plan, target: IdeaTarget, idea: Idea): Applied {
  const label = `AI 후보 「${idea.parts[0]?.text ?? ''}」${idea.way ? '로 다르게 적음' : ' 넣음'}`
  if (target.do === 'add') return addIdea(plan, target, idea, label)
  const texts = Object.fromEntries(idea.parts.map((part) => [part.field, part.text.trim()]))
  if (target.do !== 'fill') return { ok: true, plan: { ...plan, intro: { ...plan.intro, ...texts } }, id: null, label, notice: null }
  const ref = activePieces(plan).get(target.piece)
  if (!ref) return { ok: false, reason: '채우려던 것이 그사이 기획에서 빠졌습니다. 서랍에서 되살리면 넣을 수 있습니다.' }
  const filled = updatePiece(plan, ref.kind, ref.piece.id, { ...texts, conf: idea.way ? ref.piece.conf : 'guess' })
  return { ok: true, plan: linkUses(filled, ref.piece.id, idea.uses), id: ref.piece.id, label, notice: null }
}

function addIdea(plan: Plan, target: Extract<IdeaTarget, { do: 'add' }>, { parts, uses }: Idea, label: string): Applied {
  const { kind } = target
  const values = valuesOf(plan, target, parts)
  if (kind === 'item' || kind === 'foe') return addToSet(plan, target, values, uses, label)
  if (kind === 'unit') {
    const isGone = target.after !== null && !activePieces(plan).has(target.after)
    const shape = plan.level.shapes.includes(target.shape) ? target.shape : plan.level.shapes[0]
    const added = addUnit(plan, shape, isGone ? null : target.after, values)
    const notice = isGone ? `뒤에 놓으려던 ${josa(plan.words.unit, '이', '가')} 그사이 빠져서 끝에 넣었습니다.` : null
    return { ok: true, plan: linkUses(added.plan, added.id, uses), id: added.id, label, notice }
  }
  const added = addPiece(plan, kind, values)
  return { ok: true, plan: linkUses(added.plan, added.id, uses), id: added.id, label, notice: null }
}

/** 목록에 넣는다. 부른 칸이 그사이 없어졌으면 남은 기준의 자리에만 놓는다. */
function addToSet(plan: Plan, { kind, setId, at = {} }: Extract<IdeaTarget, { kind: 'item' | 'foe' }>, values: Record<string, unknown>, uses: string[], label: string): Applied {
  const set = targetSet(plan, kind, setId)
  if (setId && !set) return { ok: false, reason: '넣으려던 목록이 그사이 없어졌습니다.' }
  const cell = set ? knownCell(set, at) : {}
  const isGone = Object.keys(cell).length < Object.keys(at).length
  const added = addPiece(plan, kind, values, setId)
  const placed = placeItem(added.plan, added.id, cell)
  return { ok: true, plan: linkUses(placed, added.id, uses), id: added.id, label, notice: isGone ? '놓으려던 칸이 그사이 없어져서 「아직 자리 없음」에 넣었습니다.' : null }
}

/** 고르는 칸은 그 말에 맞는 값으로 바꾼다. 그사이 없어진 기준과 칸은 버린다. */
function valuesOf(plan: Plan, target: Extract<IdeaTarget, { do: 'add' }>, parts: IdeaPart[]): Record<string, unknown> {
  const fields = new Map(addFields(plan, target).map((one) => [one.field, one]))
  const values: Record<string, unknown> = {}
  const at: Record<string, unknown> = {}
  for (const { field: name, text } of parts) {
    const known = fields.get(name)
    if (!known) continue
    const value = known.values ? known.values[text] : text.trim()
    if (value === undefined) continue
    if (name.startsWith(AXIS)) at[name.slice(AXIS.length)] = value
    else values[name] = value
  }
  return Object.keys(at).length ? { ...values, at } : values
}

/** 기댄 것에서 새것으로 잇는다. 이미 이어졌거나 그사이 빠진 것은 건너뛴다. */
function linkUses(plan: Plan, id: string, uses: string[]): Plan {
  const known = activePieces(plan)
  const joined = connections(plan).get(id)
  return uses.filter((use) => known.has(use) && !joined?.has(use)).reduce((linked, use) => addLink(linked, use, id), plan)
}

// ── 거절 ──

export const DECLINE_REASONS = ['이 게임 느낌이 아님', '만들기 벅참', '이미 비슷한 것이 있음'] as const
export type Declined = Plan['declined'][number]

/** 후보를 한 줄로 부르는 말: 「이름: 한 줄」. 고르는 칸은 뺀다. */
export const ideaText = ({ parts }: Pick<Idea, 'parts'>): string => parts.filter((part) => !part.options).map((part) => part.text.trim()).filter(Boolean).join(': ')

/** 거절한 것의 종류: 조각의 종류, 'intro', 'pillar'. */
function targetKind(plan: Plan, target: IdeaTarget): string {
  if (target.do === 'add') return target.kind
  if (target.do !== 'fill') return target.do
  return findKind(activePieces(plan), target.piece)
}
const findKind = (pieces: Map<string, PieceRef>, id: string): string => pieces.get(id)?.kind ?? 'fill'

/** 「이건 아님」을 기획에 남긴다. 다음 후보의 조건이 된다. 같은 것을 다시 거절하면 까닭만 바꾼다. */
export function declineIdea(plan: Plan, target: IdeaTarget, idea: Idea, why: string): Plan {
  const entry: Declined = { kind: targetKind(plan, target), text: ideaText(idea), why: why.trim() }
  return { ...plan, declined: [...removeDeclined(plan, entry).declined, entry] }
}

export const removeDeclined = (plan: Plan, { kind, text }: Pick<Declined, 'kind' | 'text'>): Plan =>
  ({ ...plan, declined: plan.declined.filter((old) => old.kind !== kind || old.text !== text) })
