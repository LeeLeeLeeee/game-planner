import { showDay } from './shapes'
import { CONFIDENCE_LABELS, GENRE_INFO, SCENE_KIND_LABELS, SHAPE_INFO, SYSTEM_KIND_LABELS, tensionLabel } from './genres'
import { goalText } from './goal'
import { minutesText } from './korean'
import { forkText, stageElements } from './level'
import { linkLines } from './links'
import { musicText } from './look'
import { musicUnits } from './music'
import { active, activePieces, drawer, pieceName, type Piece } from './pieces'
import type { LoopPart, Plan, Unit } from './plan'
import { actionText, amountLines, cellOf, criteria, deckCount, doorLines, hudText, introLines, itemSeasonText, levelNotes, loopText, noted, unitDetails, workGroups, writtenActions, writtenLoops } from './planText'

export interface Digest {
  text: string
  /** 글에 적은 짧은 번호 → 조각 id. 후보와 이을 까닭이 없는 것(비슷한 게임, 만들 일)에는 번호가 없다. */
  ids: Map<number, string>
}

/** 기획을 AI가 읽을 글로 적는다. 조각마다 짧은 번호를 붙인다. 색, 지도 좌표, 그림 파일 이름처럼 후보와 상관없는 것은 뺀다. */
export function digest(plan: Plan): Digest {
  const pieces = activePieces(plan)
  const { order, stuck, elementsOf } = stageElements(plan, pieces)
  const ids = new Map([...pieces.values()].filter(({ kind }) => kind !== 'similar' && kind !== 'work').map(({ piece }, i) => [i + 1, piece.id]))
  const numbers = new Map([...ids].map(([number, id]) => [id, number]))
  const refs = (list: (string | null)[]): string => list.flatMap((id) => (id && numbers.has(id) ? [`[${numbers.get(id)}]`] : [])).join(' ')
  const row = (piece: Piece, ...parts: string[]): string => `${refs([piece.id]) || '-'}${piece.conf === 'guess' ? '' : `(${CONFIDENCE_LABELS[piece.conf]})`} ${parts.filter(Boolean).join('. ')}`
  const endpoint = (id: string, part?: LoopPart): string => {
    const ref = pieces.get(id)
    const label = refs([id]) || (ref && pieceName(ref))
    if (ref?.kind !== 'loop' || !part) return label ?? ''
    return `${label} · ${{ act: '행동', gain: '얻는 것', change: '달라지는 것' }[part]}`
  }
  const block = (title: string, rows: string[]): string => (rows.length ? `## ${title}\n${rows.join('\n')}` : '')

  const { intro, world, story, rules, look, level, words } = plan
  const fork = plan.level.shapes[0] === 'fork'
  const unitRow = (unit: Unit, title: string): string =>
    row(unit, title, unit.line, `긴장도 ${tensionLabel(plan, unit.tension)}`, minutesText(unit.minutes), unit.boss ? '큰 고비' : '',
      ...unitDetails(plan, unit),
      noted('장소', refs([unit.place])), noted(`나오는 ${words.foe}`, refs(unit.foes)), noted('얻는 것', refs(elementsOf(unit).gains)),
      ...elementsOf(unit).learned.map(({ label, ids }) => noted(label, refs(ids))),
      noted('있어야 하는 것', refs(elementsOf(unit).needs)), noted('목표', goalText(plan, unit)))

  const text = [
    [
      noted('제목', plan.title), noted('장르', plan.genres.map((genre) => GENRE_INFO[genre].label).join(', ')),
      noted('한 줄 소개', [intro.who, intro.does, intro.but].filter(Boolean).join(' ')), noted('기획 원칙', intro.pillar), noted('타깃 플레이어', intro.audience),
      ...introLines(plan)
    ].filter(Boolean).join('\n'),
    block('반복되는 재미', writtenLoops(plan).map((loop) => row(loop, loopText(loop)))),
    block('비슷한 게임', active(intro.similar).map((one) => row(one, one.name, noted('비슷한 점', one.same), noted('다른 점', one.different)))),
    block('세계의 규칙', active(world.laws).map((law) => row(law, law.text, noted('이유', law.why)))),
    block('장소', active(world.places).map((one) => row(one, one.name, one.line))),
    block('세력', active(world.sides).map((one) => row(one, one.name, one.line))),
    block('과거 사건', active(world.past).map((one) => row(one, one.name, one.line))),
    story.backdrop ? `## 배경\n${story.backdrop}` : '',
    block('이야기', active(story.scenes).map((one) => row(one, `${SCENE_KIND_LABELS[one.kind]} 「${one.title}」`, one.line,
      one.words ? `대사 ${one.words}자` : '', noted('나오는 곳', refs([one.unit])), noted('나오는 인물', refs(one.people)),
      noted('여기서 까는 복선', refs(one.plants)), noted('먼저 알아야 하는 것', refs(one.needs))))),
    block('복선', active(story.seeds).map((one) => row(one, one.text))),
    block('인물', active(story.people).map((one) => row(one, one.name, noted('원하는 것', one.want), noted('할 수 있는 것', one.can), one.noArt ? '그림 없이 사용' : ''))),
    block('게임 규칙', active(rules.systems).map((one) => row(one, `${one.name}(${SYSTEM_KIND_LABELS[one.kind]})`, one.line))),
    block('성장', active(rules.steps).map((one) => row(one, one.name, one.line, noted('언제', one.at)))),
    ...plan.sets.map((set) => block(`${set.name}(${set.role === 'foe' ? '상대하는 것' : '얻는 것'})`,
      [...criteria(plan, set), ...active(set.items).map((item) => row(item, [item.name, itemSeasonText(plan, set, item)].filter(Boolean).join(' · '), item.line, noted(set.role === 'item' ? '대신 잃는 것' : '대처법', item.lose),
        deckCount(plan, set, item), cellOf(set, item), noted('요구하는 행동', refs([item.tests])), item.noArt ? '그림 없이 사용' : '', item.boss ? '큰 고비' : ''))])),
    block(`레벨: ${level.shapes.map((shape) => SHAPE_INFO[shape].label).join(', ')}`, [
      ...levelNotes(plan, order, refs),
      ...fork ? forkText(plan, unitRow, '') : order.map((unit, i) => unitRow(unit, `${i + 1}째 ${unit.name}`)),
      ...stuck.map((unit) => unitRow(unit, `(지금은 갈 수 없음) ${unit.name}`))
    ]),
    block('연결된 문', doorLines(plan, pieces, refs)),
    showDay(plan) ? block('하루', active(level.day).map((one) => row(one, one.name, one.line))) : '',
    block('버튼으로 하는 일', writtenActions(plan).map((one) => row(one, actionText(one)))),
    block('HUD', active(look.hud).map((one) => row(one, one.name, one.line, hudText(one)))),
    block('음악', active(look.music).map((one) => row(one, musicText(one, pieces), noted('나오는 곳', refs(musicUnits(one)))))),
    look.line ? `## 첫 장면\n${look.line}` : '',
    block('연결', plan.links.filter((link) => pieces.has(link.a) && pieces.has(link.b)).flatMap(linkLines).map((link) => `${endpoint(link.a, link.part)}${link.flow === 'both' ? '↔' : '→'}${endpoint(link.b, link.part)}${link.note ? ` ${link.note}` : ''}`)),
    block('제작 분량', amountLines(plan)),
    ...workGroups(plan).map(([title, rows]) => block(title, rows)),
    block('사람이 뺀 것', drawer(plan).map((ref) => `- ${pieceName(ref)}${ref.piece.later ? ' (다음 게임으로)' : ''}`))
  ].filter(Boolean).join('\n\n')
  return { text, ids }
}
