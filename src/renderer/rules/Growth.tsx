import type { HTMLAttributes, PointerEvent as ReactPointerEvent } from 'react'
import { movePiece } from '../../shared/edit'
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
  const reorder = useReorder('growth-order', loose.map(({ ref }) => ref.piece.id), (id, before) => edit((now) => movePiece(now, id, before), '차례 바꾸기'))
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
      <header className="zone-head"><h2>무엇이 언제 열리나</h2><AiButton target={{ do: 'add', kind: 'step' }} name="성장" /><Plus label="성장" onClick={() => add('step')} />
        <span className="spec">{columns.length > 0 && `끌어서 처음 얻는 ${josa(plan.words.unit, '을', '를')} 바꿉니다`}</span>
        <ZoneLink to="level">레벨과 난이도</ZoneLink>
      </header>
      <AiDock at="growth" />
      {(loose.length > 0 || columns.length > 0) && (
        <div className={`growth-loose ${carry.isOver('column', 'none') ? 'drop-here' : ''}`} data-drop="column" data-drop-id="none">
          {columns.length > 0 && <small>{loose.length ? '언제인지 아직 안 정함' : '언제인지 모두 정함'}</small>}
          {loose.map(card)}
        </div>
      )}
      {columns.length > 0 && (
        <div className="growth-line">
          {columns.map(({ unit, when, gains, missing }) => (
            <div key={unit.id} className={`growth-column ${carry.isOver('column', unit.id) ? 'drop-here' : ''}`} data-drop="column" data-drop-id={unit.id}>
              <button className="growth-unit" onClick={(event) => { event.stopPropagation(); go('level', unit.id) }}><small>{when}</small><b>{unit.name || '이름 없음'}</b></button>
              {missing.map((ref) => <p key={ref.piece.id} className="bad-text">아직 없는 「{pieceName(ref)}」 필요</p>)}
              {gains.map(card)}
            </div>
          ))}
        </div>
      )}
      {!columns.length && !loose.length && <p className="dim-text">놀면서 새로 얻거나 할 수 있게 되는 것을 차례로 적습니다.</p>}
    </section>
  )
}

function GainCard({ gain: { ref: item, same }, drag }: { gain: Gain; drag: HTMLAttributes<HTMLDivElement> }) {
  const { plan, edit } = usePlan()
  const { className, ...rest } = drag
  if (item.kind !== 'step') return <PieceBox {...rest} id={item.piece.id} className={`gain-card ${className}`}><RefMark item={item} size={16} /><b>{pieceName(item)}</b></PieceBox>
  const { piece } = item
  const maybe = maybeSame(plan, piece.id)
  return (
    <PieceBox {...rest} id={piece.id} className={`gain-card step ${className}`} title={piece.line}>
      <i className="grip" aria-hidden="true" />{same && <RefMark item={same} size={16} />}<ConfDot conf={piece.conf} />
      <div><b><PieceText kind="step" piece={piece} field="name" placeholder="무엇이 느나" /></b>{piece.at && <small>{piece.at}</small>}
        {maybe && <button className="text-button" title={`${kindLabel(plan, maybe.kind)} 「${pieceName(maybe)}」과 이름이 같습니다`} onClick={(event) => { event.stopPropagation(); edit((before) => joinSame(before, piece.id, maybe.piece.id), '같은 것으로 잇기') }}>같은 것으로 잇기</button>}
      </div>
    </PieceBox>
  )
}
