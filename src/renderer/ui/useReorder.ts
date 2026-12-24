import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDrag, dropIdAt } from './drag'
import { edgeScroll } from './edgeScroll'

interface ReorderProps {
  className: string
  onPointerDown: (event: ReactPointerEvent) => void
  'data-drop': string
  'data-drop-id': string
}

/** 목록 안에서 끌어 차례를 바꾼다. `onMove`의 `before`가 null이면 끝으로 간다. */
export function useReorder(group: string, ids: string[], onMove: (id: string, before: string | null) => void): (id: string) => ReorderProps {
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null)

  return (id) => {
    const from = drag ? ids.indexOf(drag.id) : -1
    const side = from < ids.indexOf(id) ? 'drop-after' : 'drop-before'
    const mark = drag?.id === id ? 'dragged' : drag?.over === id ? side : ''
    return {
      className: mark,
      'data-drop': group,
      'data-drop-id': id,
      onPointerDown: (event) => {
        let last = { x: event.clientX, y: event.clientY }
        let scroll: ReturnType<typeof edgeScroll> | null = null
        const show = (): void => setDrag({ id, over: dropIdAt(group, last.x, last.y) })
        const stop = (): void => {
          scroll?.stop()
          setDrag(null)
        }
        beginDrag(event, {
          start: () => {
            scroll = edgeScroll(show)
          },
          move: ({ x, y }) => {
            last = { x, y }
            scroll?.at(x, y)
            show()
          },
          cancel: stop,
          end: ({ x, y }) => {
            stop()
            const before = dropBefore(ids, id, dropIdAt(group, x, y))
            if (before !== undefined) onMove(id, before)
          }
        })
      }
    }
  }
}

/** 뒤로 끌면 놓은 것의 뒤에, 앞으로 끌면 앞에 들어간다. 옮길 것이 없으면 undefined. */
export function dropBefore(ids: string[], id: string, over: string | null): string | null | undefined {
  if (!over || over === id) return undefined
  const to = ids.indexOf(over)
  if (to < 0) return undefined
  return ids.indexOf(id) < to ? ids[to + 1] ?? null : over
}
