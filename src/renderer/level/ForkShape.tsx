import { useLayoutEffect, useRef, useState } from 'react'
import { floors, oddsOf } from '../../shared/level'
import { activePieces } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { Mark, PieceBox, PieceText } from '../plan/parts'
import { branch, type forkLayout } from '../score/forkLayout'
import { useCarry } from '../ui/useCarry'
import { useSize } from '../ui/useSize'
import { UnitMore } from './UnitCard'

interface Spot { x: number; y: number; top: number; bottom: number; left: number; right: number }

type Floor = ReturnType<typeof forkLayout>[number]

/** 서로 마주 보지 않는 카드는 나갈 때 아래, 들어갈 때 위의 빈틈을 쓴다. */
function wire(from: Spot, to: Spot, a: Floor, b: Floor) {
  const boundary = b.x
  const out = boundary - from.x > a.mapSlot ? from.bottom + 5 : from.y
  const into = to.x - boundary > b.mapSlot ? to.top - 5 : to.y
  const start = out === from.y ? from.right : boundary - 6
  const end = into === to.y ? to.left : boundary + 6
  return `M${from.x} ${from.y} V${out} H${start} L${end} ${into} H${to.x} V${to.y}`
}

/** 갈림길: 층마다 고르는 칸과 나올 확률. 칸을 다른 층으로 끌어 옮긴다. */
export function ForkShape({ layout, current }: { layout?: ReturnType<typeof forkLayout>; current?: string | null }) {
  const { plan, set, selected } = usePlan()
  const columns = layout ?? floors(plan)
  const pieces = activePieces(plan)
  const count = columns.length
  const [box, size] = useSize()
  // 고른 칸이 커지면 층의 너비와 높이가 달라지므로, 선은 그려진 칸의 자리를 재서 잇는다.
  const [spots, setSpots] = useState<ReadonlyMap<string, Spot>>(new Map())
  const measured = useRef('')
  useLayoutEffect(() => {
    const at = box.current?.getBoundingClientRect()
    if (!box.current || !at) return
    const next = Array.from(box.current.querySelectorAll<HTMLElement>('.fork-unit'), (one): [string, Spot] => {
      const { left, top, width, height } = one.getBoundingClientRect()
      const x = left - at.left
      const y = top - at.top
      return [one.dataset.piece ?? '', { x: x + width / 2, y: y + height / 2, top: y, bottom: y + height, left: x, right: x + width }]
    })
    const key = JSON.stringify(next)
    if (key === measured.current) return
    measured.current = key
    setSpots(new Map(next))
  }, [plan, selected, size, box, layout])
  const setFork = (unit: Unit, values: { floor?: number; odds?: number }, group?: string): void =>
    set('unit', unit.id, { byShape: { ...unit.byShape, fork: { floor: 0, odds: 30, ...unit.byShape.fork, ...values } } }, group)
  const carry = useCarry((id, spot) => {
    const unit = plan.level.units.find((one) => one.id === id)
    const floor = Number(spot.id)
    if (unit && floor !== unit.byShape.fork?.floor) setFork(unit, { floor })
  })
  const pickedUnit = columns.some((column) => column.units.some((unit) => unit.id === selected))
  const highlight = layout ? current : pickedUnit ? selected : null
  const last = columns[count - 1]?.floor ?? -1

  return (
    <div className="fork">
      <div className="fork-inner" ref={box} style={layout ? undefined : { minWidth: count * 158 + (pickedUnit ? 172 : 0) }}>
        <svg aria-hidden="true">
          {columns.slice(0, -1).flatMap((column, at) => column.units.flatMap((unit) => columns[at + 1].units.map((next) => {
            const from = spots.get(unit.id)
            const to = spots.get(next.id)
            if (!from || !to) return null
            const isOff = highlight && unit.id !== highlight && next.id !== highlight
            if (layout) return <path key={`${unit.id} ${next.id}`} className={isOff ? 'dim' : highlight ? 'bright' : ''} d={wire(from, to, layout[at], layout[at + 1])} />
            return <line key={`${unit.id} ${next.id}`} className={isOff ? 'dim' : ''} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
          })))}
        </svg>
        {columns.map(({ floor, units }, at) => {
          const sum = units.reduce((all, unit) => all + oddsOf(unit), 0)
          return (
            <div key={floor} style={layout && { flex: `0 0 ${layout[at].width}px` }} className={`floor ${carry.over?.id === String(floor) ? 'over' : ''}`} data-drop="floor" data-drop-id={floor}>
              <small>{at + 1}층{units.length > 1 && `, ${units.length}칸 중 하나`}</small>
              <div style={layout?.[at].mapGrid}>
                {units.map((unit, index) => {
                  const { tag, color } = branch(index, units.length)
                  return (
                    <PieceBox key={unit.id} id={unit.id} className={`fork-unit ${unit.boss ? 'big' : ''} ${carry.carried === unit.id ? 'dragged' : ''}`}
                      data-drop="unit" data-drop-id={unit.id} data-flag={layout && unit.id} data-route={layout && unit.id} data-branch={layout && tag}
                      title={layout && unit.name} onPointerDown={(event) => carry.begin(event, unit.id, unit.name, ['floor'])}>
                      {tag && <span className="branch-tag" style={{ background: color }}>{tag}</span>}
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
                      {!layout && unit.id === selected && <UnitMore unit={unit} line />}
                    </PieceBox>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className={`floor new-floor ${carry.over?.id === String(last + 1) ? 'over' : ''}`} data-drop="floor" data-drop-id={last + 1}><small>새 층</small></div>
      {layout && carry.ghost}
    </div>
  )
}
