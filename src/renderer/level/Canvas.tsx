import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { addDoor, placeUnit, removeDoor } from '../../shared/edit'
import { activeDoors, activeUnits, startUnit } from '../../shared/level'
import type { Door, Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { PieceBox } from '../plan/parts'
import { beginDrag, dropIdAt } from '../ui/drag'
import { fitView, gapLine, type Card, type Spot } from './view'

interface Props {
  shape: 'rooms' | 'regions' | 'free'
  card: Card
  className?: string
  /** 가장자리의 점을 끌어 문이나 선을 잇는다. */
  linkable?: boolean
  /** 차례대로 잇는 점선(지역). */
  path?: Unit[]
  unitClass?: (unit: Unit) => string
  doorClass?: (door: Door) => string
  children: (unit: Unit, isStart: boolean) => ReactNode
  /** 문 가운데에 놓는 것 */
  doorMark?: (door: Door, remove: () => void) => ReactNode
  onDoorMade?: (id: string) => void
}

/** 조각을 자리에 끌어 놓는 판. 이어진 방, 지역과 할 일, 내 방식이 함께 쓴다. */
export function Canvas({ shape, card, className = '', linkable = false, path, unitClass, doorClass, children, doorMark, onDoorMade }: Props) {
  const { plan, edit, selected } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<Card>({ width: 0, height: 0 })
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [wire, setWire] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null)

  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(() => setRoom({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const units = activeUnits(plan)
  const start = startUnit(plan)
  const saved = (unit: Unit): Spot => unit.byShape[shape] ?? { x: 0, y: 0 }
  // 끄는 동안 판이 다시 맞춰지면 손에서 벗어나므로 저장된 자리로만 맞춘다.
  const view = fitView(units.map(saved), card, room)
  const shown = (unit: Unit): Spot => {
    const { x, y } = saved(unit)
    return drag?.id === unit.id ? { x: x + drag.dx / view.scale, y: y + drag.dy / view.scale } : { x, y }
  }
  const byId = new Map(units.map((unit) => [unit.id, unit]))
  const between = (a: string, b: string) => {
    const from = byId.get(a)
    const to = byId.get(b)
    return from && to ? gapLine(shown(from), shown(to), card) : null
  }

  const move = (unit: Unit) => (event: React.PointerEvent): void => beginDrag(event, {
    move: ({ dx, dy }) => setDrag({ id: unit.id, dx, dy }),
    cancel: () => setDrag(null),
    end: ({ dx, dy }) => {
      setDrag(null)
      const { x, y } = saved(unit)
      edit((before) => placeUnit(before, shape, unit.id, x + dx / view.scale, y + dy / view.scale), '자리 옮기기')
    }
  })
  const link = (unit: Unit) => (event: React.PointerEvent): void => {
    const read = (x: number, y: number) => {
      const at = box.current?.getBoundingClientRect()
      const over = dropIdAt('unit', x, y)
      return { from: unit.id, x: (x - (at?.left ?? 0) - view.left) / view.scale, y: (y - (at?.top ?? 0) - view.top) / view.scale, over: over === unit.id ? null : over }
    }
    beginDrag(event, {
      move: ({ x, y }) => setWire(read(x, y)),
      cancel: () => setWire(null),
      end: ({ x, y }) => {
        const { over } = read(x, y)
        setWire(null)
        if (!over) return
        let made = ''
        edit((before) => {
          const result = addDoor(before, unit.id, over)
          made = result.id
          return result.plan
        }, '잇기')
        if (made) onDoorMade?.(made)
      }
    })
  }

  const doors = linkable ? activeDoors(plan) : []
  const wireFrom = wire && byId.get(wire.from)
  return (
    <div className={`canvas ${className}`} ref={box}>
      {room.width > 0 && (
        <div className="canvas-world" style={{ transform: `translate(${view.left}px, ${view.top}px) scale(${view.scale})` }}>
          <svg className="wires" aria-hidden="true">
            {path?.slice(0, -1).map((unit, index) => {
              const line = between(unit.id, path[index + 1].id)
              return line && <line key={unit.id} className="path" x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
            })}
            {doors.map((door) => {
              const line = between(door.a, door.b)
              return line && <line key={door.id} className={`${door.need ? 'lock' : ''} ${door.a === selected || door.b === selected ? 'near' : ''} ${doorClass?.(door) ?? ''}`} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
            })}
            {wire && wireFrom && <line className="rubber" x1={shown(wireFrom).x + card.width / 2} y1={shown(wireFrom).y + card.height / 2} x2={wire.x} y2={wire.y} />}
          </svg>
          {units.map((unit) => {
            const { x, y } = shown(unit)
            return (
              <PieceBox key={unit.id} id={unit.id} className={`canvas-unit ${unitClass?.(unit) ?? ''} ${wire?.over === unit.id ? 'over' : ''}`} style={{ left: x, top: y, width: card.width, height: card.height }} onPointerDown={move(unit)} data-drop="unit" data-drop-id={unit.id}>
                {children(unit, unit.id === start?.id)}
                {linkable && ['n', 'e', 's', 'w'].map((side) => <i key={side} className={`handle ${side}`} title="다른 곳까지 끌면 이어짐" onPointerDown={link(unit)} />)}
              </PieceBox>
            )
          })}
          {doorMark && doors.map((door) => {
            const line = between(door.a, door.b)
            return line && <div key={door.id} className="door-at" style={{ left: line.x, top: line.y }}>{doorMark(door, () => edit((before) => removeDoor(before, door.id), '이은 것 없애기'))}</div>
          })}
        </div>
      )}
    </div>
  )
}
