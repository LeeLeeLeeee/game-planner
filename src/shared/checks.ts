import { mainGenre, SCENE_KIND_LABELS, tensionLabel } from './genres'
import { josa, minutesText, quoted } from './korean'
import { activeDoors, activeUnits, levelMinutes, playOrder, reachable, saidMinutes, whyStuck } from './level'
import { connections, type Connections } from './links'
import { aboutWhen, endDate } from './make'
import { active, activePieces, allPieces, itemsOf, pieceName, type PieceRef } from './pieces'
import type { Plan, Unit } from './plan'
import { oneSided } from './rules'
import { homeOf, type Screen } from './screens'
import { seedNeeds } from './story'

// 다시 볼 것: 지금 기획에서 서로 어긋난 곳. 막지 않고 알리기만 한다.

export interface Finding {
  id: string
  /** 먼저 볼 것. */
  severe: boolean
  what: string
  why: string
  /** 「다음에 정할 것」으로 권할 때의 말. */
  fix: string
  screen: Screen
  /** 고칠 조각. */
  piece: string | null
  /** 사람이 가서 보면 지울 것(plan.reviews의 id). 계산으로 나온 것은 null. */
  review: string | null
}

type Found = Pick<Finding, 'id' | 'what' | 'why' | 'fix'> & Partial<Finding>
const onLevel = (found: Found): Finding => ({ severe: false, piece: null, review: null, screen: 'level', ...found })
const onBoard = (found: Found): Finding => ({ severe: false, piece: null, review: null, screen: 'board', ...found })
const onHome = (kind: PieceRef['kind'], found: Found): Finding => ({ ...onBoard(found), screen: homeOf(kind) })

interface Facts {
  plan: Plan
  pieces: Map<string, PieceRef>
  links: Connections
  order: Unit[]
  stuck: Unit[]
}

export function findings(plan: Plan, today: Date): Finding[] {
  const facts: Facts = { plan, pieces: activePieces(plan), links: connections(plan), ...playOrder(plan) }
  const found = [
    ...stuckRooms(facts), ...timeGap(facts), ...untaught(facts), ...noRest(facts), ...storyGaps(facts),
    ...unusedPieces(facts), ...oneWay(plan), ...clashes(facts), ...tooLate(plan, today)
  ]
  const reviews = plan.reviews.map(({ id, what, why, screen, piece }): Finding => {
    const ref = piece ? facts.pieces.get(piece) : undefined
    // 파일에는 판과 레벨만 적혀 있다. 판이라고 적힌 것은 그 조각을 고치는 화면으로 보낸다.
    return { id, severe: false, what, why, fix: what, screen: ref && screen === 'board' ? homeOf(ref.kind) : screen, piece: ref ? ref.piece.id : null, review: id }
  })
  return [...found.filter((one) => one.severe), ...found.filter((one) => !one.severe), ...reviews]
}

/** 막힌 곳이 여럿이면 뿌리가 되는 한 곳만 말한다. */
function stuckRooms({ plan, stuck }: Facts): Finding[] {
  if (!stuck.length) return []
  const seen = reachable(plan)
  const doors = activeDoors(plan)
  const roots = stuck.filter((unit) => {
    const mine = doors.filter((door) => door.a === unit.id || door.b === unit.id)
    return !mine.length || mine.some((door) => seen.has(door.a) || seen.has(door.b))
  })
  const main = roots.find((unit) => unit.gains.length) ?? roots[0] ?? stuck[0]
  const rest = stuck.length - 1
  return [onLevel({
    id: 'stuck', severe: true, piece: main.id, fix: '막힌 길 풀기', what: `${main.name || '이름 없는 방'}에 영영 못 감`,
    why: (whyStuck(plan, main.id) ?? '') + (rest ? `. 이 때문에 ${plan.words.unit} ${rest}개도 막힘` : '')
  })]
}

function timeGap({ plan, order }: Facts): Finding[] {
  const said = saidMinutes(plan)
  const made = levelMinutes(plan)
  if (!said || !made || order.length < 3 || Math.abs(said - made) / said <= 0.2) return []
  const why = made > said
    ? `${minutesText(made - said)}만큼 줄이거나, 소개에 적은 시간을 고쳐야 함`
    : `${josa(minutesText(said - made), '이', '가')} 빔. ${josa(plan.words.unit, '을', '를')} 더하거나 소개에 적은 시간을 고쳐야 함`
  return [onLevel({ id: 'time', severe: true, what: `말한 시간은 ${minutesText(said)}, 레벨을 더하면 ${minutesText(made)}`, why, fix: '시간과 레벨의 양 맞추기' })]
}

/** 아직 얻지 못한 것을 요구하는 곳. */
function untaught({ plan, pieces, order }: Facts): Finding[] {
  const have = new Set(active(plan.look.actions).filter((action) => !action.ability).map((action) => action.id))
  return order.flatMap((unit) => {
    unit.gains.forEach((id) => have.add(id))
    const tested = unit.foes.flatMap((id) => {
      const foe = pieces.get(id)
      return foe?.kind === 'foe' && foe.piece.tests ? [foe.piece.tests] : []
    })
    const missing = [...new Set([...unit.needs, ...tested])].filter((id) => !have.has(id))
    return missing.flatMap((id) => {
      const need = pieces.get(id)
      if (!need) return []
      const name = pieceName(need)
      const later = order.find((other) => other.gains.includes(id))
      return [onLevel({
        id: `untaught:${unit.id}:${id}`, severe: true, piece: unit.id, fix: `「${name}」 얻는 때 앞당기기`,
        what: `${unit.name || plan.words.unit}: 아직 없는 ${quoted(name, '이', '가')} 있어야 함`,
        why: later ? `${josa(name, '은', '는')} 나중에 오는 「${later.name}」에서야 얻음` : `얻는 ${josa(plan.words.unit, '이', '가')} 아직 없음`
      })]
    })
  })
}

/** 센 곳이 셋 넘게 이어지는 줄마다 하나. */
function noRest({ plan, order }: Facts): Finding[] {
  const isHard = (unit: Unit | undefined): boolean => (unit?.tension ?? 0) >= 4
  return order.flatMap((unit, i) => {
    const run = order.slice(i, i + 3)
    if (run.length < 3 || !run.every(isHard) || isHard(order[i - 1])) return []
    return [onLevel({
      id: `hard:${unit.id}`, piece: run[1].id, fix: '숨 돌릴 곳 넣기', what: `「${tensionLabel(plan, 4)}」 넘는 곳이 셋 이어짐`,
      why: `${run.map((one) => one.name || plan.words.unit).join(', ')}. 사이에 숨 돌릴 곳이 없음`
    })]
  })
}

function storyGaps({ plan, pieces, order }: Facts): Finding[] {
  if (plan.folded.includes('story')) return []
  const { unit: word } = plan.words
  const scenes = active(plan.story.scenes)
  const at = new Map(order.map((unit, i) => [unit.id, i]))
  const found: Finding[] = []
  for (const scene of scenes) {
    if (!scene.title || !order.length) continue
    const isHomeless = !scene.unit || !pieces.has(scene.unit)
    const isTakenOut = isHomeless && plan.level.units.some((unit) => unit.id === scene.unit)
    const isBig = scene.kind === 'peak' || scene.kind === 'ending'
    if (!isTakenOut && !(isHomeless && isBig)) continue
    found.push(onHome('scene', {
      id: `homeless:${scene.id}`, piece: scene.id, fix: `${quoted(scene.title, '이', '가')} 일어날 곳 정하기`, what: `${quoted(scene.title, '이', '가')} 레벨 어디에도 없음`,
      why: isTakenOut ? `일어나던 ${josa(word, '이', '가')} 서랍에 들어감` : `${josa(SCENE_KIND_LABELS[scene.kind], '이', '가')} 일어날 ${josa(word, '을', '를')} 아직 안 정함`
    }))
  }
  const placed = scenes.flatMap((scene) => {
    const index = at.get(scene.unit ?? '')
    return index === undefined ? [] : [{ scene, index }]
  })
  placed.slice(1).forEach(({ scene, index }, i) => {
    const before = placed[i]
    if (before.index <= index) return
    found.push(onHome('scene', {
      id: `order:${before.scene.id}`, piece: scene.id, fix: '이야기 차례 맞추기',
      what: `${quoted(scene.title, '이', '가')} 「${before.scene.title}」보다 먼저 나옴`,
      why: `이야기에서는 뒤인데, 레벨에서는 ${josa(order[index].name || word, '을', '를')} 먼저 지남`
    }))
  })
  const needs = seedNeeds(plan)
  scenes.forEach((scene) => {
    for (const { seed, state, planter } of needs.get(scene.id) ?? []) {
      if (state !== 'late' || !planter) continue
      found.push(onHome('scene', {
        id: `late:${scene.id}:${seed.id}`, piece: planter.id, fix: '심는 장면 앞당기기', what: `${quoted(planter.title, '이', '가')} 너무 늦음`,
        why: `「${scene.title}」보다 앞에 있어야 ${quoted(seed.text || '이름 없음', '을', '를')} 알고 봄`
      }))
    }
  })
  return found
}

/** 만들어도 놀이에 나오지 않는 것: 규칙, 인물, 적, 아이템. */
function unusedPieces({ plan, pieces, links, order }: Facts): Finding[] {
  const touches = (id: string, except: PieceRef['kind'][]): boolean =>
    [...(links.get(id)?.keys() ?? [])].some((other) => !except.includes(pieces.get(other)?.kind ?? except[0]))
  const { unit: word } = plan.words
  const laws = active(plan.world.laws).filter((law) => law.text && !touches(law.id, ['law', 'past'])).map((law) => onHome('law', {
    id: `unused:${law.id}`, piece: law.id, fix: '세계의 규칙 하나를 놀이에 잇기',
    what: `규칙 ${quoted(law.text, '이', '가')} 놀이 어디에도 없음`, why: '이 규칙 때문에 달라지는 것을 하나 잇거나, 규칙을 뺌'
  }))
  const people = plan.folded.includes('people') ? [] : active(plan.story.people)
  const idle = people.filter((person) => person.name && !touches(person.id, ['person'])).map((person) => onHome('person', {
    id: `unused:${person.id}`, piece: person.id, fix: `${quoted(person.name, '이', '가')} 할 일 정하기`,
    what: `${quoted(person.name, '이', '가')} 하는 일이 없음`, why: '이야기, 규칙, 레벨 어디와도 이어지지 않음'
  }))
  if (order.length < 3) return [...laws, ...idle]
  const met = new Set(activeUnits(plan).flatMap((unit) => unit.foes))
  const foes = itemsOf(plan, 'foe').filter((foe) => foe.name && !met.has(foe.id)).map((foe) => onHome('foe', {
    id: `unused:${foe.id}`, piece: foe.id, fix: `${quoted(foe.name, '이', '가')} 나올 곳 정하기`,
    what: `${quoted(foe.name, '이', '가')} 나오는 ${josa(word, '이', '가')} 없음`, why: '만들어도 만날 일이 없음'
  }))
  const items = plan.sets.filter((set) => set.role === 'item').flatMap((set) => {
    const idleItems = active(set.items).filter((item) => item.name && !links.get(item.id)?.size)
    if (!idleItems.length) return []
    const names = idleItems.slice(0, 3).map((item) => item.name).join(', ')
    return [onHome('item', {
      id: `unused:${set.id}`, piece: idleItems[0].id, fix: `「${idleItems[0].name}」 쓸 곳 정하기`,
      what: `아무 데도 안 이어진 ${josa(set.name, '이', '가')} ${idleItems.length}개 있음`, why: idleItems.length > 3 ? `${names} 등` : names
    })]
  })
  return [...laws, ...idle, ...foes, ...items]
}

/** 들어오기만 하거나 나가기만 하는 자원. 들고 남을 하나도 안 이었으면 아직 말하지 않는다. */
const oneWay = (plan: Plan): Finding[] => active(plan.rules.systems).flatMap((system) => {
  const side = system.name && oneSided(plan, system)
  if (!side) return []
  const isIn = side === 'in'
  return [onHome('system', {
    id: `flow:${system.id}`, piece: system.id, fix: `${quoted(system.name, '이', '가')} ${isIn ? '나갈' : '들어올'} 곳 잇기`,
    what: `${quoted(system.name, '이', '가')} ${isIn ? '들어오기만' : '나가기만'} 함`,
    why: isIn ? '쓸 곳이 없으면 모을 까닭이 없음' : '다시 얻을 곳이 없으면 언젠가 바닥남'
  })]
})

const clashes = ({ plan }: Facts): Finding[] =>
  active(plan.make.work).filter((work) => work.clash && work.when === 'now').map((work) => onBoard({
    id: `clash:${work.id}`, severe: true, piece: work.id, fix: '지킬 것과 부딪히는 일 빼기',
    what: `${quoted(work.name, '이', '가')} 지킬 것과 부딪힘`, why: `지킬 것은 「${plan.intro.pillar}」`
  }))

function tooLate(plan: Plan, today: Date): Finding[] {
  if (!plan.make.due || !activeUnits(plan).length) return []
  const due = new Date(`${plan.make.due}T00:00`)
  const end = endDate(plan, today)
  const late = Math.round((end.getTime() - due.getTime()) / 86_400_000)
  if (late < 7) return []
  const span = late > 45 ? `${Math.round(late / 30)}달` : `${Math.round(late / 7)}주`
  return [onBoard({
    id: 'due', severe: true, fix: '이번에 만들 것 줄이기', what: `정한 때보다 ${span}쯤 늦게 끝날 듯함`,
    why: `${due.getFullYear()}년 ${due.getMonth() + 1}월 ${due.getDate()}일까지라고 했는데, 만들 양을 세면 ${aboutWhen(end)}(짐작)`
  })]
}

export interface NextStep {
  title: string
  why: string
  screen: Screen
  piece: string | null
  /** 고칠 칸. 소개의 칸(who, does, but, pillar, totalMinutes)이나 `piece`가 가리키는 고리의 칸(act, gain, change). */
  field: 'who' | 'does' | 'but' | 'pillar' | 'totalMinutes' | 'act' | 'gain' | 'change' | null
}

/** 다음에 정할 것 하나. 권할 것이 없으면 null. */
export function nextStep(plan: Plan, today: Date): NextStep | null {
  const step = (title: string, why: string, more: Partial<NextStep> = {}): NextStep => ({ title, why, screen: 'board', piece: null, field: null, ...more })
  const { intro } = plan
  const blank = (['who', 'does', 'but'] as const).find((field) => !intro[field])
  if (blank) return step('한 줄 소개', '누가 무엇을 하는데 무엇이 막는지가 있어야 나머지가 이어집니다', { field: blank })
  const [loop] = active(intro.loops)
  const gap = loop && (['act', 'gain', 'change'] as const).find((field) => !loop[field])
  if (gap) return step('몇 초마다 되풀이되는 일', '하면 무엇을 얻고 무엇이 달라지는지 세 마디로', { piece: loop.id, field: gap })
  if (!intro.pillar) return step('지킬 것 하나', '나중에 넣을지 뺄지 헷갈릴 때 이것으로 가릅니다', { field: 'pillar' })
  if (activeUnits(plan).length < 3) return step(`${plan.words.unit} 셋`, mainGenre(plan).questions[0], { screen: 'level' })
  const [first] = findings(plan, today)
  if (first) return step(first.fix, first.fix === first.what ? first.why : first.what, { screen: first.screen, piece: first.piece })
  if (!saidMinutes(plan)) return step('끝까지 하는 시간', '레벨의 양이 알맞은지 견줄 수 있습니다', { field: 'totalMinutes' })
  const guess = allPieces(plan).find((ref) => !ref.piece.out && ref.piece.conf === 'guess' && ref.kind !== 'seed' && pieceName(ref) !== '이름 없음')
  if (!guess) return null
  return step(`${quoted(pieceName(guess), '을', '를')} 해 보기`, '아직 짐작입니다. 작게 해 보고 확신을 올리세요', {
    piece: guess.piece.id, screen: homeOf(guess.kind)
  })
}
