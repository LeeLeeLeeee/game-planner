import type { HTMLAttributes, PointerEvent as ReactPointerEvent } from 'react'
import { movePiece } from '../../shared/edit'
import { gainVerb } from '../../shared/gains'
import { josa } from '../../shared/korean'
import { pieceName } from '../../shared/pieces'
import { growthLine, joinSame, maybeSame, type Gain } from '../../shared/rules'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { RefMark } from '../plan/LinkChips'
import { ConfDot, PieceBox, PieceText, Plus, ZoneLink } from '../plan/parts'
import type { Carry } from '../ui/useCarry'
import { useReorder } from '../ui/useReorder'

/** 무엇이 언제 열리나. 레벨을 겪는 차례로 놓고, 거기서 처음 얻는 것을 끌어 옮긴다. */
export function Growth({ carry }: { carry: Carry }) {
  const { plan, add, go, edit } = usePlan()
  const { columns, loose } = growthLine(plan)
  // 레벨이 아직 없으면 옮길 곳이 없으므로 차례만 바꾼다.
  const reorder = useReorder('growth-order', loose.map(({ ref }) => ref.piece.id), (id, before) => edit((now) => movePiece(now, id, before), '순서 바꾸기'))
  const card = (gain: Gain) => {
    const { ref } = gain
    const { id } = ref.piece
    const drag = columns.length
      ? { className: carry.carried === id ? 'dragged' : '', onPointerDown: (event: ReactPointerEvent) => carry.begin(event, id, pieceName(ref), ['column']) }
      : reorder(id)
    return <GainCard key={id} gain={gain} drag={drag} />
  }
  return (
    <section className="openings">
      <header className="zone-head"><h2>성장과 해금 순서</h2><AiButton target={{ do: 'add', kind: 'step' }} name="성장" /><Plus label="성장" onClick={() => add('step')} />
        <span className="spec">{columns.length > 0 && `카드를 끌어 ${gainVerb(plan)} ${josa(plan.words.unit, '을', '를')} 바꾸세요`}</span>
        <ZoneLink to="level">레벨과 난이도</ZoneLink>
      </header>
      <AiDock at="growth" />
      {(loose.length > 0 || columns.length > 0) && (
        <div className={`growth-loose ${carry.isOver('column', 'none') ? 'drop-here' : ''}`} data-drop="column" data-drop-id="none">
          {columns.length > 0 && <small>{loose.length ? '획득 시점 미정' : '획득 시점 모두 정함'}</small>}
          {loose.map(card)}
        </div>
      )}
      {columns.length > 0 && (
        <div className="growth-line">
          {columns.map(({ unit, when, gains, fromDeck, missing, only }) => (
            <div key={unit.id} className={`growth-column ${carry.isOver('column', unit.id) ? 'drop-here' : ''}`} data-drop="column" data-drop-id={unit.id}>
              <button className="growth-unit" onClick={(event) => { event.stopPropagation(); go('level', unit.id) }}><small>{when}</small><b>{unit.name || '이름 없음'}</b></button>
              {fromDeck.map(({ ref, count }) => <small key={ref.piece.id} className="dim-text">{pieceName(ref)} · 시작 덱 {count}장</small>)}
              {missing.map((ref) => {
                const source = only?.get(ref.piece.id)
                return <p key={ref.piece.id} className="bad-text">{source
                  ? `「${pieceName(ref)}」 필요 · ${josa(source, '을', '를')} 지난 경우만 있음`
                  : `아직 얻지 못한 「${pieceName(ref)}」 필요`}</p>
              })}
              {gains.map(card)}
            </div>
          ))}
        </div>
      )}
      {!columns.length && !loose.length && <p className="dim-text">플레이하면서 얻는 능력과 보상을 순서대로 적으세요.</p>}
    </section>
  )
}

function GainCard({ gain: { ref: item, same, outside }, drag }: { gain: Gain; drag: HTMLAttributes<HTMLDivElement> }) {
  const { plan, edit, selected } = usePlan()
  const { className, ...rest } = drag
  if (item.kind !== 'step') return <PieceBox {...rest} id={item.piece.id} className={`gain-card ${className}`}><RefMark item={item} size={16} /><b>{item.kind === 'action' ? <PieceText kind="action" piece={item.piece} field="name" placeholder="행동 이름" /> : pieceName(item)}</b></PieceBox>
  const { piece } = item
  const maybe = maybeSame(plan, piece.id)
  const isPicked = selected === piece.id
  return (
    <PieceBox {...rest} id={piece.id} className={`gain-card step ${className}`} title={piece.line}>
      <i className="grip" aria-hidden="true" />{same && <RefMark item={same} size={16} />}<ConfDot conf={piece.conf} />
      <div><b><PieceText kind="step" piece={piece} field="name" placeholder="무엇이 성장하나요?" /></b>{piece.at && !isPicked && <small>{piece.at}</small>}
        {outside && <span className="bad-text">실제 구간 {outside}</span>}
        {maybe && <button className="text-button" title={`이름이 같은 ${kindLabel(plan, maybe.kind)}: 「${pieceName(maybe)}」`} onClick={(event) => { event.stopPropagation(); edit((before) => joinSame(before, piece.id, maybe.piece.id), '하나로 합치기') }}>하나로 합치기</button>}
        {isPicked && (
          <div className="step-more" onClick={(event) => event.stopPropagation()}>
            <p><PieceText kind="step" piece={piece} field="line" placeholder="무엇이 달라지나요?" /></p>
            <p><small>시점</small><PieceText kind="step" piece={piece} field="at" placeholder="예: 두 번째 보스 뒤" /></p>
          </div>
        )}
      </div>
    </PieceBox>
  )
}
