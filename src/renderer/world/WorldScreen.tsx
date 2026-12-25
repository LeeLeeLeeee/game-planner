import { addPiece, movePiece } from '../../shared/edit'
import { quoted } from '../../shared/korean'
import { addLink } from '../../shared/links'
import { active, activePieces, findPiece, pieceName } from '../../shared/pieces'
import type { Law, Past, Place, Side } from '../../shared/plan'
import { cutWorld, isWorldEmpty, joinedTo, joinWorld, type WorldTarget } from '../../shared/world'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { PlaceArt } from '../art/Glyph'
import { PLACES } from '../art/placeData'
import { ColorField, pieceColors } from '../detail/fields'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { LinkChips } from '../plan/LinkChips'
import { ConfButton, ConfDot, PieceBox, PieceText, Plus } from '../plan/parts'
import { Workspace } from '../plan/Workspace'
import { Popover } from '../ui/Popover'
import { useCarry, type Carry } from '../ui/useCarry'
import { useReorder } from '../ui/useReorder'
import { Tray } from './Tray'
import './world.css'

/** 세계관: 지난 일 → 규칙과 까닭 → 그래서 놀이에서는. 오른쪽의 것을 끌거나 눌러 잇는다. */
export function WorldScreen() {
  const { plan, edit, selected, connections, say } = usePlan()
  const join = (target: string, id: string): void => {
    const name = quoted(nameOf(id), '을', '를')
    if (connections.get(target)?.has(id)) say(`${name} 이미 연결했습니다`)
    else edit((before) => joinWorld(before, target, id), `${name} ${quoted(nameOf(target), '과', '와')} 연결`)
  }
  const cut = (target: string, id: string): void => edit((before) => cutWorld(before, target, id), `${quoted(nameOf(id), '', '')} 연결 끊기`)
  const nameOf = (id: string): string => {
    const ref = findPiece(plan, id)
    return ref ? pieceName(ref) : ''
  }
  const carry = useCarry((id, spot) => join(spot.id, id))
  const picked = selected ? findPiece(plan, selected) : null
  const target = picked && (picked.kind === 'law' || picked.kind === 'side' || picked.kind === 'place') ? { kind: picked.kind, id: picked.piece.id, name: pieceName(picked) } : null

  return (
    <Workspace className="world">
      <div className="world-main">
        {!isWorldEmpty(plan) && <Jumps />}
        <Laws carry={carry} onCut={cut} />
        {!isWorldEmpty(plan) && <><Places carry={carry} onCut={cut} /><Sides carry={carry} onCut={cut} /></>}
      </div>
      {!isWorldEmpty(plan) && <Tray target={target} carry={carry} onJoin={join} onCut={cut} />}
      {carry.ghost}
    </Workspace>
  )
}

/** 규칙이 많아도 장소와 세력으로 바로 간다. */
function Jumps() {
  const { plan } = usePlan()
  const { laws, places, sides } = plan.world
  const to = (id: string, name: string, count: number) => (
    <button onClick={(event) => { event.stopPropagation(); document.getElementById(id)?.scrollIntoView({ block: 'start' }) }}>{name} <b>{count}</b></button>
  )
  return <nav className="world-jumps" aria-label="세계관 바로가기">{to('world-laws', '규칙', active(laws).length)}{to('world-places', '장소', active(places).length)}{to('world-sides', '세력', active(sides).length)}</nav>
}

interface SectionProps { carry: Carry; onCut: (target: string, id: string) => void }

const dropMark = (carry: Carry, kind: WorldTarget, id: string): string => (carry.isOver(kind, id) ? 'drop-here' : '')

/** 끌어서 차례 바꾸기. 놓을 자리는 줄 전체이고 잡는 곳은 조각이다. */
function useOrder(kind: WorldTarget, ids: string[]) {
  const { edit } = usePlan()
  return useReorder(`${kind}-order`, ids, (id, before) => edit((now) => movePiece(now, id, before), '순서 바꾸기'))
}

function Laws({ carry, onCut }: SectionProps) {
  const { plan, add, connections } = usePlan()
  const pieces = activePieces(plan)
  const laws = active(plan.world.laws)
  const order = useOrder('law', laws.map((law) => law.id))
  // 아직 규칙이 되지 않은 지난 일도 여기서 적고 고친다.
  const loose = active(plan.world.past).filter((past) => !joinedTo(pieces, connections, past.id).some((ref) => ref.kind === 'law'))
  return (
    <section id="world-laws">
      {laws.length + loose.length > 0 && <div className="law-head"><h2>과거 사건</h2><h2>세계의 규칙</h2><h2>플레이에 주는 영향</h2></div>}
      {laws.map((law) => {
        const { onPointerDown, className, ...drop } = order(law.id)
        const joined = joinedTo(pieces, connections, law.id, ['law'])
        const past = joined.flatMap((ref) => (ref.kind === 'past' ? [ref.piece] : []))
        const play = joined.filter((ref) => ref.kind !== 'past')
        return (
          <div key={law.id} className={`law-order ${className}`} {...drop}>
            <div className={`law-row ${dropMark(carry, 'law', law.id)}`} data-drop="law" data-drop-id={law.id}>
              <PastCell law={law} past={past} onCut={(id) => onCut(law.id, id)} />
              <PieceBox id={law.id} className="law-card" onPointerDown={onPointerDown}>
                <div className="law-top"><PieceText className="law-text" kind="law" piece={law} field="text" placeholder="어떤 규칙이 있나요?" /><ConfButton kind="law" piece={law} /></div>
                <p>이유: <PieceText kind="law" piece={law} field="why" placeholder="왜 그런가요?" /></p>
              </PieceBox>
              <div className={`law-play ${play.length ? '' : 'none'}`}>
                {play.length ? <LinkChips refs={play} onCut={(id) => onCut(law.id, id)} /> : <p className={`play-slot ${law.conf === 'guess' ? '' : 'bad-text'}`}>{law.conf === 'guess' ? '이 규칙이 영향을 주는 항목을 끌어다 놓으세요' : '아직 플레이에 쓰이지 않습니다. 오른쪽에서 항목을 끌어다 놓으세요'}</p>}
              </div>
            </div>
          </div>
        )
      })}
      {loose.map((past) => <div key={past.id} className="law-order"><div className="law-row"><div className="law-past none"><PastCard past={past} /></div><LawSlot past={past} /></div></div>)}
      {!laws.length && !loose.length && <p className="world-empty">이 세계만의 규칙을 하나 적어 보세요. 적과 레벨을 구상하는 출발점이 됩니다.</p>}
      <div className="world-add">
        <button className={`btn sm ${laws.length ? '' : 'pri'}`} onClick={(event) => { event.stopPropagation(); add('law') }}>{laws.length ? '규칙 추가' : '첫 규칙 적기'}</button>
        <AiButton target={{ do: 'add', kind: 'law' }} name="세계의 규칙" label="후보 3개 보기" className="btn sm ai" />
        {isWorldEmpty(plan) && <span className="world-other">또는 {(['place', 'side', 'past'] as const).map((kind) => <button key={kind} className="text-button" onClick={(event) => { event.stopPropagation(); add(kind) }}>{kindLabel(plan, kind)}부터 적기</button>)}</span>}
      </div>
      <AiDock at="world" />
    </section>
  )
}

function PastCard({ past, onCut }: { past: Past; onCut?: () => void }) {
  return (
    <PieceBox id={past.id} className="past-card">
      <b><PieceText kind="past" piece={past} field="name" placeholder="사건 이름" /></b>
      <p><PieceText kind="past" piece={past} field="line" placeholder="언제, 무슨 일이 있었나요?" /></p>
      {onCut && <button className="cross" aria-label={`${past.name} 끊기`} title="끊기" onClick={(event) => { event.stopPropagation(); onCut() }}>✕</button>}
    </PieceBox>
  )
}

function LawSlot({ past }: { past: Past }) {
  const { create } = usePlan()
  const write = (): void => create('law', (before) => {
    const { plan, id } = addPiece(before, 'law')
    return { plan: addLink(plan, past.id, id), id }
  }, '규칙 추가')
  return <button className="past-slot" onClick={(event) => { event.stopPropagation(); write() }}>이 사건으로 생긴 규칙 적기</button>
}

function PastCell({ law, past, onCut }: { law: Law; past: Past[]; onCut: (id: string) => void }) {
  const { create } = usePlan()
  if (past.length) {
    return (
      <div className="law-past">
        {past.map((one) => <PastCard key={one.id} past={one} onCut={() => onCut(one.id)} />)}
      </div>
    )
  }
  const write = (): void => create('past', (before) => {
    const { plan, id } = addPiece(before, 'past')
    return { plan: addLink(plan, law.id, id), id }
  }, '과거 사건 추가')
  return <div className="law-past none"><button className="past-slot" onClick={(event) => { event.stopPropagation(); write() }}>과거 사건을 적거나 끌어다 놓기</button></div>
}

function Places({ carry, onCut }: SectionProps) {
  const { plan, add } = usePlan()
  const places = active(plan.world.places)
  const order = useOrder('place', places.map((place) => place.id))
  return (
    <section id="world-places">
      <header className="zone-head"><h2>장소</h2><AiButton target={{ do: 'add', kind: 'place' }} name="장소" /><Plus label="장소" onClick={() => add('place')} /></header>
      {!places.length && <p className="dim-text">장소를 추가하면 {plan.words.unit}마다 지정할 수 있습니다.</p>}
      <div className="place-grid">
        {places.map((place) => {
          const { onPointerDown, className, ...drop } = order(place.id)
          return <div key={place.id} className={className} {...drop}><PlaceCard place={place} mark={dropMark(carry, 'place', place.id)} onGrab={onPointerDown} onCut={(id) => onCut(place.id, id)} /></div>
        })}
      </div>
      <AiDock at="places" />
    </section>
  )
}

function PlaceCard({ place, mark, onGrab, onCut }: { place: Place; mark: string; onGrab: (event: React.PointerEvent) => void; onCut: (id: string) => void }) {
  const { plan, set, connections } = usePlan()
  const units = joinedTo(activePieces(plan), connections, place.id).filter((ref) => ref.kind === 'unit')
  return (
    <PieceBox id={place.id} className={`place-card ${mark}`} data-drop="place" data-drop-id={place.id} onPointerDown={onGrab}>
      <div className="place-art" onClick={(event) => event.stopPropagation()}>
        <Popover buttonClass="art-button" title="그림 바꾸기" label={<PlaceArt name={place.art} palette={plan.look.palette} />}>
          {(close) => (
            <div className="place-pick">
              {Object.keys(PLACES).map((name) => (
                <button key={name} className={name === place.art ? 'on' : ''} aria-label={`그림 ${name}`} aria-pressed={name === place.art} onClick={() => { set('place', place.id, { art: name }); close() }}><PlaceArt name={name} palette={plan.look.palette} /></button>
              ))}
            </div>
          )}
        </Popover>
      </div>
      <b><ConfDot conf={place.conf} /><PieceText kind="place" piece={place} field="name" placeholder="장소" /></b>
      <p><PieceText kind="place" piece={place} field="line" placeholder="어떤 곳인가요?" /></p>
      {units.length ? <LinkChips refs={units} onCut={onCut} /> : <small className="dim-text">연결된 {plan.words.unit} 없음</small>}
    </PieceBox>
  )
}

function Sides({ carry, onCut }: SectionProps) {
  const { plan, add } = usePlan()
  const sides = active(plan.world.sides)
  const order = useOrder('side', sides.map((side) => side.id))
  return (
    <section id="world-sides">
      <header className="zone-head"><h2>세력</h2><AiButton target={{ do: 'add', kind: 'side' }} name="세력" /><Plus label="세력" onClick={() => add('side')} /></header>
      {!sides.length && <p className="dim-text">세력은 필요할 때만 추가하세요.</p>}
      <div className="side-grid">
        {sides.map((side) => {
          const { onPointerDown, className, ...drop } = order(side.id)
          return <div key={side.id} className={className} {...drop}><SideCard side={side} mark={dropMark(carry, 'side', side.id)} onGrab={onPointerDown} onCut={(id) => onCut(side.id, id)} /></div>
        })}
      </div>
      <AiDock at="sides" />
    </section>
  )
}

function SideCard({ side, mark, onGrab, onCut }: { side: Side; mark: string; onGrab: (event: React.PointerEvent) => void; onCut: (id: string) => void }) {
  const { plan, set, connections, selected } = usePlan()
  const joined = joinedTo(activePieces(plan), connections, side.id, ['side'])
  return (
    <PieceBox id={side.id} className={`side-card ${mark}`} data-drop="side" data-drop-id={side.id} style={{ borderColor: side.color || 'var(--g2)' }} onPointerDown={onGrab}>
      <b><ConfDot conf={side.conf} /><PieceText kind="side" piece={side} field="name" placeholder="세력" /></b>
      <p><PieceText kind="side" piece={side} field="line" placeholder="무엇을 원하나요?" /></p>
      {joined.length ? <LinkChips refs={joined} onCut={onCut} /> : <small className="dim-text">이 세력의 인물과 규칙을 끌어다 놓으세요</small>}
      {selected === side.id && <div onClick={(event) => event.stopPropagation()}><ColorField value={side.color} options={pieceColors(plan)} onChange={(color) => set('side', side.id, { color })} /></div>}
    </PieceBox>
  )
}
