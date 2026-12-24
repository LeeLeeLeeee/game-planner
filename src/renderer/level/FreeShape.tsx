import { activePieces } from '../../shared/pieces'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, Mark, PieceText } from '../plan/parts'
import { Canvas } from './Canvas'

/** 내 방식: 덩어리와 선만 놓는다. */
export function FreeShape() {
  const { plan } = usePlan()
  const pieces = activePieces(plan)
  return (
    <Canvas shape="free" card={{ width: 176, height: 92 }} linkable doorMark={(_door, remove) => <button className="cross wire-cut" aria-label="선 끊기" title="선 끊기" onClick={(event) => { event.stopPropagation(); remove() }}>✕</button>}>
      {(unit) => (
        <div className={`chunk ${unit.boss ? 'big' : ''}`}>
          <b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} /> <MadeTag id={unit.id} /></b>
          <p><PieceText kind="unit" piece={unit} field="line" placeholder="무엇이 일어나나" /></p>
          <span className="marks">{unit.foes.map((id) => {
            const ref = pieces.get(id)
            return ref?.kind === 'foe' ? <Mark key={id} piece={ref.piece} size={16} /> : null
          })}</span>
        </div>
      )}
    </Canvas>
  )
}
