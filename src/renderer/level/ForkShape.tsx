import { useState } from 'react'
import { floors, oddsOf } from '../../shared/level'
import { activePieces } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { Mark, PieceBox, PieceText } from '../plan/parts'
import { beginDrag, dropIdAt } from '../ui/drag'

/** 갈림길: 층마다 고르는 칸과 나올 확률. 칸을 다른 층으로 끌어 옮긴다. */
export function ForkShape() {
  const { plan, set, selected } = usePlan()
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null)
  const columns = floors(plan)
  const pieces = activePieces(plan)
  const count = columns.length
  const spot = (column: number, row: number): { x: number; y: number } => ({ x: ((column + 0.5) / count) * 100, y: ((row + 0.5) / columns[column].units.length) * 100 })
  const setFork = (unit: Unit, values: { floor?: number; odds?: number }, group?: string): void =>
    set('unit', unit.id, { byShape: { ...unit.byShape, fork: { floor: 0, odds: 30, ...unit.byShape.fork, ...values } } }, group)
  const move = (unit: Unit) => (event: React.PointerEvent): void => beginDrag(event, {
    start: () => setDrag({ id: unit.id, over: null }),
    move: ({ x, y }) => setDrag({ id: unit.id, over: dropIdAt('floor', x, y) }),
    cancel: () => setDrag(null),
    end: ({ x, y }) => {
      setDrag(null)
      const floor = dropIdAt('floor', x, y)
      if (floor !== null && Number(floor) !== unit.byShape.fork?.floor) setFork(unit, { floor: Number(floor) })
    }
  })
  const pickedUnit = columns.some((column) => column.units.some((unit) => unit.id === selected))
  const last = columns[count - 1]?.floor ?? -1

  return (
    <div className="fork">
      <div className="fork-inner" style={{ minWidth: count * 158 }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {columns.slice(0, -1).flatMap((column, at) => column.units.flatMap((unit, row) => columns[at + 1].units.map((next, nextRow) => {
            const from = spot(at, row)
            const to = spot(at + 1, nextRow)
            const isOff = pickedUnit && unit.id !== selected && next.id !== selected
            return <line key={`${unit.id} ${next.id}`} className={isOff ? 'dim' : ''} x1={from.x} y1={from.y} x2={to.x} y2={to.y} vectorEffect="non-scaling-stroke" />
          })))}
        </svg>
        {columns.map(({ floor, units }, at) => {
          const sum = units.reduce((all, unit) => all + oddsOf(unit), 0)
          return (
            <div key={floor} className={`floor ${drag?.over === String(floor) ? 'over' : ''}`} data-drop="floor" data-drop-id={floor}>
              <small>{at + 1}층{units.length > 1 && `, ${units.length}칸 중 하나`}</small>
              <div>
                {units.map((unit) => (
                  <PieceBox key={unit.id} id={unit.id} className={`fork-unit ${unit.boss ? 'big' : ''} ${drag?.id === unit.id ? 'dragged' : ''}`} onPointerDown={move(unit)}>
                    <b><PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} /></b>
                    <span className="marks">{unit.foes.map((id) => {
                      const ref = pieces.get(id)
                      return ref?.kind === 'foe' ? <Mark key={id} piece={ref.piece} size={16} /> : null
                    })}</span>
                    {units.length === 1 && <span className="odds">반드시 거침</span>}
                    {units.length > 1 && (
                      <span className="odds" onClick={(event) => event.stopPropagation()}>
                        <button aria-label={`${unit.name} 확률 낮추기`} onClick={() => setFork(unit, { odds: Math.max(5, oddsOf(unit) - 10) }, `odds:${unit.id}`)}>−</button>
                        <i>{Math.round((oddsOf(unit) / sum) * 100)}%</i>
                        <button aria-label={`${unit.name} 확률 높이기`} onClick={() => setFork(unit, { odds: Math.min(100, oddsOf(unit) + 10) }, `odds:${unit.id}`)}>+</button>
                      </span>
                    )}
                  </PieceBox>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className={`floor new-floor ${drag?.over === String(last + 1) ? 'over' : ''}`} data-drop="floor" data-drop-id={last + 1}><small>새 층</small></div>
    </div>
  )
}
