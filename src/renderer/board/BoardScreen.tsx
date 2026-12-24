import { useContext, useState, type MouseEvent, type ReactNode } from 'react'
import { CONFIDENCE_LABELS, SCENE_KIND_LABELS, SHAPE_INFO, SYSTEM_KIND_LABELS, VIEW_LABELS } from '../../shared/genres'
import { movePiece } from '../../shared/edit'
import type { AddableKind, IdeaTarget } from '../../shared/ideas'
import { josa, minutesText } from '../../shared/korean'
import { activeUnits, levelMinutes } from '../../shared/level'
import { active, activePieces, findPiece, pieceName, type PieceKind, type PieceTypes } from '../../shared/pieces'
import { CONFIDENCES, VIEWS, type Area, type ItemSet, type SystemKind } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { Glyph, PlaceArt } from '../art/Glyph'
import { hasScene, SceneArt } from '../art/SceneArt'
import { BesideDetail } from '../detail/BesideDetail'
import { ConfButton, ConfDot, Mark, PieceBox, PieceText } from '../plan/parts'
import { kindLabel } from '../plan/kinds'
import { usePlan } from '../plan/context'
import { ScoreCurve } from '../score/ScoreCurve'
import { EditableText } from '../ui/EditableText'
import { useReorder } from '../ui/useReorder'
import { Center } from './Center'
import { MakeSummary } from './MakeSummary'
import { FoldLevel, Side } from './Side'

const SYSTEM_GLYPHS: Record<SystemKind, string> = { fight: 'fight', resource: 'coin', time: 'clock', growth: 'up', win: 'flag', lose: 'skull', keep: 'heart', relation: 'hand' }

/** 기획 전체: 가운데에 재미의 고리, 둘레에 정한 내용, 아래에 게임이 흘러가는 곡선. */
export function BoardScreen() {
  const { plan, selected, linking, select, go, addUnit, shape } = usePlan()
  const units = activeUnits(plan)
  const { shapes } = plan.level
  return (
    <main className="board-scroll">
      <div className={`board ${selected ? 'picked' : ''} ${linking ? 'linking' : ''}`} onClick={() => select(null)}>
        <Lead />
        <AiDock at="top" />
        <div className="board-main">
          <Side>
            <WorldZone />
            <PeopleZone />
            <StoryZone />
          </Side>
          <Center />
          <Side>
            <LookZone />
            <RulesZone />
          </Side>
        </div>
        <Trays />
        <AiDock at="trays" />
        <div className="board-foot">
          <section className="flow-band">
            <header className="zone-head">
              <button className="zone-link" onClick={() => go('level', selected)}>레벨과 난이도 ›</button>
              <span className="spec">{shapes.map((one) => SHAPE_INFO[one].label).join(' + ')}{units.length > 0 && `, ${plan.words.unit} ${units.length}개, ${minutesText(levelMinutes(plan))}`}</span>
              {units.length > 0 && <><Plus label={plan.words.unit} onClick={() => addUnit(null)} /><AiButton target={{ do: 'add', kind: 'unit', after: null, shape: shapes[0] ?? shape }} name={plan.words.unit} /></>}
            </header>
            <ScoreCurve shape={shapes[0] ?? shape} />
          </section>
          <MakeSummary />
        </div>
        <AiDock at="foot" />
      </div>
      <BesideDetail />
    </main>
  )
}

/** 맨 위 띠: 고른 것이 없으면 다음에 정할 것, 있으면 고른 것과 이어진 것. */
function Lead() {
  const { plan, next, selected, linking, setLinking, connections, press, select, remove, go } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  if (!ref) {
    return (
      <div className="lead">
        {next && (
          <>
            <small>다음에 정할 것</small>
            <button className="next" onClick={(event) => { event.stopPropagation(); go(next.screen, next.piece, next.field) }}>{next.title}</button>
          </>
        )}
        <p>{next?.why}</p>
        <span className="conf-legend">{CONFIDENCES.map((conf) => <span key={conf}><ConfDot conf={conf} />{CONFIDENCE_LABELS[conf]}</span>)}</span>
      </div>
    )
  }
  const joined = [...(connections.get(ref.piece.id)?.keys() ?? [])].flatMap((id) => findPiece(plan, id) ?? [])
  return (
    <div className="lead on" onClick={(event) => event.stopPropagation()}>
      <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>
      <b className="lead-name">{pieceName(ref)}</b>
      <ConfButton kind={ref.kind} piece={ref.piece} />
      <div className="lead-links">
        {linking && <p>이을 것을 누르세요. 직접 이은 것을 다시 누르면 끊깁니다.</p>}
        {!linking && !joined.length && <span className="bad-text">아무것과도 안 이어짐</span>}
        {!linking && joined.length > 0 && <span>이어진 것 {joined.length}</span>}
        {!linking && joined.slice(0, 5).map((other) => <button key={other.piece.id} onClick={() => press(other.piece.id)}>{pieceName(other)}</button>)}
        {!linking && joined.length > 5 && <em>+{joined.length - 5}</em>}
      </div>
      {!linking && <AiButton target={{ do: 'fill', piece: ref.piece.id }} name={pieceName(ref)} label="AI 후보" className="btn sm ai" />}
      <button className={`btn sm ${linking ? 'on' : ''}`} aria-pressed={linking} onClick={() => setLinking(!linking)}>{linking ? '다 이음' : '잇기'}</button>
      {ref.kind !== 'loop' && <button className="text-button" onClick={() => remove(ref.piece.id)}>빼기</button>}
      <button className="text-button" onClick={() => select(null)}>닫기</button>
    </div>
  )
}

const Plus = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="plus" aria-label={`${label} 더하기`} title={`${label} 더하기`} onClick={(event) => { event.stopPropagation(); onClick() }}>+</button>
)

interface PieceListProps<K extends PieceKind> {
  kind: K
  pieces: PieceTypes[K][]
  /** 접기 단계마다 보일 개수. 마지막 값이 그 뒤 단계에도 쓰인다. */
  limits: number[]
  className?: string
  boxClass: string
  children: (piece: PieceTypes[K]) => ReactNode
}

/** 판의 목록. 많으면 접어 두고, 끌어서 차례를 바꾼다. */
function PieceList<K extends PieceKind>({ kind, pieces, limits, className = '', boxClass, children }: PieceListProps<K>) {
  const { plan, edit, selected } = usePlan()
  const level = useContext(FoldLevel)
  const [open, setOpen] = useState(false)
  const limit = limits[Math.min(level, limits.length - 1)]
  const reorder = useReorder(kind, pieces.map((piece) => piece.id), (id, before) => edit((now) => movePiece(now, id, before), '차례 바꾸기'))
  const hidden = pieces.length - limit
  // 고른 것이 접힌 쪽에 있으면 펴서 보인다.
  const all = open || pieces.slice(limit).some((piece) => piece.id === selected)
  if (!pieces.length) return null
  return (
    <>
      <div className={className}>
        {(all ? pieces : pieces.slice(0, limit)).map((piece) => {
          const { className: mark, ...drag } = reorder(piece.id)
          return <PieceBox key={piece.id} id={piece.id} className={`${boxClass} ${mark}`} {...drag}>{children(piece)}</PieceBox>
        })}
      </div>
      {hidden > 0 && <button className="text-button more" aria-label={all ? `${kindLabel(plan, kind)} 접기` : `${kindLabel(plan, kind)} ${hidden}개 더`} onClick={(event) => { event.stopPropagation(); setOpen(!all) }}>{all ? '접기' : `${hidden}개 더`}</button>}
    </>
  )
}

function Empty({ kind, why, action, onClick }: { kind: Exclude<AddableKind, 'item' | 'foe' | 'unit'>; why: string; action: string; onClick: () => void }) {
  const { plan } = usePlan()
  return (
    <div className="void">
      <b>아직 안 정함</b>
      <em>나중이어도 됨</em>
      <p>{why}</p>
      <div className="void-row">
        <button className="btn sm" onClick={(event) => { event.stopPropagation(); onClick() }}>{action}</button>
        <AiButton target={{ do: 'add', kind }} name={kindLabel(plan, kind)} label="후보 셋 보기" />
      </div>
    </div>
  )
}

/** 장르에 없는 영역을 접고 편다. */
function useFold(area: Area): [boolean, () => void] {
  const { plan, edit } = usePlan()
  const folded = plan.folded.includes(area)
  const toggle = (): void => edit((before) => ({ ...before, folded: folded ? before.folded.filter((one) => one !== area) : [...before.folded, area] }), folded ? '영역 펴기' : '영역 접기')
  return [folded, toggle]
}

const FoldButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="text-button" onClick={(event) => { event.stopPropagation(); onClick() }}>{label}</button>
)

function WorldZone() {
  const { plan, add } = usePlan()
  const laws = active(plan.world.laws)
  const places = active(plan.world.places)
  const sides = active(plan.world.sides)
  const past = active(plan.world.past)
  return (
    <section className="zone">
      <header className="zone-head"><h2>세계관</h2>{laws.length > 0 && <AiButton target={{ do: 'add', kind: 'law' }} name="세계의 규칙" />}<Plus label="세계의 규칙" onClick={() => add('law')} /></header>
      {!laws.length && <Empty kind="law" why="규칙 하나만 있어도 적과 레벨이 거기서 나옵니다" action="세계의 규칙 적기" onClick={() => add('law')} />}
      <PieceList kind="law" pieces={laws} limits={[4, 3, 3, 2, 2]} boxClass="law">
        {(law) => <><ConfDot conf={law.conf} /><PieceText kind="law" piece={law} field="text" placeholder="이 세계에서는" /></>}
      </PieceList>
      <PieceList kind="place" pieces={places} limits={[4]} className="places" boxClass="place">
        {(place) => <><PlaceArt name={place.art} palette={plan.look.palette} /><PieceText kind="place" piece={place} field="name" placeholder="장소" /></>}
      </PieceList>
      <Extras kinds={['side', 'past']} adds={['place']}>
        {(kind) => (kind === 'side'
          ? <PieceList kind="side" pieces={sides} limits={[6]} className="tags" boxClass="tag">
              {(side) => <><i className="side-color" style={{ background: side.color || 'var(--g2)' }} /><PieceText kind="side" piece={side} field="name" placeholder="세력" /></>}
            </PieceList>
          : <PieceList kind="past" pieces={past} limits={[6]} className="tags" boxClass="tag past">
              {(one) => <PieceText kind="past" piece={one} field="name" placeholder="지난 일" />}
            </PieceList>)}
      </Extras>
    </section>
  )
}

/** 곁들이는 종류는 「세력 2」처럼 줄여 두고 누른 것만 편다. 없는 종류는 더하는 단추로 보인다. */
function Extras<K extends PieceKind>({ kinds, adds = [], children }: { kinds: K[]; adds?: PieceKind[]; children: (kind: K) => ReactNode }) {
  const { plan, add, selected, near } = usePlan()
  const [open, setOpen] = useState<K | null>(null)
  const refs = [...activePieces(plan).values()]
  // 고른 것이 접힌 종류면 그 종류를 펴서 보인다.
  const shown = kinds.find((kind) => refs.some((ref) => ref.kind === kind && ref.piece.id === selected)) ?? open
  const shownTarget: Extract<IdeaTarget, { do: 'add' }> | null = shown === 'side' || shown === 'past' ? { do: 'add', kind: shown } : null
  const act = (run: () => void) => (event: MouseEvent): void => {
    event.stopPropagation()
    run()
  }
  return (
    <>
      <div className="extras">
        {adds.map((kind) => <button key={kind} onClick={act(() => add(kind))}>+ {kindLabel(plan, kind)}</button>)}
        {adds.includes('place') && <AiButton target={{ do: 'add', kind: 'place' }} name="장소" />}
        {kinds.map((kind) => {
          const mine = refs.filter((ref) => ref.kind === kind)
          const label = kindLabel(plan, kind)
          if (!mine.length) return <button key={kind} onClick={act(() => add(kind))}>+ {label}</button>
          const isLit = mine.some((ref) => near(ref.piece.id) === 'lit')
          return <button key={kind} className={`has ${shown === kind ? 'on' : ''} ${isLit ? 'lit' : ''}`} aria-expanded={shown === kind} onClick={act(() => setOpen(shown === kind ? null : kind))}>{label} <b>{mine.length}</b></button>
        })}
        {shown && <button className="plus" aria-label={`${kindLabel(plan, shown)} 더하기`} onClick={act(() => add(shown))}>+</button>}
        {shownTarget && <AiButton target={shownTarget} name={kindLabel(plan, shownTarget.kind)} />}
      </div>
      {shown && children(shown)}
    </>
  )
}

function PeopleZone() {
  const { plan, add } = usePlan()
  const [folded, toggle] = useFold('people')
  const people = active(plan.story.people)
  if (folded) return <section className="zone"><header className="zone-head"><h2>인물</h2><FoldButton label="펴기" onClick={toggle} /></header></section>
  return (
    <section className="zone">
      <header className="zone-head"><h2>인물</h2>{!people.length && <FoldButton label="접기" onClick={toggle} />}{people.length > 0 && <AiButton target={{ do: 'add', kind: 'person' }} name="인물" />}<Plus label="인물" onClick={() => add('person')} /></header>
      {!people.length && <Empty kind="person" why="인물이 없는 게임도 됩니다" action="인물 하나 적기" onClick={() => add('person')} />}
      <PieceList kind="person" pieces={people} limits={[4, 4, 3, 2, 1]} boxClass="person">
        {(person) => (
          <>
            <Mark piece={{ ...person, icon: person.icon || 'person' }} size={32} />
            <div><PieceText kind="person" piece={person} field="name" placeholder="이름" /><p><PieceText kind="person" piece={person} field="want" placeholder="무엇을 원하나" /></p></div>
          </>
        )}
      </PieceList>
    </section>
  )
}

function StoryZone() {
  const { plan, add, edit } = usePlan()
  const [folded, toggle] = useFold('story')
  const scenes = active(plan.story.scenes)
  if (folded) {
    return (
      <section className="zone">
        <header className="zone-head"><h2>배경 한 줄</h2><FoldButton label="이야기 펴기" onClick={toggle} /></header>
        <p className="backdrop"><EditableText value={plan.story.backdrop} placeholder="이야기 대신 배경 한 줄" onCommit={(backdrop) => edit((before) => ({ ...before, story: { ...before.story, backdrop } }), '배경 한 줄')} /></p>
      </section>
    )
  }
  return (
    <section className="zone">
      <header className="zone-head"><h2>이야기</h2><FoldButton label="접기" onClick={toggle} /><AiButton target={{ do: 'add', kind: 'scene' }} name="이야기" /><Plus label="이야기" onClick={() => add('scene')} /></header>
      {!scenes.length && <p className="dim-text">결말이나 가장 큰 순간부터 적어도 됩니다.</p>}
      <PieceList kind="scene" pieces={scenes} limits={[6, 4, 2, 2, 1]} className="tags" boxClass="tag scene-tag">
        {(scene) => <>{(scene.kind === 'peak' || scene.kind === 'ending') && <small>{SCENE_KIND_LABELS[scene.kind]}</small>}<PieceText kind="scene" piece={scene} field="title" placeholder="무슨 일이 일어나나" /></>}
      </PieceList>
    </section>
  )
}

function LookZone() {
  const { plan, edit } = usePlan()
  const { look } = plan
  const picked = look.candidates.find((candidate) => candidate.id === look.picked)
  const put = (values: Partial<typeof look>, label: string, group?: string): void => edit((before) => ({ ...before, look: { ...before.look, ...values } }), label, group)
  const nextView = VIEWS[(VIEWS.indexOf(look.view) + 1) % VIEWS.length]
  const size = (key: 'width' | 'height', name: string) => (
    <input type="number" min={16} max={7680} value={look[key]} aria-label={name} onChange={(event) => {
      const value = event.target.valueAsNumber
      if (Number.isInteger(value) && value > 0) put({ [key]: value }, '화면 크기', `size:${key}`)
    }} />
  )
  return (
    <section className="zone">
      <header className="zone-head"><h2>화면과 그림</h2><span className="screen-size"><button title="누르면 옆, 위, 비스듬히 차례로 바뀜" onClick={() => put({ view: nextView }, '보는 쪽')}>{VIEW_LABELS[look.view]}</button>{size('width', '화면 너비')}×{size('height', '화면 높이')}</span></header>
      {hasScene(look.art) && <div className="scene-frame"><SceneArt name={look.art} /></div>}
      {picked && <p className="dim-text">{picked.name}. {picked.line}</p>}
      {!picked && <p className="look-line"><EditableText value={look.line} placeholder="첫 장면을 말로 적기" onCommit={(line) => put({ line }, '첫 장면')} /></p>}
      <Extras kinds={['action', 'music']}>
        {(kind) => (kind === 'action'
          ? <PieceList kind="action" pieces={active(look.actions)} limits={[8]} className="tags" boxClass="tag">
              {(action) => <>{action.key && <kbd>{action.key}</kbd>}<PieceText kind="action" piece={action} field="name" placeholder="무엇을 하나" />{action.ability && <small className="gold">얻음</small>}</>}
            </PieceList>
          : <PieceList kind="music" pieces={active(look.music)} limits={[6]} className="tags" boxClass="tag">
              {(music) => <><span aria-hidden="true">♪</span><PieceText kind="music" piece={music} field="name" placeholder="음악" /></>}
            </PieceList>)}
      </Extras>
    </section>
  )
}

function RulesZone() {
  const { plan, add } = usePlan()
  const systems = active(plan.rules.systems)
  const steps = active(plan.rules.steps)
  return (
    <section className="zone">
      <header className="zone-head"><h2>규칙과 성장</h2>{systems.length > 0 && <AiButton target={{ do: 'add', kind: 'system' }} name="규칙" />}<Plus label="규칙" onClick={() => add('system')} /></header>
      {!systems.length && <Empty kind="system" why="무엇이 늘고 무엇이 줄어드는지" action="규칙 하나 적기" onClick={() => add('system')} />}
      <PieceList kind="system" pieces={systems} limits={[7, 7, 7, 5, 3]} boxClass="system">
        {(system) => <><Glyph name={SYSTEM_GLYPHS[system.kind]} size={15} /><PieceText kind="system" piece={system} field="name" placeholder="규칙" /><small>{SYSTEM_KIND_LABELS[system.kind]}</small></>}
      </PieceList>
      <Extras kinds={['step']}>
        {() => (
          <PieceList kind="step" pieces={steps} limits={[6]} className="tags" boxClass="tag">
            {(step) => <><span aria-hidden="true">↑</span><PieceText kind="step" piece={step} field="name" placeholder="무엇이 느나" /></>}
          </PieceList>
        )}
      </Extras>
    </section>
  )
}

function Trays() {
  const { plan } = usePlan()
  return <div className="trays">{plan.sets.map((set) => <Tray key={set.id} itemSet={set} />)}</div>
}

function Tray({ itemSet }: { itemSet: ItemSet }) {
  const { edit, add } = usePlan()
  const items = active(itemSet.items)
  const reorder = useReorder(itemSet.id, items.map((item) => item.id), (id, before) => edit((plan) => movePiece(plan, id, before), '차례 바꾸기'))
  const rename = (name: string): void => edit((plan) => ({ ...plan, sets: plan.sets.map((set) => (set.id === itemSet.id ? { ...set, name } : set)) }), `목록 이름을 ${josa(name || '빈 글', '으로', '로')} 바꾸기`)
  return (
    <section className="tray">
      <div className="tray-name"><EditableText value={itemSet.name} placeholder="목록 이름" onCommit={rename} /><b>{items.length}</b></div>
      {items.length > 0 && <div className="tray-items">
        {items.map((item) => {
          const { className, ...drag } = reorder(item.id)
          return <PieceBox key={item.id} id={item.id} className={`item ${className}`} {...drag}><Mark piece={item} size={22} /><PieceText kind={itemSet.role} piece={item} field="name" placeholder="이름" /></PieceBox>
        })}
      </div>}
      {!items.length && <button className="slot" onClick={(event) => { event.stopPropagation(); add(itemSet.role, itemSet.id) }}>+ {itemSet.name || '첫 이름'}</button>}
      {items.length > 0 && <Plus label={itemSet.name} onClick={() => add(itemSet.role, itemSet.id)} />}
      <AiButton target={{ do: 'add', kind: itemSet.role, setId: itemSet.id }} name={itemSet.name} />
    </section>
  )
}
