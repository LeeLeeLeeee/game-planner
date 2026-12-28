import { showDay } from './shapes'
import { startingColor } from './edit'
import type { GameReading, RoomSketch } from './game'
import { CONFIDENCE_LABELS, GENRE_INFO, SCENE_KIND_LABELS, SHAPE_INFO, SYSTEM_KIND_LABELS, tensionLabel } from './genres'
import { goalText } from './goal'
import { minutesText } from './korean'
import { activeDoors, forkText, stageElements, startUnit } from './level'
import type { GameView } from './match'
import { linkLines } from './links'
import { keyClashes, musicText } from './look'
import { active, activePieces, pieceName, type PieceRef } from './pieces'
import { actionText, amountLines, cellOf, criteria, deckCount, doorLines, hudText, introLines, itemSeasonText, levelNotes, loopText, sketchText, noted, unitDetails, workGroups, writtenActions, writtenLoops } from './planText'
import { OVERHEAD_SKETCH_USE, sketchOf, SKETCH } from './sketch'
import { planSchema, type LoopPart, type Plan, type Unit } from './plan'

/**
 * 기획 전체를 AI 에이전트나 사람이 읽을 글(Markdown)로 적는다. 조각은 id가 아니라 이름으로 부른다.
 * 게임을 이었으면 어느 조각이 게임의 어느 폴더인지도 적어, 읽은 이가 바로 찾아가게 한다.
 */
export function planBrief(plan: Plan, linked?: { game: GameReading; view: GameView }): string {
  const { intro, world, story, rules, look, words, level } = plan
  const pieces = activePieces(plan)
  const { order, stuck, elementsOf } = stageElements(plan, pieces)
  const sketches = new Map([...order, ...stuck].map((unit) => [unit, sketchOf(unit)]))
  const names = (ids: (string | null)[]): string => ids.flatMap((id) => (id && pieces.has(id) ? [pieceName(pieces.get(id) as PieceRef)] : [])).join(', ')
  const endpoint = (id: string, part?: LoopPart): string => {
    const ref = pieces.get(id)
    if (ref?.kind !== 'loop') return names([id])
    const label = ref.piece.tag || '재미 루프'
    if (!part) return `${label} 전체`
    const cell = ref.piece[part] || { act: '행동', gain: '얻는 것', change: '달라지는 것' }[part]
    return `${label} · ${cell}`
  }

  const fork = level.shapes[0] === 'fork'
  const unitText = (unit: Unit, title: string): string => [
    title, unit.line,
    list([
      noted('긴장도', `${unit.tension}/5 (${tensionLabel(plan, unit.tension)})${unit.boss ? ', 큰 고비' : ''}`), noted('플레이 시간', minutesText(unit.minutes)),
      ...unitDetails(plan, unit), sketchText(look.view, sketches.get(unit)),
      noted('장소', names([unit.place])), noted(words.foe, names(unit.foes)), noted(elementsOf(unit).gainLabel, names(elementsOf(unit).gains)),
      ...elementsOf(unit).learned.map(({ label, ids }) => noted(label, names(ids))),
      noted('필요한 것', names(elementsOf(unit).needs)), noted('목표', goalText(plan, unit))
    ])
  ].filter(Boolean).join('\n\n')
  const doors = doorLines(plan, pieces, names)
  const confidence = (conf: 'tried' | 'decided') => {
    const ids = [...pieces.values()].filter(({ piece }) => piece.conf === conf).map(({ piece }) => piece.id)
    return noted(CONFIDENCE_LABELS[conf], names(ids))
  }

  return [
    `# ${plan.title || '이름 없는 게임'} 기획`,
    '게임을 구현할 때 참고하는 기획서입니다. 내용이 게임에 자동으로 반영되지는 않습니다. 여기에 없는 내용은 아직 정하지 않았습니다.',
    list([
      noted('장르', plan.genres.map((genre) => GENRE_INFO[genre].label).join(', ')), noted('한 줄 소개', [intro.who, intro.does, intro.but].filter(Boolean).join(' ')),
      noted('기획 원칙', intro.pillar), noted('타깃 플레이어', intro.audience), ...introLines(plan),
      ...colorLines(look)
    ]),
    section('반복되는 재미', list(writtenLoops(plan).map(loopText))),
    section('비슷한 게임', list(active(intro.similar).map((one) => sentence(one.name, noted('비슷한 점', one.same), noted('다른 점', one.different))))),
    section('세계관', parts([
      ['세계의 규칙', active(world.laws).map((law) => sentence(law.text, law.why && `이유: ${law.why}`))],
      ['장소', active(world.places).map((place) => sentence(named(place), noted('그림', place.art)))], ['세력', active(world.sides).map((side) => sentence(named(side), noted('색', side.color === look.colors[1] ? '' : side.color)))], ['과거 사건', active(world.past).map(named)]
    ])),
    section('이야기', [story.backdrop, parts([
      ['장면(순서대로)', active(story.scenes).map((scene) => sentence(`**${scene.title || '이름 없음'}** (${SCENE_KIND_LABELS[scene.kind]})`, scene.line, scene.words > 0 && `대사 ${scene.words}자`,
        noted('나오는 곳', names([scene.unit])), noted('나오는 인물', names(scene.people)), noted('여기서 까는 복선', names(scene.plants)), noted('먼저 알아야 하는 것', names(scene.needs))))],
      ['복선', active(story.seeds).map((seed) => seed.text)],
      ['인물', active(story.people).map((person) => sentence(`**${person.name || '이름 없음'}**`, noted('원하는 것', person.want), noted('할 수 있는 것', person.can), artText(person, startingColor(plan, story.people.indexOf(person)))))]
    ])].filter(Boolean).join('\n\n')),
    section('규칙과 성장', parts([
      ['규칙', active(rules.systems).filter((rule) => rule.name || rule.line).map((rule) => sentence(`**${rule.name || '이름 미정'}** (${SYSTEM_KIND_LABELS[rule.kind]})`, rule.line))],
      ['성장(순서대로)', active(rules.steps).filter((step) => step.name || step.line || step.at).map((step) => sentence(`**${step.name || '이름 미정'}**`, step.line, noted('언제', step.at)))],
      ['버튼으로 하는 일', writtenActions(plan).map(actionText)],
      ['버튼 중복 확인', keyClashes(plan).map((one) => one.text)]
    ])),
    ...plan.sets.map((set) => section(set.name || words[set.role], list([...criteria(plan, set), ...active(set.items).map((item) =>
      sentence([`**${item.name || '이름 없음'}**${item.boss ? ' (보스)' : ''}`, itemSeasonText(plan, set, item)].filter(Boolean).join(' · '), item.line, deckCount(plan, set, item), cellOf(set, item), artText(item, startingColor(plan, set.items.indexOf(item))),
        noted(set.role === 'item' ? '대신 잃는 것' : '대처법', item.lose), noted('요구하는 행동', names([item.tests]))))]))),
    section(`레벨과 난이도: ${level.shapes.map((shape) => SHAPE_INFO[shape].label).join(', ')}`, [
      ...levelNotes(plan, order, names),
      ...fork ? forkText(plan, (unit, title, branch) => unitText(unit, `${branch ? '####' : '###'} ${title}`), '### ')
        : order.map((unit, i) => unitText(unit, `### ${i + 1}. ${unit.name || '이름 없음'}`)),
      ...stuck.map((unit) => unitText(unit, `### (지금은 갈 수 없음) ${unit.name || '이름 없음'}`)),
      doors.length ? `### 연결된 문\n\n${list(doors)}` : ''
    ].filter(Boolean).join('\n\n')),
    showDay(plan) ? section('하루', list(active(level.day).map(named))) : '',
    section('연결', list(plan.links.filter((link) => pieces.has(link.a) && pieces.has(link.b)).flatMap(linkLines).map((link) => `${endpoint(link.a, link.part)} ${link.flow === 'both' ? '↔' : '→'} ${endpoint(link.b, link.part)}${link.note ? `: ${link.note}` : ''}`))),
    section('HUD', list(active(look.hud).map((one) => sentence(named(one), hudText(one))))),
    section('음악', list(active(look.music).map((one) => musicText(one, pieces)))),
    section('첫 장면', look.line),
    section('제작 분량', list(amountLines(plan))),
    ...workGroups(plan).map(([title, rows]) => section(title, list(rows))),
    section('확신', list([confidence('tried'), confidence('decided')])),
    linked ? section('현재 게임에 있는 것', gameText(linked.game, linked.view, pieces)) : '',
    section('방 배치표', layoutText(plan, sketches))
  ].filter(Boolean).join('\n\n') + '\n'
}

function gameText(game: GameReading, { made, differences }: GameView, pieces: Map<string, PieceRef>): string {
  const rows = [...made.values()].flatMap(({ piece, state, asset, room }) => {
    const ref = pieces.get(piece)
    const folder = room?.folder ?? asset?.folder
    if (!ref || state === 'none') return []
    if (state === 'noArt') return [`${pieceName(ref)}: 그림 없이 사용`]
    const where = state === 'inGame' ? '게임에 있음' : '만드는 중'
    return [`${pieceName(ref)}: ${where}${folder ? `, ${room ? '방' : '에셋'} 폴더 \`${folder}\`` : ''}`]
  })
  const gaps = differences.map((one) => `${one.what}: 기획은 ${one.plan}, 게임은 ${one.game}`)
  return [`게임 폴더: \`${game.folder}\``, parts([['제작 현황', rows], ['기획과 게임이 다른 곳', gaps]])].filter(Boolean).join('\n\n')
}

function colorLines(look: Plan['look']): string[] {
  const first = planSchema.shape.look.parse(undefined)
  return [
    ...look.colors.map((color, i) => color === first.colors[i] ? '' : noted(i ? '보조 색상' : '주 색상', color)),
    ...look.palette.map((color, i) => color === first.palette[i] ? '' : noted(`배경 색 ${i + 1}`, color))
  ]
}

const artText = ({ icon, color, noArt }: { icon: string; color: string; noArt: boolean }, first: string): string =>
  sentence(noted('아이콘', icon), noted('색', color === first ? '' : color), noArt && '그림 없이 사용')
const sentence = (...texts: (string | false)[]): string => texts.filter(Boolean).join('. ')
const named = ({ name, line }: { name: string; line: string }): string => sentence(`**${name || '이름 없음'}**`, line)
const list = (rows: string[]): string => rows.filter(Boolean).map((row) => `- ${row}`).join('\n')
const section = (title: string, body: string): string => (body ? `## ${title}\n\n${body}` : '')
const parts = (groups: [string, string[]][]): string => groups.filter(([, rows]) => rows.length).map(([title, rows]) => `### ${title}\n\n${list(rows)}`).join('\n\n')

function layoutText(plan: Plan, sketches: Map<Unit, RoomSketch | undefined>): string {
  const start = startUnit(plan)
  const doors = new Map<string, number>()
  for (const { a, b } of activeDoors(plan)) {
    if (a === b) continue
    for (const id of [a, b]) doors.set(id, (doors.get(id) ?? 0) + 1)
  }
  const rooms = [...sketches].flatMap(([unit, sketch]) => {
    if (!sketch) return []
    const name = (unit.name.trim() || '이름 없음').replace(/\s+/g, ' ').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const title = [name, unit === start && '시작 방', `연결된 문 ${doors.get(unit.id) ?? 0}개`].filter(Boolean).join(' · ')
    return [
      '<details>', `<summary>${title}</summary>`, '',
      '```', sketchPicture(sketch), '```', '',
      '| 도형 | x | y | 너비 | 높이 |', '| --- | --- | --- | --- | --- |',
      ...sketch.blocks.map((block, i) => `| ${i + 1} | ${block.join(' | ')} |`),
      '', '</details>'
    ].join('\n')
  })
  if (!rooms.length) return ''
  return [
    `${SKETCH.width}×${SKETCH.height}칸에서 왼쪽 위가 (0, 0)입니다. 오른쪽으로 x, 아래로 y가 늘어납니다.`,
    '가로로 긴 도형은 `=`, 세로로 긴 도형은 `|`, 정사각형은 `#`입니다. 정확한 크기는 표를 보세요.',
    ...(plan.look.view === 'side' ? [] : [`Workbench에서 ${OVERHEAD_SKETCH_USE}.`]),
    ...rooms
  ].join('\n\n')
}

// 고정폭 글자의 높이가 폭의 두 배쯤 된다. 가장자리의 작은 네모도 한 글자는 남긴다.
function sketchPicture({ size: [width, height], blocks }: RoomSketch): string {
  const cols = 48
  const rows = Math.round(cols * height / width / 2)
  const grid = Array.from({ length: rows }, () => ['.', ...Array<string>(cols - 2).fill(' '), '.'])
  for (const [x, y, w, h] of blocks) {
    const left = Math.min(cols - 1, Math.round(x * cols / width))
    const top = Math.min(rows - 1, Math.round(y * rows / height))
    const right = Math.max(left + 1, Math.round((x + w) * cols / width))
    const bottom = Math.max(top + 1, Math.round((y + h) * rows / height))
    const mark = w > h ? '=' : w < h ? '|' : '#'
    for (let row = top; row < bottom; row++) grid[row].fill(mark, left, right)
  }
  return grid.map((row) => row.join('')).join('\n')
}
