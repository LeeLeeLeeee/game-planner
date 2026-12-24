import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { beginDrag, dropIdAt } from './drag'
import { edgeScroll } from './edgeScroll'

/** 놓을 자리: `data-drop`의 종류와 `data-drop-id`. */
export interface DropSpot { group: string; id: string }
interface Carried { id: string; label: string; x: number; y: number; over: DropSpot | null }

export interface Carry {
  begin: (event: ReactPointerEvent, id: string, label: string, groups: string[]) => void
  /** 끌고 있는 것의 id. */
  carried: string | null
  over: DropSpot | null
  isOver: (group: string, id: string) => boolean
  /** 포인터를 따라다니는 이름표. 화면 어디에든 한 번 그린다. */
  ghost: ReactNode
}

/** 조각을 다른 칸으로 끌어 놓는다. 가장자리에 가면 그 칸이 굴러간다. `groups`는 앞에 적은 것을 먼저 찾는다. */
export function useCarry(onDrop: (id: string, spot: DropSpot) => void): Carry {
  const [drag, setDrag] = useState<Carried | null>(null)

  const begin: Carry['begin'] = (event, id, label, groups) => {
    const find = (x: number, y: number): DropSpot | null => {
      for (const group of groups) {
        const over = dropIdAt(group, x, y)
        if (over) return { group, id: over }
      }
      return null
    }
    let last = { x: event.clientX, y: event.clientY }
    let scroll: ReturnType<typeof edgeScroll> | null = null
    const show = (): void => setDrag({ id, label, ...last, over: find(last.x, last.y) })
    beginDrag(event, {
      start: () => {
        scroll = edgeScroll(show)
      },
      move: ({ x, y }) => {
        last = { x, y }
        scroll?.at(x, y)
        show()
      },
      cancel: () => {
        scroll?.stop()
        setDrag(null)
      },
      end: ({ x, y }) => {
        scroll?.stop()
        setDrag(null)
        const spot = find(x, y)
        if (spot) onDrop(id, spot)
      }
    })
  }

  return {
    begin,
    carried: drag?.id ?? null,
    over: drag?.over ?? null,
    isOver: (group, id) => drag?.over?.group === group && drag.over.id === id,
    ghost: drag && <span className="carried" style={{ left: drag.x + 12, top: drag.y + 10 }}>{drag.label}</span>
  }
}
