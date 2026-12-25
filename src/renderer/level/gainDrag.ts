import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { movePiece, setDoorNeed } from '../../shared/edit'
import { moveGain } from '../../shared/level'
import { active } from '../../shared/pieces'
import { usePlan } from '../plan/context'
import { beginDrag, dropIdAt } from '../ui/drag'
import { dropBefore } from '../ui/useReorder'

// 얻는 것은 방에서도, 얻는 순서 줄에서도 끌 수 있고 두 곳이 함께 반응한다.
let current: string | null = null
const listeners = new Set<(id: string | null) => void>()
function tell(id: string | null): void {
  current = id
  listeners.forEach((listener) => listener(id))
}

/** 얻는 것을 끈다. 방에 놓으면 거기서 얻고, 문에 놓으면 길이 막히고, 순서 줄에 놓으면 차례가 바뀐다. */
export function useGainDrag(): { dragging: string | null; begin: (event: ReactPointerEvent, id: string) => void } {
  const { plan, edit } = usePlan()
  const [dragging, setDragging] = useState(current)
  useEffect(() => {
    listeners.add(setDragging)
    return () => {
      listeners.delete(setDragging)
    }
  }, [])

  const begin = (event: ReactPointerEvent, id: string): void => beginDrag(event, {
    start: () => tell(id),
    move: () => undefined,
    cancel: () => tell(null),
    end: ({ x, y }) => {
      tell(null)
      const door = dropIdAt('door', x, y)
      if (door) {
        edit((before) => setDoorNeed(before, door, id), '문 통과 조건')
        return
      }
      const unit = dropIdAt('unit', x, y)
      if (unit) {
        edit((before) => moveGain(before, id, unit), '얻는 곳 옮기기')
        return
      }
      const abilities = active(plan.look.actions).filter((action) => action.ability).map((action) => action.id)
      const before = abilities.includes(id) ? dropBefore(abilities, id, dropIdAt('gain', x, y)) : undefined
      if (before !== undefined) edit((now) => movePiece(now, id, before), '얻는 순서 바꾸기')
    }
  })
  return { dragging, begin }
}
