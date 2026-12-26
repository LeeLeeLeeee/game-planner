import { activeUnits } from '../../shared/level'
import { activePieces } from '../../shared/pieces'
import { PlaceArt } from '../art/Glyph'
import { useGame } from '../game/context'
import { GameArt, MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, PieceText } from '../plan/parts'
import { Canvas } from './Canvas'

/** 지역과 할 일: 끌어 놓은 자리가 지도가 되고, 점선이 권하는 순서다. */
export function RegionsShape() {
  const { plan } = usePlan()
  const { view } = useGame()
  const units = activeUnits(plan)
  const pieces = activePieces(plan)
  return (
    <Canvas shape="regions" card={{ width: 158, height: 140 }} className="regions" path={units} badge={(unit) => <em>{units.indexOf(unit) + 1}</em>}>
      {(unit) => {
        const place = unit.place ? pieces.get(unit.place) : undefined
        const art = unit.byShape.regions?.art || (place?.kind === 'place' ? place.piece.art : '')
        const drawn = <PlaceArt name={art} palette={plan.look.palette} />
        const picture = view?.made.get(unit.id)?.picture
        return (
          <div className={`region ${unit.boss ? 'big' : ''}`}>
            {picture ? <GameArt picture={picture} fallback={drawn} /> : drawn}
            <em>{units.indexOf(unit) + 1}</em>
            <b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} /> <MadeTag id={unit.id} /></b>
            <ul>{unit.byShape.regions?.todos.slice(0, 2).map((todo) => <li key={todo.id} className={todo.kind}>{todo.text || '할 일'}</li>)}</ul>
          </div>
        )
      }}
    </Canvas>
  )
}
