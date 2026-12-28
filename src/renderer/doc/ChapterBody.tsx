import { showDay } from '../../shared/shapes'
import type { ReactNode } from 'react'
import { addDocumentUnit } from '../../shared/edit'
import { minutesText } from '../../shared/korean'
import { SCENE_KIND_LABELS, SYSTEM_KIND_LABELS, tensionLabel } from '../../shared/genres'
import { goalText } from '../../shared/goal'
import { activeUnits } from '../../shared/level'
import { aboutWhen, endDate } from '../../shared/make'
import { active, type PieceKind, type PieceTypes } from '../../shared/pieces'
import { deckCount, deckSummary, itemSeasonText, unitDetails } from '../../shared/planText'
import type { Plan } from '../../shared/plan'
import { IntroLine, LOOP_ASKS, type IntroText } from '../intro/IntroLine'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { PieceText, type TextField } from '../plan/parts'
import { useFold } from '../plan/useFold'
import { EditableText } from '../ui/EditableText'
import { documentLevel, type Chapter } from './chapters'
import { FirstScene, LooseArt, PieceArt } from './DocArt'

interface BodyProps {
  chapter: Chapter
  /** 비어 있어도 보일 칸인가: 커서가 있거나 방금 적기를 누른 칸. */
  isOpen: (key: string) => boolean
}

/** 장 하나의 글. 빈 칸은 그 조각을 쓰고 있을 때만 보이고, 더할 것은 장의 끝에 모은다. */
export function ChapterBody({ chapter, isOpen }: BodyProps) {
  const View = BODIES[chapter]
  return <View isOpen={isOpen} />
}

type View = (props: Pick<BodyProps, 'isOpen'>) => ReactNode

interface Line<K extends PieceKind> { field: TextField<K>; ask: string; label?: string }
interface GroupProps<K extends PieceKind> {
  title?: string
  kind: K
  pieces: PieceTypes[K][]
  name: Line<K>
  lines?: Line<K>[]
  /** 도구에서 정한 값을 읽기만 하는 줄. */
  details?: (piece: PieceTypes[K]) => string[]
  note?: (piece: PieceTypes[K]) => string
}

/** 같은 종류의 조각들. 쓰지 않은 조각은 자리를 차지하지 않는다. */
function Group<K extends PieceKind>({ title, kind, pieces, name, lines = [], note, details }: GroupProps<K>) {
  const { selected, focus } = usePlan()
  const shown = active(pieces as (PieceTypes[K] & { out: boolean })[]).filter((piece) => isOn(piece.id) || !isUnwritten(piece, [name, ...lines]) || details?.(piece).length)
  function isOn(id: string): boolean {
    return selected === id || focus.key.startsWith(`${id}:`)
  }
  if (!shown.length) return null
  return (
    <>
      {title && <h3>{title}</h3>}
      {shown.map((piece) => {
        const meta = note?.(piece)
        return (
          <article key={piece.id} className={`doc-piece ${selected === piece.id ? 'sel' : ''} ${lines.length ? '' : 'single'}`} data-part={piece.id} data-piece-part="">
            <PieceArt id={piece.id} />
            <h4><PieceText kind={kind} piece={piece} field={name.field} placeholder={name.ask} /></h4>
            {meta && <p className="doc-note">{meta}</p>}
            {lines.filter((line) => isOn(piece.id) || textOf(piece, line.field)).map((line) => (
              <div key={line.field} className="doc-line">
                {line.label && <small>{line.label}</small>}
                <p><PieceText kind={kind} piece={piece} field={line.field} placeholder={line.ask} /></p>
              </div>
            ))}
            {details?.(piece).map((text, index) => <p key={index} className="doc-note">{text}</p>)}
          </article>
        )
      })}
    </>
  )
}

const textOf = (piece: object, field: string): string => String(new Map(Object.entries(piece)).get(field) ?? '')
const isUnwritten = (piece: object, lines: { field: string }[]): boolean => lines.every(({ field }) => !textOf(piece, field))

interface AddProps<K extends PieceKind> { kind: K; pieces: PieceTypes[K][]; field: TextField<K>; label?: string; setId?: string }

/** 조각 하나를 더해 바로 쓰게 한다. 이름도 없는 조각이 이미 있으면 그것부터 쓴다. */
function Add<K extends PieceKind>({ kind, pieces, field, label, setId }: AddProps<K>) {
  const { plan, add, create, shape, go } = usePlan()
  const empty = active(pieces as (PieceTypes[K] & { out: boolean })[]).find((piece) => !textOf(piece, field))
  const press = (): void => {
    if (empty) go('doc', empty.id, field)
    else if (kind === 'unit') create('unit', (before) => addDocumentUnit(before, shape), `${plan.words.unit} 추가`)
    else add(kind, setId)
  }
  return <button onClick={press}>+ {label ?? kindLabel(plan, kind)}</button>
}

const Adds = ({ children }: { children: ReactNode }) => <div className="doc-adds" onClick={(event) => event.stopPropagation()}>{children}</div>

/** `after`가 있으면 그 칸을 쓴 뒤에 권한다. */
const LABELLED: { field: IntroText; label: string; ask: string; after?: IntroText }[] = [
  { field: 'pillar', label: '기획 원칙', ask: '꼭 지킬 원칙은?' },
  { field: 'audience', label: '타깃 플레이어', ask: '누가 언제 즐길 게임인가요?' },
  { field: 'unknown', label: '가장 걱정되는 점', ask: '재미있을지 확신이 안 드는 부분은?' },
  { field: 'test', label: '테스트 방법', ask: '가장 간단하게 확인할 방법은?', after: 'unknown' },
  { field: 'tested', label: '테스트 결과', ask: '테스트한 뒤 결과를 적어 주세요', after: 'test' }
]

const Intro: View = ({ isOpen }) => {
  const { plan, go } = usePlan()
  const { intro } = plan
  const isShown = (field: IntroText): boolean => Boolean(intro[field]) || isOpen(`intro:${field}`)
  const loops = active(intro.loops)
  return (
    <>
      {LABELLED.filter(({ field }) => isShown(field)).map(({ field, label, ask }) => (
        <div key={field} className="doc-line"><small>{label}</small><p><IntroLine field={field} placeholder={ask} label={label} /></p></div>
      ))}
      <Group title="반복되는 재미" kind="loop" pieces={intro.loops} note={(loop) => loop.tag} name={{ field: 'act', ask: LOOP_ASKS.act }} lines={[
        { field: 'gain', label: '얻는 것', ask: LOOP_ASKS.gain }, { field: 'change', label: '달라지는 것', ask: LOOP_ASKS.change }, { field: 'why', label: '다시 하고 싶은 이유', ask: '왜 다시 하고 싶을까요?' }
      ]} />
      <Group title="비슷한 게임" kind="similar" pieces={intro.similar} name={{ field: 'name', ask: '게임 이름' }} lines={[{ field: 'same', label: '비슷한 점', ask: '무엇이 비슷한가요?' }, { field: 'different', label: '다른 점', ask: '무엇이 다른가요?' }]} />
      <Adds>
        {LABELLED.filter(({ field, after }) => !isShown(field) && (!after || intro[after])).map(({ field, label }) => <button key={field} onClick={() => go('doc', null, field)}>+ {label}</button>)}
        {loops.filter((loop) => !loop.act).map((loop) => <button key={loop.id} onClick={() => go('doc', loop.id, 'act')}>+ {loop.tag ? `${loop.tag}마다 하는 일` : '반복되는 재미'}</button>)}
        <Add kind="similar" pieces={intro.similar} field="name" />
      </Adds>
    </>
  )
}

const World: View = () => {
  const { laws, places, sides, past } = usePlan().plan.world
  return (
    <>
      <Group title="세계의 규칙" kind="law" pieces={laws} name={{ field: 'text', ask: '어떤 규칙이 있나요?' }} lines={[{ field: 'why', label: '이유', ask: '왜 그런가요?' }]} />
      <Group title="장소" kind="place" pieces={places} name={{ field: 'name', ask: '장소 이름' }} lines={[{ field: 'line', ask: '어떤 곳인가요?' }]} />
      <Group title="세력" kind="side" pieces={sides} name={{ field: 'name', ask: '세력 이름' }} lines={[{ field: 'line', ask: '무엇을 하는 세력인가요?' }]} />
      <Group title="과거 사건" kind="past" pieces={past} name={{ field: 'name', ask: '사건 이름' }} lines={[{ field: 'line', ask: '무슨 일이 있었나요?' }]} />
      <LooseArt chapter="world" />
      <Adds><Add kind="law" pieces={laws} field="text" /><Add kind="place" pieces={places} field="name" /><Add kind="side" pieces={sides} field="name" /><Add kind="past" pieces={past} field="name" /></Adds>
    </>
  )
}

const Story: View = ({ isOpen }) => {
  const { plan, edit } = usePlan()
  const [isFolded, toggle] = useFold('story')
  const { backdrop, scenes, seeds, people } = plan.story
  return (
    <>
      {(isFolded || backdrop || isOpen('story:backdrop')) && (
        <div className="doc-line"><small>배경</small><p><EditableText value={backdrop} placeholder="왜 이런 일이 벌어지나요?" name="story:backdrop" onCommit={(text) => edit((before) => ({ ...before, story: { ...before.story, backdrop: text } }), '배경 한 줄')} /></p></div>
      )}
      {!isFolded && <Group title="장면" kind="scene" pieces={scenes} note={(scene) => (scene.kind === 'scene' ? '' : SCENE_KIND_LABELS[scene.kind])} name={{ field: 'title', ask: '무슨 일이 일어나나요?' }} lines={[{ field: 'line', ask: '한 줄로 설명해 주세요' }]} />}
      {!isFolded && <Group title="복선" kind="seed" pieces={seeds} name={{ field: 'text', ask: '어떤 복선인가요?' }} />}
      <Group title="인물" kind="person" pieces={people} name={{ field: 'name', ask: '이름' }} lines={[{ field: 'want', label: '원하는 것', ask: '무엇을 원하나요?' }, { field: 'can', label: '할 수 있는 일', ask: '무엇을 할 수 있나요?' }]} />
      <LooseArt chapter="story" />
      <Adds>
        {isFolded ? <button onClick={toggle}>이야기 펼치기</button> : <><Add kind="scene" pieces={scenes} field="title" label="장면" /><Add kind="seed" pieces={seeds} field="text" /></>}
        <Add kind="person" pieces={people} field="name" />
      </Adds>
    </>
  )
}

const Rules: View = () => {
  const { systems, steps } = usePlan().plan.rules
  return (
    <>
      <Group title="규칙" kind="system" pieces={systems} note={(rule) => SYSTEM_KIND_LABELS[rule.kind]} name={{ field: 'name', ask: '규칙 이름' }} lines={[{ field: 'line', ask: '어떻게 작동하나요?' }]} />
      <Group title="성장" kind="step" pieces={steps} name={{ field: 'name', ask: '무엇이 성장하나요?' }} lines={[{ field: 'line', ask: '무엇이 달라지나요?' }, { field: 'at', label: '시점', ask: '예: 두 번째 보스 뒤' }]} />
      <Adds><Add kind="system" pieces={systems} field="name" /><Add kind="step" pieces={steps} field="name" /></Adds>
    </>
  )
}

const Items: View = () => {
  const { plan } = usePlan()
  return (
    <>
      {plan.sets.map((set) => (
        <Group key={set.id} title={[set.name || plan.words[set.role], deckSummary(plan, set)].filter(Boolean).join(' · ')} kind={set.role} pieces={set.items} note={(item) => [item.boss ? '큰 고비' : item.startCopies ? deckCount(plan, set, item) : '', itemSeasonText(plan, set, item)].filter(Boolean).join(' · ')} name={{ field: 'name', ask: '이름' }} lines={[
          { field: 'line', ask: '어떤 특징이 있나요?' }, set.role === 'item' ? { field: 'lose', label: '대신 잃는 것', ask: '고르면 무엇을 포기하나요?' } : { field: 'lose', label: '대처법', ask: '어떻게 상대하나요?' }
        ]} />
      ))}
      <LooseArt chapter="items" />
      <Adds>{plan.sets.map((set) => <Add key={set.id} kind={set.role} pieces={set.items} field="name" setId={set.id} label={set.name || plan.words[set.role]} />)}</Adds>
    </>
  )
}

const Level: View = () => {
  const { plan } = usePlan()
  const { units, labels } = documentLevel(plan)
  return (
    <>
      <Group kind="unit" pieces={units} details={(unit) => unitDetails(plan, unit)} note={(unit) => [labels.get(unit.id), minutesText(unit.minutes), tensionLabel(plan, unit.tension), unit.boss && '큰 고비', goalText(plan, unit)].filter(Boolean).join(' · ')} name={{ field: 'name', ask: `${plan.words.unit} 이름` }} lines={[{ field: 'line', ask: '여기서 무슨 일이 일어나나요?' }]} />
      {showDay(plan) && <Group title="하루" kind="day" pieces={plan.level.day} name={{ field: 'name', ask: '시간대' }} lines={[{ field: 'line', ask: '이때 무엇을 하나요?' }]} />}
      <LooseArt chapter="level" />
      <Adds><Add kind="unit" pieces={units} field="name" /></Adds>
    </>
  )
}

const Look: View = ({ isOpen }) => {
  const { plan, edit, focus, go } = usePlan()
  const { line, actions, hud, music } = plan.look
  const put = (text: string): void => edit((before: Plan) => ({ ...before, look: { ...before.look, line: text } }), '첫 장면')
  const isShown = line || isOpen('look:line')
  return (
    <>
      {isShown && <div className="doc-line"><small>첫 장면</small><p><EditableText value={line} placeholder="처음 보이는 장면은 어떤 모습인가요?" name="look:line" focusToken={focus.key === 'look:line' ? focus.token : 0} onCommit={put} /></p></div>}
      <FirstScene />
      <Group title="행동" kind="action" pieces={actions} note={(action) => [action.key, action.pad && `패드 ${action.pad}`, action.ability && '플레이 중 얻는 능력'].filter(Boolean).join(' · ')} name={{ field: 'name', ask: '플레이어가 버튼으로 하는 일' }} />
      <Group title="HUD" kind="hud" pieces={hud} name={{ field: 'name', ask: '무엇을 표시하나요?' }} lines={[{ field: 'line', ask: '플레이어가 이걸 보고 무엇을 판단하나요?' }]} />
      <Group title="음악" kind="music" pieces={music} name={{ field: 'name', ask: '음악 이름' }} lines={[{ field: 'line', ask: '어떤 느낌인가요?' }]} />
      <Adds>
        {!isShown && <button onClick={() => go('doc', 'look', 'line')}>+ 첫 장면</button>}
        <Add kind="action" pieces={actions} field="name" /><Add kind="hud" pieces={hud} field="name" /><Add kind="music" pieces={music} field="name" />
      </Adds>
    </>
  )
}

const WHENS = [{ when: 'now', title: '이번에 만들 것' }, { when: 'next', title: '다음 게임으로' }, { when: 'never', title: '만들지 않음' }] as const

const AmountBody: View = () => {
  const { plan, today } = usePlan()
  const { work } = plan.make
  return (
    <>
      {activeUnits(plan).length > 0 && <p className="doc-note">지금 분량이면 {aboutWhen(endDate(plan, today))} 끝날 것으로 예상합니다.</p>}
      {WHENS.map(({ when, title }) => <Group key={when} title={title} kind="work" pieces={work.filter((one) => one.when === when)} note={(one) => (when === 'now' ? `${one.days}일` : '')} name={{ field: 'name', ask: '작업 이름' }} />)}
      <Adds><Add kind="work" pieces={work} field="name" /></Adds>
    </>
  )
}

const BODIES: Record<Chapter, View> = { intro: Intro, world: World, story: Story, rules: Rules, items: Items, level: Level, look: Look, amount: AmountBody }
