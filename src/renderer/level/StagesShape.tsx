import { movePiece } from '../../shared/edit'
import { firstGains, playOrder } from '../../shared/level'
import { activePieces, pieceName, type PieceRef } from '../../shared/pieces'
import { Glyph } from '../art/Glyph'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { Mark, PieceBox, PieceText } from '../plan/parts'
import { useReorder } from '../ui/useReorder'
import { UnitMore } from './UnitCard'

const RefMark = ({ piece, size }: { piece: PieceRef; size: number }) => (piece.kind === 'item' || piece.kind === 'foe' ? <Mark piece={piece.piece} size={size} /> : <Glyph name="up" size={size - 3} />)

/** 스테이지 줄: 처음 나온 것과 앞에서 배운 것을 가른다. */
export function StagesShape() {
  const { plan, edit, say, selected } = usePlan()
  const first = plan.level.shapes[0]
  const { order, stuck } = playOrder(plan)
  const units = [...order, ...stuck]
  const pieces = activePieces(plan)
  const gainsOf = firstGains(plan)
  const seen = new Set<string>()
  // 차례를 첫째 모양이 정할 때는 여기서 끌어도 바뀌지 않으므로 까닭을 알린다.
  const canMove = first === 'stages' || first === 'time' || first === 'regions' || first === 'free'
  const reorder = useReorder('stage', units.map((unit) => unit.id), (id, before) => {
    if (canMove) edit((now) => movePiece(now, id, before), '순서 바꾸기')
    else say('순서는 첫 번째 구조에서만 바꿀 수 있습니다')
  })

  return (
    <div className="stages">
      {units.map((unit, index) => {
        const all = [...new Set([...gainsOf(unit), ...unit.foes])].flatMap((id) => pieces.get(id) ?? [])
        const fresh = all.filter((ref) => !seen.has(ref.piece.id))
        const mixed = all.filter((ref) => seen.has(ref.piece.id))
        all.forEach((ref) => seen.add(ref.piece.id))
        const { className, ...drag } = reorder(unit.id)
        return (
          <PieceBox key={unit.id} id={unit.id} className={`stage t${unit.tension} ${className}`} {...drag}>
            <em>{index + 1}{unit.boss && <small>큰 고비</small>}<MadeTag id={unit.id} /></em>
            <b><PieceText kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} /></b>
            <p><PieceText kind="unit" piece={unit} field="line" placeholder="여기서 무슨 일이 일어나나요?" /></p>
            <div className="stage-new">
              <small>새 요소</small>
              {fresh.map((ref) => <span key={ref.piece.id}><RefMark piece={ref} size={17} />{pieceName(ref)}</span>)}
              {!fresh.length && <i>없음. 앞에서 배운 요소만 활용</i>}
            </div>
            <div className="stage-mixed">
              <small>앞에서 배운 요소</small>
              {mixed.map((ref) => <span key={ref.piece.id} title={pieceName(ref)}><RefMark piece={ref} size={17} /></span>)}
              {!mixed.length && <i>없음</i>}
            </div>
            {unit.id === selected && <UnitMore unit={unit} />}
          </PieceBox>
        )
      })}
    </div>
  )
}
