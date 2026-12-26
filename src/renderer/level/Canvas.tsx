import type { ReactNode } from 'react'
import { addDoor, placeUnit, removeDoor } from '../../shared/edit'
import { activeDoors, activeUnits, startUnit } from '../../shared/level'
import type { Door, Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { NodeCanvas } from '../ui/NodeCanvas'
import { UnitCard } from './UnitCard'
import type { Card } from './view'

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
  /** 크게 펼친 카드의 이름 앞에 놓는 것. */
  badge?: (unit: Unit) => ReactNode
  /** 크게 펼친 카드에 함께 보일 알림. */
  warning?: string | null
  children: (unit: Unit, isStart: boolean) => ReactNode
  /** 문 가운데에 놓는 것 */
  doorMark?: (door: Door, remove: () => void) => ReactNode
  onDoorMade?: (id: string) => void
}

/** 레벨의 단위를 놓는 판. 이어진 방, 지역과 할 일, 내 방식이 함께 쓴다. */
export function Canvas({ shape, card, className, linkable = false, path, unitClass, doorClass, badge, warning, children, doorMark, onDoorMade }: Props) {
  const { plan, edit, selected, linking } = usePlan()
  const units = activeUnits(plan)
  const start = startUnit(plan)
  const byId = new Map(units.map((unit) => [unit.id, unit]))
  // 연결할 것을 고르는 동안에는 모든 카드를 누를 수 있게 접어 둔다.
  const open = selected && !linking ? byId.get(selected) : undefined
  const doors = linkable ? activeDoors(plan) : []

  const link = (a: string, b: string): void => {
    let made = ''
    edit((before) => {
      const result = addDoor(before, a, b)
      made = result.id
      return result.plan
    }, '연결')
    if (made) onDoorMade?.(made)
  }
  return (
    <NodeCanvas
      nodes={units.map((unit) => ({ id: unit.id, x: unit.byShape[shape]?.x ?? 0, y: unit.byShape[shape]?.y ?? 0 }))}
      wires={doors.map((door) => ({ id: door.id, a: door.a, b: door.b, className: `${door.need || door.opens ? 'lock' : ''} ${door.a === selected || door.b === selected ? 'near' : ''} ${doorClass?.(door) ?? ''}` }))}
      card={card}
      grown={open && { id: open.id, content: <UnitCard key={open.id} unit={open} badge={badge?.(open)} warning={warning} /> }}
      drop="unit"
      className={className}
      path={path?.map((unit) => unit.id)}
      nodeClass={(id) => {
        const unit = byId.get(id)
        return (unit && unitClass?.(unit)) ?? ''
      }}
      onMove={(id, x, y) => edit((before) => placeUnit(before, shape, id, x, y), '위치 옮기기')}
      onLink={linkable ? link : undefined}
      wireMark={doorMark && ((id) => {
        const door = doors.find((one) => one.id === id)
        return door && doorMark(door, () => edit((before) => removeDoor(before, id), '연결 끊기'))
      })}
    >
      {(id) => {
        const unit = byId.get(id)
        return unit && children(unit, id === start?.id)
      }}
    </NodeCanvas>
  )
}
