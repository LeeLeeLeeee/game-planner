import { activeUnits } from '../../shared/level'
import { activePieces } from '../../shared/pieces'
import { PlaceArt } from '../art/Glyph'
import { usePlan } from '../plan/context'
import { ConfDot, PieceText } from '../plan/parts'
import { Canvas } from './Canvas'

/** 지역과 할 일: 끌어 놓은 자리가 지도가 되고, 점선이 권하는 순서다. */
export function RegionsShape() {
  const { plan } = usePlan()
  const units = activeUnits(plan)
  const pieces = activePieces(plan)
  return (
    <Canvas shape="regions" card={{ width: 158, height: 140 }} className="regions" path={units}>
      {(unit) => {
        const place = unit.place ? pieces.get(unit.place) : undefined
        const art = unit.byShape.regions?.art || (place?.kind === 'place' ? place.piece.art : '')
        return (
          <div className={`region ${unit.boss ? 'big' : ''}`}>
            <PlaceArt name={art} palette={plan.look.palette} />
            <em>{units.indexOf(unit) + 1}</em>
            <b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} /></b>
            <ul>{unit.byShape.regions?.todos.slice(0, 2).map((todo) => <li key={todo.id} className={todo.kind}>{todo.text || '할 일'}</li>)}</ul>
          </div>
        )
      }}
    </Canvas>
  )
}
