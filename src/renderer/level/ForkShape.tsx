import { useLayoutEffect, useRef, useState } from 'react'
import { floors, oddsOf } from '../../shared/level'
import { activePieces } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { Mark, PieceBox, PieceText } from '../plan/parts'
import { beginDrag, dropIdAt } from '../ui/drag'
import { useSize } from '../ui/useSize'
import { UnitMore } from './UnitCard'

/** 갈림길: 층마다 고르는 칸과 나올 확률. 칸을 다른 층으로 끌어 옮긴다. */
export function ForkShape() {
  const { plan, set, selected } = usePlan()
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null)
  const columns = floors(plan)
  const pieces = activePieces(plan)
  const count = columns.length
  const [box, size] = useSize()
  // 고른 칸이 커지면 층의 너비와 높이가 달라지므로, 선은 그려진 칸의 자리를 재서 잇는다.
  const [spots, setSpots] = useState<ReadonlyMap<string, { x: number; y: number }>>(new Map())
  const measured = useRef('')
  useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect()
    if (!box.current || !at) return
    const next = Array.from(box.current.querySelectorAll<HTMLElement>('.fork-unit'), (one): [string, { x: number; y: number }] => {
      const { left, top, width, height } = one.getBoundingClientRect()
      return [one.dataset.piece ?? '', { x: Math.round(left - at.left + width / 2), y: Math.round(top - at.top + height / 2) }]
    })
    const key = JSON.stringify(next)
    if (key === measured.current) return
    measured.current = key
    setSpots(new Map(next))
  }, [plan, selected, size, box])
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
      <div className="fork-inner" ref={box} style={{ minWidth: count * 158 + (pickedUnit ? 172 : 0) }}>
        <svg aria-hidden="true">
          {columns.slice(0, -1).flatMap((column, at) => column.units.flatMap((unit) => columns[at + 1].units.map((next) => {
            const from = spots.get(unit.id)
            const to = spots.get(next.id)
            if (!from || !to) return null
            const isOff = pickedUnit && unit.id !== selected && next.id !== selected
            return <line key={`${unit.id} ${next.id}`} className={isOff ? 'dim' : ''} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
          })))}
        </svg>
        {columns.map(({ floor, units }, at) => {
          const sum = units.reduce((all, unit) => all + oddsOf(unit), 0)
          return (
            <div key={floor} className={`floor ${drag?.over === String(floor) ? 'over' : ''}`} data-drop="floor" data-drop-id={floor}>
              <small>{at + 1}층{units.length > 1 && `, ${units.length}칸 중 하나`}</small>
              <div>
                {units.map((unit) => (
                  <PieceBox key={unit.id} id={unit.id} className={`fork-unit ${unit.boss ? 'big' : ''} ${drag?.id === unit.id ? 'dragged' : ''}`} data-drop="unit" data-drop-id={unit.id} onPointerDown={move(unit)}>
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
                    {unit.id === selected && <UnitMore unit={unit} line />}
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
