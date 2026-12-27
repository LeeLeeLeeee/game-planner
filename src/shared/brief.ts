import type { GameReading } from './game'
import { GENRE_INFO, SCENE_KIND_LABELS, SHAPE_INFO, SYSTEM_KIND_LABELS, tensionLabel, VIEW_LABELS } from './genres'
import { doorText, goalText } from './goal'
import { minutesText } from './korean'
import { forkText, activeDoors, stageElements, startUnit } from './level'
import type { GameView } from './match'
import { linkLines } from './links'
import { musicText } from './look'
import { active, activePieces, pieceName, type PieceRef } from './pieces'
import type { LoopPart, Plan, Unit } from './plan'

/**
 * 기획 전체를 AI 에이전트나 사람이 읽을 글(Markdown)로 적는다. 조각은 id가 아니라 이름으로 부른다.
 * 게임을 이었으면 어느 조각이 게임의 어느 폴더인지도 적어, 읽은 이가 바로 찾아가게 한다.
 */
export function planBrief(plan: Plan, linked?: { game: GameReading; view: GameView }): string {
  const { intro, world, story, rules, look, words, level } = plan
  const pieces = activePieces(plan)
  const { order, stuck, elementsOf } = stageElements(plan, pieces)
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
      level.shapes[0] === 'time' || (fork && level.shapes.includes('time') && unit.byShape.time) ? `도구 고르기 ${unit.byShape.time?.picks ?? 0}회` : '',
      noted('장소', names([unit.place])), noted(words.foe, names(unit.foes)), noted('처음 얻는 것', names(elementsOf(unit).gains)),
      ...elementsOf(unit).learned.map(({ label, ids }) => noted(label, names(ids))),
      noted('필요한 것', names(elementsOf(unit).needs)), noted('목표', goalText(plan, unit))
    ])
  ].filter(Boolean).join('\n\n')
  const doors = activeDoors(plan).map((door) => `${names([door.a])} ${door.opens ? '→' : '↔'} ${names([door.b])}${door.need || door.opens ? ` (${doorText(door, pieces)} 필요)` : ''}`)
  const start = startUnit(plan)

  return [
    `# ${plan.title || '이름 없는 게임'} 기획`,
    '게임을 구현할 때 참고하는 기획서입니다. 내용이 게임에 자동으로 반영되지는 않습니다. 여기에 없는 내용은 아직 정하지 않았습니다.',
    list([
      noted('장르', plan.genres.map((genre) => GENRE_INFO[genre].label).join(', ')), noted('한 줄 소개', [intro.who, intro.does, intro.but].filter(Boolean).join(' ')),
      noted('기획 원칙', intro.pillar), noted('타깃 플레이어', intro.audience), noted('1회 플레이 시간', minutesText(intro.sessionMinutes)),
      noted('총 플레이 시간', intro.totalMinutes ? minutesText(intro.totalMinutes) : ''),
      noted('화면', `${look.width}×${look.height}, ${VIEW_LABELS[look.view]}, 주인공 키는 화면 높이의 ${look.heroPercent}%`)
    ]),
    section('반복되는 재미', list(active(intro.loops).filter((loop) => loop.act).map((loop) => `${loop.tag ? `**${loop.tag}** ` : ''}${[loop.act, loop.gain, loop.change].filter(Boolean).join(' → ')}${loop.why ? `. 또 하고 싶은 이유: ${loop.why}` : ''}`))),
    section('세계관', parts([
      ['세계의 규칙', active(world.laws).map((law) => sentence(law.text, law.why && `이유: ${law.why}`))],
      ['장소', active(world.places).map(named)], ['세력', active(world.sides).map(named)], ['과거 사건', active(world.past).map(named)]
    ])),
    section('이야기', [story.backdrop, parts([
      ['장면(순서대로)', active(story.scenes).map((scene) => sentence(`**${scene.title || '이름 없음'}** (${SCENE_KIND_LABELS[scene.kind]})`, scene.line,
        noted('나오는 곳', names([scene.unit])), noted('나오는 인물', names(scene.people)), noted('여기서 까는 복선', names(scene.plants)), noted('먼저 알아야 하는 것', names(scene.needs))))],
      ['인물', active(story.people).map((person) => sentence(`**${person.name || '이름 없음'}**`, noted('원하는 것', person.want), noted('할 수 있는 것', person.can)))]
    ])].filter(Boolean).join('\n\n')),
    section('규칙과 성장', parts([
      ['규칙', active(rules.systems).filter((rule) => rule.name).map((rule) => sentence(`**${rule.name}** (${SYSTEM_KIND_LABELS[rule.kind]})`, rule.line))],
      ['성장(순서대로)', active(rules.steps).filter((step) => step.name).map((step) => sentence(`**${step.name}**`, step.line, noted('언제', step.at)))],
      ['버튼으로 하는 일', active(look.actions).filter((action) => action.name).map((action) => `${action.name}${action.key || action.pad ? ` (${[action.key, action.pad && `패드 ${action.pad}`].filter(Boolean).join(', ')})` : ''}${action.ability ? ', 플레이 중 얻는 능력' : ''}`)]
    ])),
    ...plan.sets.map((set) => section(set.name || words[set.role], list(active(set.items).map((item) =>
      sentence(`**${item.name || '이름 없음'}**${item.boss ? ' (보스)' : ''}`, item.line, noted(set.role === 'item' ? '대신 잃는 것' : '대처법', item.lose), noted('요구하는 행동', names([item.tests]))))))),
    section(`레벨과 난이도: ${level.shapes.map((shape) => SHAPE_INFO[shape].label).join(', ')}`, [
      noted('시작', !fork && start ? names([start.id]) : ''),
      ...fork ? forkText(plan, (unit, title, branch) => unitText(unit, `${branch ? '####' : '###'} ${title}`), '### ')
        : order.map((unit, i) => unitText(unit, `### ${i + 1}. ${unit.name || '이름 없음'}`)),
      ...stuck.map((unit) => unitText(unit, `### (지금은 갈 수 없음) ${unit.name || '이름 없음'}`)),
      doors.length ? `### 연결된 문\n\n${list(doors)}` : ''
    ].filter(Boolean).join('\n\n')),
    section('연결', list(plan.links.filter((link) => pieces.has(link.a) && pieces.has(link.b)).flatMap(linkLines).map((link) => `${endpoint(link.a, link.part)} ${link.flow === 'both' ? '↔' : '→'} ${endpoint(link.b, link.part)}${link.note ? `: ${link.note}` : ''}`))),
    section('HUD', list(active(look.hud).filter((one) => one.name).map(named))),
    section('음악', list(active(look.music).map((one) => musicText(one, pieces)))),
    section('첫 장면', look.line),
    section('만들지 않기로 한 것', list(active(plan.make.work).filter((work) => work.when === 'never').map((work) => work.name))),
    linked ? section('현재 게임에 있는 것', gameText(linked.game, linked.view, pieces)) : ''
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

const noted = (label: string, value: string): string => (value ? `${label}: ${value}` : '')
const sentence = (...texts: (string | false)[]): string => texts.filter(Boolean).join('. ')
const named = ({ name, line }: { name: string; line: string }): string => sentence(`**${name || '이름 없음'}**`, line)
const list = (rows: string[]): string => rows.filter(Boolean).map((row) => `- ${row}`).join('\n')
const section = (title: string, body: string): string => (body ? `## ${title}\n\n${body}` : '')
const parts = (groups: [string, string[]][]): string => groups.filter(([, rows]) => rows.length).map(([title, rows]) => `### ${title}\n\n${list(rows)}`).join('\n\n')
