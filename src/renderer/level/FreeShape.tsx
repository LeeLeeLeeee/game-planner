import { useState } from 'react'
import { doorText } from '../../shared/goal'
import { activePieces } from '../../shared/pieces'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, Mark, PieceText } from '../plan/parts'
import { Canvas } from './Canvas'
import { DoorCard } from './DoorCard'

/** 내 방식: 덩어리와 선만 놓는다. */
export function FreeShape() {
  const { plan } = usePlan()
  const pieces = activePieces(plan)
  const [openDoor, setOpenDoor] = useState<string | null>(null)
  return (
    <div className="rooms">
      <Canvas shape="free" card={{ width: 176, height: 92 }} linkable doorMark={(door, remove) => {
        const terms = doorText(door, pieces)
        return (
          <span className="wire-marks">
            <button className={`door ${terms ? 'lock' : 'wire-cut'} ${door.id === openDoor ? 'on' : ''}`} aria-label={terms ? `문, ${terms} 필요` : '통과 조건 정하기'} title={terms ? `통과 조건: ${terms}` : '통과 조건 정하기'} onClick={(event) => { event.stopPropagation(); setOpenDoor(door.id === openDoor ? null : door.id) }}>{terms || '조건'}</button>
            <button className="cross wire-cut" aria-label="선 끊기" title="선 끊기" onClick={(event) => { event.stopPropagation(); remove() }}>✕</button>
          </span>
        )
      }}>
        {(unit) => (
          <div className={`chunk ${unit.boss ? 'big' : ''}`}>
            <b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} /> <MadeTag id={unit.id} /></b>
            <p><PieceText kind="unit" piece={unit} field="line" placeholder="무슨 일이 일어나나요?" /></p>
            <span className="marks">{unit.foes.map((id) => {
              const ref = pieces.get(id)
              return ref?.kind === 'foe' ? <Mark key={id} piece={ref.piece} size={16} /> : null
            })}</span>
          </div>
        )}
      </Canvas>
      {openDoor && <DoorCard key={openDoor} id={openDoor} close={() => setOpenDoor(null)} />}
    </div>
  )
}
