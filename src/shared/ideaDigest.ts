import { GENRE_INFO, SCENE_KIND_LABELS, SHAPE_INFO, SYSTEM_KIND_LABELS, tensionLabel } from './genres'
import { goalText } from './goal'
import { minutesText } from './korean'
import { forkText, stageElements } from './level'
import { linkLines } from './links'
import { musicText } from './look'
import { active, activePieces, drawer, pieceName, type Piece } from './pieces'
import type { Item, ItemSet, Plan, Unit } from './plan'

export interface Digest {
  text: string
  /** 글에 적은 짧은 번호 → 조각 id. 후보와 이을 까닭이 없는 것(비슷한 게임, 만들 일)에는 번호가 없다. */
  ids: Map<number, string>
}

/** 기획을 AI가 읽을 글로 적는다. 조각마다 짧은 번호를 붙인다. 색, 자리, 그림 파일 이름처럼 후보와 상관없는 것은 뺀다. */
export function digest(plan: Plan): Digest {
  const pieces = activePieces(plan)
  const { order, stuck, elementsOf } = stageElements(plan, pieces)
  const ids = new Map([...pieces.values()].filter(({ kind }) => kind !== 'similar' && kind !== 'work').map(({ piece }, i) => [i + 1, piece.id]))
  const numbers = new Map([...ids].map(([number, id]) => [id, number]))
  const refs = (list: (string | null)[]): string => list.flatMap((id) => (id && numbers.has(id) ? [`[${numbers.get(id)}]`] : [])).join(' ')
  const row = (piece: Piece, ...parts: string[]): string => `${refs([piece.id]) || '-'}${piece.conf === 'decided' ? '(확정)' : ''} ${parts.filter(Boolean).join('. ')}`
  const noted = (label: string, value: string): string => (value ? `${label}: ${value}` : '')
  const block = (title: string, rows: string[]): string => (rows.length ? `## ${title}\n${rows.join('\n')}` : '')

  const { intro, world, story, rules, look, make, words } = plan
  const fork = plan.level.shapes[0] === 'fork'
  const unitRow = (unit: Unit, title: string): string =>
    row(unit, title, unit.line, `긴장도 ${tensionLabel(plan, unit.tension)}`, minutesText(unit.minutes), unit.boss ? '큰 고비' : '',
      fork && plan.level.shapes.includes('time') && unit.byShape.time ? `도구 고르기 ${unit.byShape.time.picks}회` : '',
      noted('장소', refs([unit.place])), noted(`나오는 ${words.foe}`, refs(unit.foes)), noted('얻는 것', refs(elementsOf(unit).gains)),
      ...elementsOf(unit).learned.map(({ label, ids }) => noted(label, refs(ids))),
      noted('있어야 하는 것', refs(elementsOf(unit).needs)), noted('목표', goalText(plan, unit)))
  const dropped = active(make.work).filter((work) => work.when === 'never')

  const text = [
    [
      noted('제목', plan.title), noted('장르', plan.genres.map((genre) => GENRE_INFO[genre].label).join(', ')),
      noted('한 줄 소개', [intro.who, intro.does, intro.but].filter(Boolean).join(' ')), noted('기획 원칙', intro.pillar), noted('타깃 플레이어', intro.audience),
      noted('1회 플레이 시간', minutesText(intro.sessionMinutes)), noted('가장 걱정되는 점', intro.unknown),
      noted('이 게임에서 쓰는 말', `레벨의 단위는 「${words.unit}」, 상대하는 것은 「${words.foe}」, 얻는 것은 「${words.item}」`)
    ].filter(Boolean).join('\n'),
    block('반복되는 재미', active(intro.loops).filter((loop) => loop.act || loop.gain || loop.change).map((loop) =>
      row(loop, noted(loop.tag, [loop.act, loop.gain, loop.change].filter(Boolean).join(' → ')), noted('또 하고 싶은 이유', loop.why)))),
    block('비슷한 게임', active(intro.similar).map((one) => row(one, one.name, noted('비슷한 점', one.same), noted('다른 점', one.different)))),
    block('세계의 규칙', active(world.laws).map((law) => row(law, law.text, noted('이유', law.why)))),
    block('장소', active(world.places).map((one) => row(one, one.name, one.line))),
    block('세력', active(world.sides).map((one) => row(one, one.name, one.line))),
    block('과거 사건', active(world.past).map((one) => row(one, one.name, one.line))),
    story.backdrop ? `## 배경\n${story.backdrop}` : '',
    block('이야기', active(story.scenes).map((one) => row(one, `${SCENE_KIND_LABELS[one.kind]} 「${one.title}」`, one.line, noted('나오는 곳', refs([one.unit])), noted('나오는 인물', refs(one.people))))),
    block('복선', active(story.seeds).map((one) => row(one, one.text))),
    block('인물', active(story.people).map((one) => row(one, one.name, noted('원하는 것', one.want), noted('할 수 있는 것', one.can)))),
    block('게임 규칙', active(rules.systems).map((one) => row(one, `${one.name}(${SYSTEM_KIND_LABELS[one.kind]})`, one.line))),
    block('성장', active(rules.steps).map((one) => row(one, one.name, one.line, noted('언제', one.at)))),
    ...plan.sets.map((set) => block(`${set.name}(${set.role === 'foe' ? '상대하는 것' : '얻는 것'})`,
      active(set.items).map((item) => row(item, item.name, item.line, noted('대신 잃는 것', item.lose), cellOf(set, item), item.boss ? '큰 고비' : '')))),
    block(`레벨: ${plan.level.shapes.map((shape) => SHAPE_INFO[shape].label).join(', ')}`, fork
      ? forkText(plan, unitRow, '')
      : [...order, ...stuck].map((unit, i) => unitRow(unit, `${i + 1}째 ${unit.name}`))),
    block('하루', active(plan.level.day).filter((one) => one.line).map((one) => row(one, one.name, one.line))),
    block('버튼으로 하는 일', active(look.actions).filter((one) => one.name).map((one) => row(one, one.name))),
    block('HUD', active(look.hud).filter((one) => one.name).map((one) => row(one, one.name, one.line))),
    block('음악', active(look.music).map((one) => row(one, musicText(one, pieces), noted('나오는 곳', refs([one.unit]))))),
    look.line ? `## 첫 장면\n${look.line}` : '',
    block('연결', plan.links.filter((link) => pieces.has(link.a) && pieces.has(link.b)).flatMap(linkLines).map((link) => `${refs([link.a])}${link.flow === 'both' ? '↔' : '→'}${refs([link.b])}${link.note ? ` ${link.note}` : ''}`)),
    block('만들지 않기로 한 것', dropped.map((work) => row(work, work.name))),
    block('사람이 뺀 것', drawer(plan).map((ref) => `- ${pieceName(ref)}`))
  ].filter(Boolean).join('\n\n')
  return { text, ids }
}

const cellOf = (set: ItemSet, item: Item): string =>
  set.axes.flatMap((axis) => axis.options.filter((option) => option.id === item.at[axis.id] && option.name).map((option) => `${axis.name} ${option.name}`)).join(', ')
