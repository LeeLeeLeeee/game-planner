import type { PointerEvent as ReactPointerEvent } from 'react'

/** 이만큼 움직이기 전에는 누르기로 본다. */
const THRESHOLD_PX = 4

export interface DragMove {
  /** 누른 자리에서 움직인 거리(px) */
  dx: number
  dy: number
  /** 지금 포인터 자리(창 기준 px) */
  x: number
  y: number
}

export interface DragHandlers {
  start?: () => void
  move: (at: DragMove) => void
  /** 놓았을 때 한 번. 저장은 여기서만 한다. */
  end: (at: DragMove) => void
  /** Esc를 눌렀거나 끌기가 끊겼을 때. 미리 보이던 것을 되돌린다. */
  cancel?: () => void
}

/** onPointerDown에서 부른다. 끌기가 시작되지 않으면 원래의 click이 그대로 일어난다. */
export function beginDrag(event: ReactPointerEvent, handlers: DragHandlers): void {
  if (event.button !== 0) return
  if (event.target instanceof Element && event.target.closest('[contenteditable], input, select, textarea')) return
  event.stopPropagation()

  const { clientX, clientY, pointerId } = event
  let dragging = false
  const at = (e: PointerEvent): DragMove => ({ dx: e.clientX - clientX, dy: e.clientY - clientY, x: e.clientX, y: e.clientY })

  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return
    const move = at(e)
    if (!dragging && Math.hypot(move.dx, move.dy) < THRESHOLD_PX) return
    if (!dragging) {
      dragging = true
      document.body.classList.add('dragging')
      handlers.start?.()
    }
    handlers.move(move)
  }
  const onUp = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return
    stop()
    if (!dragging) return
    swallowNextClick()
    handlers.end(at(e))
  }
  const onAbort = (): void => {
    stop()
    if (!dragging) return
    swallowNextClick()
    handlers.cancel?.()
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !dragging) return
    e.preventDefault()
    e.stopPropagation()
    onAbort()
  }
  const stop = (): void => {
    document.body.classList.remove('dragging')
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onAbort)
    window.removeEventListener('blur', onAbort)
    window.removeEventListener('keydown', onKey, true)
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onAbort)
  window.addEventListener('blur', onAbort)
  window.addEventListener('keydown', onKey, true)
}

/** 끌고 놓은 자리에서 일어나는 click이 「고르기」로 읽히지 않게 한 번 막는다. */
function swallowNextClick(): void {
  const swallow = (e: MouseEvent): void => {
    e.stopPropagation()
    e.preventDefault()
  }
  const release = (): void => {
    window.removeEventListener('click', swallow, true)
    window.removeEventListener('pointerdown', release, true)
  }
  window.addEventListener('click', swallow, { capture: true, once: true })
  window.addEventListener('pointerdown', release, true)
  // click은 pointerup 바로 뒤에 온다. Esc로 멈추면 버튼을 뗄 때 오므로 그때까지는 pointerdown이 푼다.
  window.addEventListener('pointerup', () => setTimeout(release, 0), { once: true })
}

/** 포인터 아래의 놓을 자리. `data-drop="<종류>"`와 `data-drop-id`를 단 요소를 찾는다. */
export function dropIdAt(kind: string, x: number, y: number): string | null {
  for (const element of document.elementsFromPoint(x, y)) {
    const zone = element.closest<HTMLElement>(`[data-drop="${kind}"]`)
    if (zone) return zone.dataset.dropId ?? null
  }
  return null
}
