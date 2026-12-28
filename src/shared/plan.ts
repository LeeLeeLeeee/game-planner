import { z } from 'zod'
import { whyUnreadable } from './unreadable'

// 기획 파일(plan.json)의 형식.
//
// - 모르는 칸은 지우지 않는다. 모든 묶음이 looseObject라 읽고 쓰면 그대로 돌아온다. 고칠 때는 `{ ...조각, 바꿀 칸 }`으로 쓴다.
// - 빠진 칸은 기본값으로 채운다. 사람이나 AI 에이전트가 일부만 적은 파일도 열린다.
// - 조각의 id는 기획 안에서 하나뿐이고 바뀌지 않는다. 조각끼리는 id로만 가리킨다.
// - 뺀 조각은 지우지 않고 `out: true`로 둔다(서랍). 가리키던 id도 그대로 두므로 되살리면 이음이 돌아온다.

/** 지금 형식 번호. 이보다 큰 번호의 파일은 열지 않는다. */
export const PLAN_FORMAT = 1

const text = z.string().default('')
const ids = z.array(z.string()).default([])
const nullableId = z.string().nullable().default(null)
const flag = z.boolean().default(false)
const amount = z.number().min(0)

/** 사람이 매기는 확신: 짐작 → 해 봄 → 정함. */
export const CONFIDENCES = ['guess', 'tried', 'decided'] as const
export const SHAPES = ['time', 'stages', 'fork', 'regions', 'days', 'rooms', 'free'] as const
export const GENRES = [
  'survivors', 'roguelite', 'deckbuilder', 'sidescroller', 'puzzle', 'metroidvania',
  'rpg', 'adventure', 'management', 'farming', 'survival'
] as const
/** 긴장 다섯 단계를 부르는 말의 묶음: 싸움, 일, 이야기, 생각. */
export const TENSION_WORDS = ['fight', 'work', 'story', 'think'] as const
export const FIRST_IDEAS = ['play', 'story', 'world', 'person', 'picture', 'similar'] as const
export const AREAS = ['intro', 'world', 'story', 'people', 'rules', 'sets', 'level', 'look', 'make'] as const
export const SCENE_KINDS = ['scene', 'plant', 'peak', 'ending'] as const
export const SYSTEM_KINDS = ['fight', 'resource', 'time', 'growth', 'win', 'lose', 'keep', 'relation'] as const
/** 재미의 고리 하나의 세 칸: 무엇을 하면, 무엇을 얻고, 무엇이 달라지나. */
export const LOOP_PARTS = ['act', 'gain', 'change'] as const
/** 화면에 늘 보이는 것의 모습: 막대, 수, 그림 여러 개, 글, 작은 지도. */
export const HUD_SHAPES = ['bar', 'number', 'icons', 'text', 'map'] as const
export const VIEWS = ['side', 'top', 'angled'] as const
/** 방의 목표: 모아서 도착하기, 글로만 적은 것. */
export const GOAL_KINDS = ['collect', 'note'] as const
/** 문을 여는 방법: 적을 모두 물리치기, 열쇠, 스위치. */
export const DOOR_OPENS = ['enemy-clear', 'key', 'switch'] as const

/** 모든 조각이 가진 칸. `out`은 서랍에 넣었다는 뜻이다. */
const piece = {
  id: z.string().min(1),
  conf: z.enum(CONFIDENCES).default('guess'),
  out: flag,
  /** 서랍에 든 까닭이 다음 게임으로 미룬 것임. */
  later: z.boolean().optional()
}
const named = { ...piece, name: text, line: text }
/** 사람이 직접 이은 aixel 에셋(assetId). 만들 때 남은 표시로 안 것은 적지 않는다. */
const asset = nullableId
/** 그림을 만들지 않고 쓰는 조각. 만들 것으로 세지 않는다. */
const noArt = flag

// ── 소개와 핵심 재미 ──
export const loopSchema = z.looseObject({
  ...piece,
  /** 몇 초, 한 판, 며칠. */
  tag: text,
  act: text,
  gain: text,
  change: text,
  /** 왜 또 하고 싶나. */
  why: text
})
export const similarSchema = z.looseObject({ ...piece, name: text, same: text, different: text })

const introSchema = z.looseObject({
  /** 한 줄 소개: 누가 / 무엇을 하는데 / 무엇이 막는다. */
  who: text,
  does: text,
  but: text,
  /** 지킬 것. */
  pillar: text,
  audience: text,
  /** 한 번 하는 시간(분). */
  sessionMinutes: amount.default(30),
  /** 끝까지 하는 시간(분). 0은 아직 안 정함. */
  totalMinutes: amount.default(0),
  loops: z.array(loopSchema).default([]),
  /** 가운데 그림: 되풀이되는 고리 셋(loop), 또는 고리 둘과 처음에서 끝으로 가는 길(arc). */
  center: z.enum(['loop', 'arc']).default('loop'),
  similar: z.array(similarSchema).default([]),
  /** 가장 모르는 것과 그것을 해 볼 방법. */
  unknown: text,
  test: text,
  handedOver: flag,
  /** 해 본 결과. 빈 글은 아직 안 해 봄. */
  tested: text
})

// ── 세계관 ──
export const lawSchema = z.looseObject({ ...piece, text, why: text })
export const placeSchema = z.looseObject({ ...named, art: text })
export const sideSchema = z.looseObject({ ...named, color: text })
export const pastSchema = z.looseObject(named)

const worldSchema = z.looseObject({
  laws: z.array(lawSchema).default([]),
  places: z.array(placeSchema).default([]),
  sides: z.array(sideSchema).default([]),
  past: z.array(pastSchema).default([])
})

// ── 이야기와 인물 ──
export const sceneSchema = z.looseObject({
  ...piece,
  kind: z.enum(SCENE_KINDS).default('scene'),
  title: text,
  line: text,
  /** 이 장면이 일어나는 레벨의 단위. */
  unit: nullableId,
  people: ids,
  /** 대사 분량(글자 수). */
  words: amount.default(0),
  /** 이 장면에서 심는 것과, 이 장면 앞에 알아야 하는 것(story.seeds의 id). */
  plants: ids,
  needs: ids
})
export const seedSchema = z.looseObject({ ...piece, text })
export const personSchema = z.looseObject({
  ...piece,
  name: text,
  want: text,
  can: text,
  /** 관계 그림에서의 자리(백분율). */
  x: z.number().default(50),
  y: z.number().default(50),
  icon: text,
  color: text,
  picture: text,
  asset,
  noArt
})

const storySchema = z.looseObject({
  /** 이야기를 접은 게임의 배경 한 줄. */
  backdrop: text,
  scenes: z.array(sceneSchema).default([]),
  seeds: z.array(seedSchema).default([]),
  people: z.array(personSchema).default([])
})

// ── 규칙과 성장 ──
export const systemSchema = z.looseObject({
  ...named,
  kind: z.enum(SYSTEM_KINDS).default('resource'),
  x: z.number().default(50),
  y: z.number().default(50)
})
/** `at`은 언제쯤인지 적은 글(「15분」, 「장마 전」). */
export const stepSchema = z.looseObject({ ...named, at: text })

const rulesSchema = z.looseObject({
  systems: z.array(systemSchema).default([]),
  steps: z.array(stepSchema).default([])
})

// ── 특성, 아이템, 적: 이름과 개수를 사용자가 정하는 목록 ──
export const itemSchema = z.looseObject({
  ...named,
  icon: text,
  color: text,
  picture: text,
  /** 시작 덱에 넣는 장수. 없으면 0장. */
  startCopies: z.number().int().nonnegative().optional(),
  /** 하루와 계절에서 고른 철. 마지막 철도 빼면 저장하지 않는다. */
  seasonIds: z.array(z.string()).optional(),
  /** 고르면 잃는 것. */
  lose: text,
  /** 기준마다 고른 칸: 기준 id → 칸 id. */
  at: z.record(z.string(), z.string()).default({}),
  /** 이 적이 시험하는 행동의 id. */
  tests: nullableId,
  boss: flag,
  asset,
  noArt
})
export const axisSchema = z.looseObject({
  id: z.string().min(1),
  name: text,
  options: z.array(z.looseObject({ id: z.string().min(1), name: text })).default([])
})
export const setSchema = z.looseObject({
  id: z.string().min(1),
  name: text,
  /** 직접 지은 이름은 장르의 기본 이름과 같아도 유지한다. */
  customName: z.boolean().optional(),
  /** 얻는 것(item)인지 마주치는 것(foe)인지. */
  role: z.enum(['item', 'foe']).default('item'),
  axes: z.array(axisSchema).default([]),
  /** 격자의 가로와 세로로 고른 기준의 id. */
  x: nullableId,
  y: nullableId,
  items: z.array(itemSchema).default([])
})

// ── 레벨 ──
const position = { x: z.number(), y: z.number() }
/** 방 그림의 네모: 왼쪽, 위, 너비, 높이(96×54 칸 기준). */
const block = z.tuple([z.number(), z.number(), z.number(), z.number()])
/** 방 하나의 목표. 종류를 바꿔도 다른 종류의 칸은 지우지 않는다. */
export const goalSchema = z.looseObject({
  kind: z.enum(GOAL_KINDS).default('collect'),
  /** 모을 아이템의 id와 개수. */
  item: nullableId,
  count: z.number().int().min(1).max(999).default(1),
  /** 다 모으고 갈 곳과, 성공했을 때 보일 것. */
  destination: text,
  action: text,
  /** 글로만 적은 목표. */
  note: text
})
export const todoSchema = z.looseObject({ id: z.string().min(1), text, kind: z.enum(['story', 'task']).default('task') })

/** 모양 하나에만 있는 값. 모양을 바꿔도 지우지 않는다. 시작 분은 차례와 길이로 센다(level.ts의 startsOf). */
const byShapeSchema = z.looseObject({
  /** 한 판의 시간: 고르는 횟수. */
  time: z.looseObject({ picks: amount.default(0) }).optional(),
  /** 갈림길: 층(0부터)과 나올 확률의 무게. */
  fork: z.looseObject({ floor: z.number().int().min(0), odds: z.number().positive().default(30) }).optional(),
  rooms: z.looseObject({ ...position, blocks: z.array(block).default([]) }).optional(),
  regions: z.looseObject({ ...position, kind: text, art: text, todos: z.array(todoSchema).default([]) }).optional(),
  /** 하루와 계절: 철의 id, 번 돈, 쓴 돈, 날씨. */
  days: z.looseObject({ season: z.string(), income: amount.default(0), spend: amount.default(0), sky: text }).optional(),
  free: z.looseObject(position).optional()
})

/** 레벨의 단위(방, 구간, 스테이지, 철…). 모든 모양이 같은 단위를 함께 쓴다. */
export const unitSchema = z.looseObject({
  ...named,
  tension: z.number().int().min(1).max(5).default(2),
  minutes: z.number().positive().default(10),
  /** 큰 고비. */
  boss: flag,
  place: nullableId,
  foes: ids,
  /** 여기서 처음 얻는 것과 꼭 있어야 하는 것: 아이템, 행동, 성장의 id. */
  gains: ids,
  needs: ids,
  /** 게임에 만들어져 있음. */
  made: flag,
  picture: text,
  /** 사람이 직접 이은 게임의 방(폴더 이름). 만들 때 남은 표시로 안 것은 적지 않는다. */
  room: nullableId,
  goal: goalSchema.optional(),
  /** 사람이 그린 방 스케치. 어느 모양에서나 같다. 없으면 이어진 방의 그림(byShape.rooms.blocks)을 쓴다. */
  sketch: z.array(block).optional(),
  byShape: byShapeSchema.prefault({})
})
/** 두 단위를 잇는 문이나 선. `need`는 지나가는 데 필요한 것의 id. `opens`는 a에서 b로 갈 때 문을 여는 방법. */
export const doorSchema = z.looseObject({ id: z.string().min(1), a: z.string(), b: z.string(), need: nullableId, opens: z.enum(DOOR_OPENS).optional() })
export const seasonSchema = z.looseObject({ id: z.string().min(1), name: text })
export const dayPartSchema = z.looseObject(named)

const levelSchema = z.looseObject({
  /** 쓰는 모양 하나 또는 둘. 첫째가 겪는 차례를 정한다. */
  shapes: z.array(z.enum(SHAPES)).min(1).max(2).default(['free']),
  units: z.array(unitSchema).default([]),
  /** 단위 목록의 차례를 겪는 차례로 써 본 적이 있음. 그 뒤로는 모양을 바꿔도 목록의 차례를 건드리지 않는다. */
  sequenced: flag,
  /** 이어진 방과 내 방식이 함께 쓴다. */
  doors: z.array(doorSchema).default([]),
  start: nullableId,
  seasons: z.array(seasonSchema).default([]),
  startingMoney: amount.optional(),
  day: z.array(dayPartSchema).default([])
})

// ── 화면, 그림, 소리 ──
export const actionSchema = z.looseObject({
  ...piece,
  name: text,
  /** 키보드나 마우스의 자리와, 패드의 자리. 부르는 이름은 look.ts에 있다. */
  key: z.string().nullable().default(null),
  pad: z.string().nullable().default(null),
  /** 하다가 얻는 능력. 얻는 순서는 이 목록의 차례다. */
  ability: flag
})
export const musicSchema = z.looseObject({
  ...named, tempo: z.number().default(90), unit: nullableId,
  /** 첫 구간은 unit, 둘째부터는 고른 순서대로 적는다. */
  moreUnits: z.array(z.string()).optional()
})
/** 화면에 늘 보이는 것. 자리는 백분율이고 0과 100은 화면의 끝에 붙는다. */
export const hudSchema = z.looseObject({ ...named, shape: z.enum(HUD_SHAPES).default('number'), x: z.number().default(0), y: z.number().default(0) })
/** 첫 장면 그림에서 짚은 자리(640×360 칸 기준). */
export const spotSchema = z.looseObject({
  id: z.string().min(1),
  kind: text,
  label: text,
  name: text,
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  /** 만들 목록에 넣음. */
  marked: flag
})
export const candidateSchema = z.looseObject({
  id: z.string().min(1),
  name: text,
  line: text,
  basis: text,
  cost: text,
  picture: text,
  spots: z.array(spotSchema).default([])
})

const lookSchema = z.looseObject({
  /** 대표 색 둘과 어두운 데서 밝은 데로 가는 색 넷. */
  colors: z.tuple([z.string(), z.string()]).default(['#eb8058', '#8ec6ff']),
  palette: z.array(z.string()).default(['#15181d', '#2b313a', '#4a525e', '#8d96a3']),
  /** 앱이 코드로 그리는 첫 장면의 이름. 빈 글은 없음. */
  art: text,
  /** 말로 적은 첫 장면. */
  line: text,
  view: z.enum(VIEWS).default('side'),
  width: z.number().int().positive().default(960),
  height: z.number().int().positive().default(540),
  /** 주인공 키: 화면 높이의 몇 퍼센트. */
  heroPercent: z.number().positive().default(16),
  candidates: z.array(candidateSchema).default([]),
  picked: nullableId,
  handedOver: flag,
  actions: z.array(actionSchema).default([]),
  hud: z.array(hudSchema).default([]),
  music: z.array(musicSchema).default([])
})

// ── 만들 양 ──
export const amountSchema = z.looseObject({
  id: z.string().min(1),
  name: text,
  /** 직접 지은 이름은 장르의 기본 이름과 같아도 유지한다. */
  customName: z.boolean().optional(),
  /** 하나 만드는 날수와, 그 날수가 실제 기록에서 왔는지. */
  daysEach: amount.default(1),
  recorded: flag,
  /** 날수를 사람이 적음. 없으면 앱의 짐작이다. */
  said: z.boolean().optional(),
  done: amount.default(0),
  /** 미룬 조각까지 포함한 완료 기록. 없으면 완료 수만 적은 옛 기획이다. */
  doneIds: z.array(z.string()).optional(),
  /** 완료했지만 아직 어느 조각인지 정하지 않은 수. */
  doneUnnamed: amount.optional(),
  /** 사람이 적은 개수. null이면 `counts`가 가리키는 것을 센다. */
  count: amount.nullable().default(null),
  /** 'units', 'people', make.ts의 SOURCES 또는 목록(sets)의 id. */
  counts: nullableId
})
export const workSchema = z.looseObject({
  ...piece,
  name: text,
  days: amount.default(5),
  /** 이번 / 다음 게임 / 버림. */
  when: z.enum(['now', 'next', 'never']).default('now'),
  /** 지킬 것과 부딪힘. */
  clash: flag,
  /** 게임과 다른 곳을 할 일로 남긴 것이면 그 다른 곳의 id(match.ts). */
  gap: nullableId
})

const makeSchema = z.looseObject({
  amounts: z.array(amountSchema).default([]),
  work: z.array(workSchema).default([]),
  daysPerWeek: z.number().positive().max(7).default(4),
  /** 끝내려는 날 YYYY-MM-DD. null은 안 정함. */
  due: z.iso.date().nullable().default(null),
  /** 게임에 있는 그림과, 기획과 게임이 다른 곳. */
  found: z.array(z.looseObject({ name: text, picture: text })).default([]),
  differences: z.array(z.looseObject({ id: z.string().min(1), what: text, plan: text, game: text, picture: text })).default([])
})

// ── 이은 게임 ──
const gameSchema = z.looseObject({
  /** 게임 폴더(절대 경로). */
  folder: z.string().min(1),
  /** Workbench가 정한 게임 ID와 aixel 라이브러리 폴더. null이면 Workbench의 게임 목록에서 찾는다. */
  id: nullableId,
  library: nullableId
})

// ── 기획 하나 ──
const wordsSchema = z.looseObject({ unit: z.string(), foe: z.string(), item: z.string() })

/** 장르를 바꾸기 전에 쓰던 것. 그 장르로 돌아오면 되살린다. 열쇠는 장르 id, 안 정함은 'none'. */
const genreMemorySchema = z.looseObject({
  words: wordsSchema,
  setNames: z.record(z.string(), z.string()).default({}),
  folded: z.array(z.enum(AREAS)).default([]),
  shapes: levelSchema.shape.shapes,
  tensionWords: z.enum(TENSION_WORDS),
  center: introSchema.shape.center
})

/** 직접 이은 것. 방향이 있는 이음은 a에서 b로 간다. 인물끼리는 관계, 규칙끼리는 흐름, 같은 목록끼리는 어울리는 짝이다. `part`는 재미의 고리에서 이은 칸이고, 없으면 고리 전체다. */
export const linkSchema = z.looseObject({
  id: z.string().min(1), a: z.string(), b: z.string(), note: text, part: z.enum(LOOP_PARTS).optional(),
  /** 무엇이 들고 나는 이음: a에서 b로(to), 또는 양쪽으로(both). 그냥 이은 것이면 없다. */
  flow: z.enum(['to', 'both']).optional(),
  /** b에서 a로 가는 양. 양방향에서 이 칸이 없으면 예전의 공통 메모다. */
  reverseNote: z.string().optional()
})

/** 고친 것 때문에 사람이 다시 볼 것. 가서 보면 지운다. */
export const reviewSchema = z.looseObject({
  id: z.string().min(1),
  what: text,
  why: text,
  screen: z.enum(['board', 'level']).default('board'),
  piece: nullableId
})

const planShape = z.looseObject({
  format: z.literal(PLAN_FORMAT),
  id: z.string().min(1),
  createdAt: text,
  title: text,
  /** 첫째가 주된 장르다. 비면 아직 안 정함. */
  genres: z.array(z.enum(GENRES)).default([]),
  /** 먼저 떠오른 것. */
  first: z.looseObject({ kind: z.enum(FIRST_IDEAS), text }).nullable().default(null),
  words: wordsSchema.default({ unit: '덩어리', foe: '나오는 것', item: '물건' }),
  tensionWords: z.enum(TENSION_WORDS).default('fight'),
  folded: z.array(z.enum(AREAS)).default([]),
  genreMemory: z.record(z.string(), genreMemorySchema).default({}),
  intro: introSchema.prefault({}),
  world: worldSchema.prefault({}),
  story: storySchema.prefault({}),
  rules: rulesSchema.prefault({}),
  sets: z.array(setSchema).default([]),
  level: levelSchema.prefault({}),
  look: lookSchema.prefault({}),
  make: makeSchema.prefault({}),
  /** 사람이 직접 이은 게임. 이 기획에서 만든 게임은 게임에 남은 표시로 안다. */
  game: gameSchema.nullable().default(null),
  links: z.array(linkSchema).default([]),
  reviews: z.array(reviewSchema).default([]),
  /** 「이건 아님」 한 AI 후보. */
  declined: z.array(z.looseObject({ kind: text, text, why: text })).default([])
})

/** 같은 id가 둘이면 어느 것을 고칠지 알 수 없으므로 열지 않는다. */
export const planSchema = planShape.superRefine((plan, context) => {
  const seen = new Set<string>()
  const lists: { id: string }[][] = [
    plan.intro.loops, plan.intro.similar,
    plan.world.laws, plan.world.places, plan.world.sides, plan.world.past,
    plan.story.scenes, plan.story.seeds, plan.story.people,
    plan.rules.systems, plan.rules.steps,
    plan.sets, ...plan.sets.map((set) => set.items),
    plan.level.units, plan.level.doors, plan.level.seasons, plan.level.day,
    plan.look.actions, plan.look.hud, plan.look.music, plan.make.work, plan.links
  ]
  for (const { id } of lists.flat()) {
    if (seen.has(id)) context.addIssue({ code: 'custom', message: `id 「${id}」가 중복됩니다` })
    seen.add(id)
  }
})

/**
 * looseObject의 형식은 모르는 칸도 모두 `unknown`으로 받아들여, 칸 이름을 잘못 적어도 걸리지 않는다. 그 표시만 걷어 낸다.
 * 값에는 모르는 칸이 그대로 남아 있다.
 */
type Known<T> = T extends readonly unknown[]
  ? { [K in keyof T]: Known<T[K]> }
  : T extends object
    ? { [K in keyof T as string extends K ? (unknown extends T[K] ? never : K) : K]: Known<T[K]> }
    : T

export type Plan = Known<z.infer<typeof planSchema>>
export type Confidence = (typeof CONFIDENCES)[number]
export type Shape = (typeof SHAPES)[number]
export type Genre = (typeof GENRES)[number]
export type TensionWords = (typeof TENSION_WORDS)[number]
export type FirstIdea = (typeof FIRST_IDEAS)[number]
export type Area = (typeof AREAS)[number]
export type SceneKind = (typeof SCENE_KINDS)[number]
export type SystemKind = (typeof SYSTEM_KINDS)[number]
export type LoopPart = (typeof LOOP_PARTS)[number]
export type View = (typeof VIEWS)[number]
export type Loop = Known<z.infer<typeof loopSchema>>
export type Similar = Known<z.infer<typeof similarSchema>>
export type Law = Known<z.infer<typeof lawSchema>>
export type Place = Known<z.infer<typeof placeSchema>>
export type Side = Known<z.infer<typeof sideSchema>>
export type Past = Known<z.infer<typeof pastSchema>>
export type Scene = Known<z.infer<typeof sceneSchema>>
export type Seed = Known<z.infer<typeof seedSchema>>
export type Person = Known<z.infer<typeof personSchema>>
export type System = Known<z.infer<typeof systemSchema>>
export type Step = Known<z.infer<typeof stepSchema>>
export type Item = Known<z.infer<typeof itemSchema>>
export type Axis = Known<z.infer<typeof axisSchema>>
export type ItemSet = Known<z.infer<typeof setSchema>>
export type Unit = Known<z.infer<typeof unitSchema>>
export type Goal = Known<z.infer<typeof goalSchema>>
export type Block = Known<z.infer<typeof block>>
export type DoorOpens = (typeof DOOR_OPENS)[number]
export type Todo = Known<z.infer<typeof todoSchema>>
export type Door = Known<z.infer<typeof doorSchema>>
export type Season = Known<z.infer<typeof seasonSchema>>
export type DayPart = Known<z.infer<typeof dayPartSchema>>
export type Action = Known<z.infer<typeof actionSchema>>
export type Hud = Known<z.infer<typeof hudSchema>>
export type HudShape = (typeof HUD_SHAPES)[number]
export type Music = Known<z.infer<typeof musicSchema>>
export type Candidate = Known<z.infer<typeof candidateSchema>>
export type Amount = Known<z.infer<typeof amountSchema>>
export type Work = Known<z.infer<typeof workSchema>>
export type Link = Known<z.infer<typeof linkSchema>>
export type GameLink = Known<z.infer<typeof gameSchema>>
export type Review = Known<z.infer<typeof reviewSchema>>

export type PlanParse = { ok: true; plan: Plan } | { ok: false; reason: string }

/** 읽은 JSON을 기획으로 바꾼다. 못 읽으면 사람이 읽을 까닭을 돌려준다. */
export function parsePlan(json: unknown): PlanParse {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { ok: false, reason: '기획 파일이 아닙니다. 파일 전체가 { }로 묶여 있어야 합니다.' }
  const format = 'format' in json ? json.format : undefined
  if (typeof format === 'number' && format > PLAN_FORMAT) return { ok: false, reason: '더 최신 버전의 기획판에서 만든 파일입니다. 앱을 업데이트해 주세요.' }
  const result = planSchema.safeParse(json)
  if (result.success) return { ok: true, plan: result.data }
  return { ok: false, reason: whyUnreadable(json, result.error.issues) }
}
