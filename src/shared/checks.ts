import { gainPairs } from './gains'
import { mainGenre, SCENE_KIND_LABELS, tensionLabel } from './genres'
import { josa, minutesText, quoted } from './korean'
import { activeDoors, activeUnits, floors, levelMinutes, levelTimeText, missedForks, playOrder, reachable, saidMinutes, whyStuck } from './level'
import { connections, type Connections } from './links'
import { keyClashes } from './look'
import { aboutWhen, dueDate, endDate, lateDays, spanText } from './make'
import { active, activePieces, allPieces, itemsOf, pieceName, type PieceRef } from './pieces'
import type { Plan, Unit } from './plan'
import { playSeconds, playTimes } from './playTime'
import { gainProgress, growthLine, oneSided } from './rules'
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
  /** 검토에서 바로 고칠 글. */
  field?: 'name' | 'line' | 'at'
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
  rows: Unit[][]
  order: Unit[]
  stuck: Unit[]
  noReturn: Unit[]
}

export function findings(plan: Plan, today: Date): Finding[] {
  const route = playOrder(plan)
  const rows = plan.level.shapes[0] === 'fork' ? floors(plan).map(({ units }) => units) : route.order.map((unit) => [unit])
  const facts: Facts = { plan, pieces: activePieces(plan), links: connections(plan), rows, ...route }
  const found = [
    ...stuckRooms(facts),
    ...facts.noReturn.map((unit) => onLevel({
      id: `no-return:${unit.id}`, piece: unit.id, what: `${unit.name || '이름 없는 방'}에 들어가면 돌아올 수 없음`,
      why: '시작 방으로 돌아가는 길이 없습니다. 마지막 방으로 정했다면 그대로 두어도 됩니다.',
      fix: '돌아오는 길 확인하기'
    })),
    ...timeGap(facts), ...timeRules(plan), ...untaught(facts), ...noRest(facts), ...storyGaps(facts),
    ...keyClashes(plan).map(({ device, spot, actions, text }) => onHome('action', {
      id: `button:${device}:${spot}`, piece: actions[0].id, what: text, fix: '겹친 버튼 확인하기',
      why: '같은 버튼을 씁니다. 누르는 시간이나 상황에 따라 나눠 쓴다면 그대로 두어도 됩니다.'
    })),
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
    ? `레벨을 ${levelTimeText(plan, made - said)} 줄이거나, 소개에 적은 시간을 고쳐 주세요`
    : `${josa(levelTimeText(plan, said - made), '이', '가')} 부족합니다. ${josa(plan.words.unit, '을', '를')} 추가하거나, 소개에 적은 시간을 고쳐 주세요`
  return [onLevel({ id: 'time', severe: true, what: `소개에 적은 시간은 ${minutesText(said)}, 레벨 합계는 ${levelTimeText(plan, made)}`, why, fix: '플레이 시간과 레벨 분량 맞추기' })]
}

function timeRules(plan: Plan): Finding[] {
  if (plan.level.shapes[0] !== 'time') return []
  const duration = levelMinutes(plan)
  const total = playSeconds(duration)
  if (!total) return []
  const found: Finding[] = []
  for (const rule of active(plan.rules.systems)) {
    if (rule.kind !== 'win') continue
    // 중간 목표도 있으므로 합계보다 짧은 시간은 생존 조건이 분명할 때만 알린다.
    const mismatch = (text: string) => playTimes(text, 'win').find(({ seconds, survival }) =>
      seconds > total || (survival && seconds !== total))
    const inName = mismatch(rule.name)
    const time = inName ?? mismatch(rule.line)
    if (!time) continue
    const written = minutesText(time.seconds / 60)
    found.push(onHome('system', {
      id: `win-time:${rule.id}`, piece: rule.id, field: inName ? 'name' : 'line', what: `승리 조건 「${rule.name || '이름 없음'}」의 시간 확인`,
      why: `한 판은 ${minutesText(duration)}인데 승리 조건에 ${josa(written, '이', '가')} 적혀 있습니다`, fix: '승리 조건의 시간 확인하기'
    }))
  }
  for (const { unit, gains } of growthLine(plan).columns) {
    for (const { ref, outside } of gains) {
      if (!outside || ref.kind !== 'step') continue
      const step = ref.piece
      found.push(onHome('step', {
        id: `step-time:${step.id}`, piece: step.id, field: 'at', what: `「${step.name || '이름 없음'}」의 시점이 구간 밖에 있음`,
        why: `적어 둔 시점은 ${step.at}, 「${unit.name || plan.words.unit}」 구간은 ${outside}입니다`, fix: '처음 얻는 시점 확인하기'
      }))
    }
  }
  return found
}

/** 아직 얻지 못한 것을 요구하는 곳. */
function untaught({ plan, pieces, order, rows }: Facts): Finding[] {
  const { idOf } = gainPairs(plan, pieces)
  const progress = gainProgress(plan, pieces, rows, idOf, true)
  const hasFork = rows.some((row) => row.length > 1)
  const forks: Unit[][] = []
  const gives = (unit: Unit, id: string) => unit.gains.some((gain) => idOf(gain) === id)

  function explain(unit: Unit, row: Unit[], id: string, name: string) {
    const source = order.find((other) => gives(other, id))
    const place = unit.name || plan.words.unit
    const lack = `${place}에서 ${josa(name, '이', '가')} 없습니다`
    if (source && progress.get(unit)!.only?.has(id)) {
      // 앞선 층마다 얻지 못한 갈래만 남기면 모든 길을 펼치지 않고도 한 예와 가짓수를 구할 수 있다.
      const missed = missedForks(forks, (other) => gives(other, id))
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
    return progress.get(unit)!.missing.map((need) => {
      const id = need.piece.id
      const name = pieceName(need)
      return onLevel({
        id: `untaught:${unit.id}:${id}`, severe: true, piece: unit.id, fix: `「${name}」 획득 시점 앞당기기`,
        ...explain(unit, row, id, name)
      })
    })
  }

  return rows.flatMap((row) => {
    const found = row.flatMap((unit) => check(unit, row))
    if (row.length > 1) forks.push(row)
    return found
  })
}

/** 센 곳을 고를 수 있는 층이 이어지는 동안 한 구간으로 센다. */
function noRest({ plan, rows }: Facts): Finding[] {
  const hard = rows.map((row) => row.filter((unit) => unit.tension >= 4))
  const fork = rows.some((row) => row.length > 1)
  const found: Finding[] = []
  for (let end = 0; end < rows.length;) {
    if (!hard[end].length) { end++; continue }
    const start = end
    // 아직 세 번 이어지지 않은 길을 끝의 연속 횟수에 따라 나눈다.
    let total = 1n, zero = 1n, one = 0n, two = 0n
    while (hard[end]?.length) {
      const high = BigInt(hard[end].length)
      const low = BigInt(rows[end].length) - high
      total *= high + low
      const rest = (zero + one + two) * low
      two = one * high
      one = zero * high
      zero = rest
      end++
    }
    if (end - start < 3) continue
    const count = total - zero - one - two
    const run = hard.slice(start, start + 3).map(([first]) => first)
    const where = count === total ? '어느 길로 가도' : '일부 길에서'
    const title = `「${tensionLabel(plan, 4)}」 이상이 3번 연속됨`
    const names = run.map((unit) => `「${unit.name || plan.words.unit}」`)
    found.push(onLevel({
      id: `hard:${run[0].id}`, piece: run[1].id, fix: '쉬어 갈 곳 넣기',
      what: fork ? `${start + 1}~${end}층 · ${where} ${title}` : title,
      why: fork
        ? `${names.join(' → ')} 순서로 지나면 쉴 곳이 없습니다${count > 1n ? ` (외 ${count - 1n}개 길)` : ''}`
        : `${names.join(', ')} 사이에 쉬어 갈 곳이 없습니다`
    }))
  }
  return found
}

function storyGaps({ plan, pieces, order, rows }: Facts): Finding[] {
  if (plan.folded.includes('story')) return []
  const { unit: word } = plan.words
  const scenes = active(plan.story.scenes)
  const at = new Map(rows.flatMap((row, index) => row.map((unit) => [unit.id, { unit, index }] as const)))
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
    const place = at.get(scene.unit ?? '')
    return place ? [{ scene, ...place }] : []
  })
  const fork = rows.some((row) => row.length > 1)
  const conflicts: { start: number; end: number; i: number; j: number; count: number }[] = []
  placed.forEach(({ index, unit }, i) => {
    // 뒤에서부터 보며 중간 장면이 나오는 갈래를 제외한다. 한 층이 다 빠지면 더 앞의 장면과는 이웃할 수 없다.
    const skipped = new Set<Unit>()
    const counts = new Map<number, number>()
    for (let j = i - 1; j >= 0; j--) {
      const before = placed[j]
      if (before.unit === unit) break
      if (before.index === index || skipped.has(before.unit)) continue
      if (before.index > index) conflicts.push({ start: index, end: before.index, i, j, count: 1 })
      skipped.add(before.unit)
      const count = (counts.get(before.index) ?? 0) + 1
      if (count === rows[before.index].length) break
      counts.set(before.index, count)
    }
  })
  // 겹치는 층 구간에서는 첫 장면 쌍의 길만 그린다. 갈림길이 없으면 이야기 차례대로 모두 보인다.
  if (fork) conflicts.sort((a, b) => a.start - b.start)
  const groups: typeof conflicts = []
  for (const pair of conflicts) {
    const last = groups.at(-1)
    if (!fork || !last || pair.start > last.end) {
      groups.push(pair)
      continue
    }
    last.end = Math.max(last.end, pair.end)
    last.count++
  }
  for (const { i, j, count } of groups) {
    const { scene, index, unit } = placed[i]
    const before = placed[j]
    const skip = new Set(placed.slice(j + 1, i).map((one) => one.unit))
    const middle = rows.slice(index + 1, before.index).map((row) => row.find((one) => !skip.has(one))!)
    const route = [unit, ...middle, before.unit].map((one, offset) => `${index + offset + 1}층 「${one.name || word}」`).join(' → ')
    found.push(onHome('scene', {
      id: fork ? `order:${before.scene.id}:${scene.id}` : `order:${before.scene.id}`, piece: scene.id, fix: '이야기 순서 맞추기',
      what: `${quoted(scene.title, '이', '가')} 「${before.scene.title}」보다 먼저 나옴`,
      why: fork
        ? `이야기와 달리 ${route} 순서로 지나갑니다${count > 1 ? ` (외 ${count - 1}쌍)` : ''}`
        : `이야기에서는 뒤에 나오지만, 레벨에서는 ${josa(unit.name || word, '을', '를')} 먼저 지나갑니다`
    }))
  }
  const needs = seedNeeds(plan, rows)
  scenes.forEach((scene) => {
    for (const { seed, state, planter, route } of needs.get(scene.id) ?? []) {
      if (route) {
        found.push(onHome('scene', {
          id: `route:${scene.id}:${seed.id}`, piece: scene.id, fix: '갈림길 앞이나 빠진 길에 복선 심기',
          what: `「${scene.title || '제목 없는 장면'}」에 필요한 복선을 못 보고 올 수 있음`,
          why: `${route} 순서로 가면 ${quoted(seed.text || '이름 없음', '을', '를')} 알 수 없습니다`
        }))
        continue
      }
      if (state === 'missing') {
        found.push(onHome('scene', {
          id: `missing:${scene.id}:${seed.id}`, piece: scene.id, fix: '복선을 심을 장면 정하기',
          what: `「${scene.title || '제목 없는 장면'}」에 필요한 복선을 심지 않음`,
          why: `플레이어에게 ${quoted(seed.text || '이름 없음', '을', '를')} 알려 주는 장면이 없습니다`
        }))
        continue
      }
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
