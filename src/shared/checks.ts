import { gainPairs } from './gains'
import { mainGenre, SCENE_KIND_LABELS, tensionLabel } from './genres'
import { josa, minutesText, quoted } from './korean'
import { activeDoors, activeUnits, floors, levelMinutes, playOrder, reachable, saidMinutes, whyStuck } from './level'
import { connections, type Connections } from './links'
import { aboutWhen, dueDate, endDate, lateDays, spanText } from './make'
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
  noReturn: Unit[]
}

export function findings(plan: Plan, today: Date): Finding[] {
  const facts: Facts = { plan, pieces: activePieces(plan), links: connections(plan), ...playOrder(plan) }
  const found = [
    ...stuckRooms(facts),
    ...facts.noReturn.map((unit) => onLevel({
      id: `no-return:${unit.id}`, piece: unit.id, what: `${unit.name || '이름 없는 방'}에 들어가면 돌아올 수 없음`,
      why: '시작 방으로 돌아가는 길이 없습니다. 마지막 방으로 정했다면 그대로 두어도 됩니다.',
      fix: '돌아오는 길 확인하기'
    })),
    ...timeGap(facts), ...untaught(facts), ...noRest(facts), ...storyGaps(facts),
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
    id: 'stuck', severe: true, piece: main.id, fix: '막힌 길 열기', what: `${main.name || '이름 없는 방'}에 갈 수 없음`,
    why: (whyStuck(plan, main.id) ?? '') + (rest ? `. 이 때문에 다른 ${plan.words.unit} ${rest}개도 막혀 있습니다` : '')
  })]
}

function timeGap({ plan, order }: Facts): Finding[] {
  const said = saidMinutes(plan)
  const made = levelMinutes(plan)
  if (!said || !made || order.length < 3 || Math.abs(said - made) / said <= 0.2) return []
  const why = made > said
    ? `레벨을 ${minutesText(made - said)} 줄이거나, 소개에 적은 시간을 고쳐 주세요`
    : `${josa(minutesText(said - made), '이', '가')} 부족합니다. ${josa(plan.words.unit, '을', '를')} 추가하거나, 소개에 적은 시간을 고쳐 주세요`
  return [onLevel({ id: 'time', severe: true, what: `소개에 적은 시간은 ${minutesText(said)}, 레벨 합계는 ${minutesText(made)}`, why, fix: '플레이 시간과 레벨 분량 맞추기' })]
}

/** 아직 얻지 못한 것을 요구하는 곳. */
function untaught({ plan, pieces, order }: Facts): Finding[] {
  const { idOf } = gainPairs(plan, pieces)
  const have = new Set(active(plan.look.actions).filter((action) => !action.ability).map((action) => action.id))
  const rows = plan.level.shapes[0] === 'fork' ? floors(plan).map(({ units }) => units) : order.map((unit) => [unit])
  const hasFork = rows.some((row) => row.length > 1)
  const forks: Unit[][] = []
  const gives = (unit: Unit, id: string) => unit.gains.some((gain) => idOf(gain) === id)

  function explain(unit: Unit, row: Unit[], id: string, name: string) {
    const source = order.find((other) => gives(other, id))
    const place = unit.name || plan.words.unit
    const lack = `${place}에서 ${josa(name, '이', '가')} 없습니다`
    if (source && forks.some((fork) => fork.includes(source))) {
      // 앞선 층마다 얻지 못한 갈래만 남기면 모든 길을 펼치지 않고도 한 예와 가짓수를 구할 수 있다.
      const missed = forks.map((fork) => fork.filter((other) => !gives(other, id)))
      const path = missed.map(([one]) => one.name || plan.words.unit).join(' → ')
      const count = missed.reduce((n, choices) => n * BigInt(choices.length), 1n)
      return {
        what: `${josa(path, '을', '를')} 지나면 ${lack}${count > 1n ? ` (외 ${count - 1n}개 길)` : ''}`,
        why: `「${source.name}」에서 얻는 ${josa(name, '을', '를')} 갈림길 앞에서 얻도록 옮겨 보세요`
      }
    }
    const what = hasFork ? `어느 길로 와도 ${lack}` : `${place}: 아직 얻지 못한 ${quoted(name, '이', '가')} 필요함`
    if (!source) return { what, why: `${josa(name, '을', '를')} 얻는 ${josa(plan.words.unit, '이', '가')} 아직 없습니다` }
    if (row.includes(source)) return { what, why: `「${source.name}」에서 얻지만 같은 층에서는 한 곳만 지날 수 있습니다` }
    return { what, why: `${josa(name, '은', '는')} 더 뒤에 나오는 「${source.name}」에서 얻습니다` }
  }

  function check(unit: Unit, row: Unit[]): Finding[] {
    const tested = unit.foes.flatMap((id) => {
      const foe = pieces.get(id)
      return foe?.kind === 'foe' && foe.piece.tests ? [foe.piece.tests] : []
    })
    const missing = [...new Set([...unit.needs, ...tested].map(idOf))].filter((id) => !have.has(id) && !gives(unit, id))
    return missing.flatMap((id) => {
      const need = pieces.get(id)
      if (!need) return []
      const name = pieceName(need)
      return [onLevel({
        id: `untaught:${unit.id}:${id}`, severe: true, piece: unit.id, fix: `「${name}」 획득 시점 앞당기기`,
        ...explain(unit, row, id, name)
      })]
    })
  }

  return rows.flatMap((row) => {
    const found = row.flatMap((unit) => check(unit, row))
    // 다음 층에는 어느 갈래에서나 얻는 것만 넘긴다.
    for (const id of row[0].gains.map(idOf)) {
      if (row.every((unit) => gives(unit, id))) have.add(id)
    }
    if (row.length > 1) forks.push(row)
    return found
  })
}

/** 센 곳이 셋 넘게 이어지는 줄마다 하나. */
function noRest({ plan, order }: Facts): Finding[] {
  const isHard = (unit: Unit | undefined): boolean => (unit?.tension ?? 0) >= 4
  return order.flatMap((unit, i) => {
    const run = order.slice(i, i + 3)
    if (run.length < 3 || !run.every(isHard) || isHard(order[i - 1])) return []
    return [onLevel({
      id: `hard:${unit.id}`, piece: run[1].id, fix: '쉬어 갈 곳 넣기', what: `「${tensionLabel(plan, 4)}」 이상이 3번 연속됨`,
      why: `${run.map((one) => `「${one.name || plan.words.unit}」`).join(', ')} 사이에 쉬어 갈 곳이 없습니다`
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
      id: `homeless:${scene.id}`, piece: scene.id, fix: `${quoted(scene.title, '이', '가')} 나올 ${word} 정하기`, what: `「${scene.title}」: 레벨에 배치 안 됨`,
      why: isTakenOut ? `이 장면이 나오던 ${josa(word, '이', '가')} 보관함에 있습니다` : `${josa(SCENE_KIND_LABELS[scene.kind], '이', '가')} 나올 ${josa(word, '을', '를')} 아직 정하지 않았습니다`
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
      id: `order:${before.scene.id}`, piece: scene.id, fix: '이야기 순서 맞추기',
      what: `${quoted(scene.title, '이', '가')} 「${before.scene.title}」보다 먼저 나옴`,
      why: `이야기에서는 뒤에 나오지만, 레벨에서는 ${josa(order[index].name || word, '을', '를')} 먼저 지나갑니다`
    }))
  })
  const needs = seedNeeds(plan)
  scenes.forEach((scene) => {
    for (const { seed, state, planter } of needs.get(scene.id) ?? []) {
      if (state !== 'late' || !planter) continue
      found.push(onHome('scene', {
        id: `late:${scene.id}:${seed.id}`, piece: planter.id, fix: '복선 장면 앞당기기', what: `복선 장면 ${quoted(planter.title, '이', '가')} 너무 늦게 나옴`,
        why: `「${scene.title}」보다 먼저 나와야 플레이어가 ${quoted(seed.text || '이름 없음', '을', '를')} 알고 볼 수 있습니다`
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
    id: `unused:${law.id}`, piece: law.id, fix: '세계의 규칙을 플레이에 연결하기',
    what: `규칙 ${quoted(law.text, '이', '가')} 플레이에 쓰이지 않음`, why: '이 규칙의 영향을 받는 항목을 연결하거나, 규칙을 빼 주세요'
  }))
  const people = plan.folded.includes('people') ? [] : active(plan.story.people)
  const idle = people.filter((person) => person.name && !touches(person.id, ['person'])).map((person) => onHome('person', {
    id: `unused:${person.id}`, piece: person.id, fix: `「${person.name}」의 역할 정하기`,
    what: `「${person.name}」의 역할이 없음`, why: '이야기, 규칙, 레벨 어디에도 연결되지 않았습니다'
  }))
  if (order.length < 3) return [...laws, ...idle]
  const met = new Set(activeUnits(plan).flatMap((unit) => unit.foes))
  const foes = itemsOf(plan, 'foe').filter((foe) => foe.name && !met.has(foe.id)).map((foe) => onHome('foe', {
    id: `unused:${foe.id}`, piece: foe.id, fix: `${quoted(foe.name, '이', '가')} 나올 ${word} 정하기`,
    what: `${quoted(foe.name, '이', '가')} 나오는 ${josa(word, '이', '가')} 없음`, why: '만들어도 게임에서 만날 수 없습니다'
  }))
  const items = plan.sets.filter((set) => set.role === 'item').flatMap((set) => {
    const idleItems = active(set.items).filter((item) => item.name && !links.get(item.id)?.size)
    if (!idleItems.length) return []
    const names = idleItems.slice(0, 3).map((item) => item.name).join(', ')
    return [onHome('item', {
      id: `unused:${set.id}`, piece: idleItems[0].id, fix: `「${idleItems[0].name}」의 사용처 정하기`,
      what: `다른 항목과 연결되지 않은 ${set.name} ${idleItems.length}개`, why: idleItems.length > 3 ? `${names} 등` : names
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
    id: `flow:${system.id}`, piece: system.id, fix: `「${system.name}」의 ${isIn ? '사용처' : '획득처'} 연결하기`,
    what: `「${system.name}」의 ${isIn ? '사용처' : '획득처'}가 없음`,
    why: isIn ? '쓸 곳이 없으면 모을 이유가 없습니다' : '다시 얻을 곳이 없으면 언젠가 바닥납니다'
  })]
})

const clashes = ({ plan }: Facts): Finding[] =>
  active(plan.make.work).filter((work) => work.clash && work.when === 'now').map((work) => onHome('work', {
    id: `clash:${work.id}`, severe: true, piece: work.id, fix: '기획 원칙과 맞지 않는 작업 빼기',
    what: `${quoted(work.name, '이', '가')} 기획 원칙과 맞지 않음`, why: `기획 원칙은 「${plan.intro.pillar}」입니다`
  }))

function tooLate(plan: Plan, today: Date): Finding[] {
  const due = dueDate(plan)
  const late = lateDays(plan, today)
  if (!due || !late) return []
  return [onHome('work', {
    id: 'due', severe: true, fix: '이번에 만들 분량 줄이기', what: `목표일보다 ${spanText(late)}쯤 늦어질 것으로 예상됨`,
    why: `목표일은 ${due.getFullYear()}년 ${due.getMonth() + 1}월 ${due.getDate()}일인데, 제작 분량으로 계산하면 ${aboutWhen(endDate(plan, today))} 끝납니다`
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
  if (blank) return step('한 줄 소개', '주인공의 목표와 그 목표를 가로막는 장애물을 한 줄로 적어 보세요', { field: blank })
  const [loop] = active(intro.loops)
  const gap = loop && (['act', 'gain', 'change'] as const).find((field) => !loop[field])
  if (gap) return step('몇 초마다 반복하는 행동', '무엇을 하고, 무엇을 얻고, 무엇이 달라지는지 짧게 적어 주세요', { piece: loop.id, field: gap })
  if (!intro.pillar) return step('기획 원칙', '나중에 넣을지 뺄지 고민될 때 판단 기준이 됩니다', { field: 'pillar' })
  if (activeUnits(plan).length < 3) return step(`${plan.words.unit} 3개 만들기`, mainGenre(plan).questions[0], { screen: 'level' })
  const [first] = findings(plan, today)
  if (first) return step(first.fix, first.fix === first.what ? first.why : first.what, { screen: first.screen, piece: first.piece })
  if (!saidMinutes(plan)) return step('총 플레이 시간', '레벨 분량이 적당한지 비교할 수 있습니다', { field: 'totalMinutes' })
  const guess = allPieces(plan).find((ref) => !ref.piece.out && ref.piece.conf === 'guess' && ref.kind !== 'seed' && pieceName(ref) !== '이름 없음')
  if (!guess) return null
  return step(`「${pieceName(guess)}」 테스트하기`, '아직 구상 중입니다. 작게 만들어 테스트한 뒤 상태를 바꿔 주세요', {
    piece: guess.piece.id, screen: homeOf(guess.kind)
  })
}
