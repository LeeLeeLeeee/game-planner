import type { CSSProperties, KeyboardEvent } from 'react'
import { beginDrag, type DragMove } from './drag'

interface Props {
  label: string
  value: number
  /** 읽어 주는 말: 「40분」. */
  text: string
  min?: number
  max?: number
  className?: string
  style?: CSSProperties
  /** 끈 거리로 새 값을 센다. */
  valueAt: (move: DragMove) => number
  /** 끄는 동안만 보일 값. null이면 저장된 값으로 돌아간다. */
  onHold: (value: number | null) => void
  /** 놓거나 방향키를 눌렀을 때. 이어 누른 방향키는 `isKey`로 한 번에 묶는다. */
  onPut: (value: number, isKey: boolean) => void
  /** 방향키 한 번에 바뀌는 만큼. */
  step: number
}

/** 옆으로 끌어 값을 바꾸는 막대 끝. 방향키로도 바꾼다. */
export function Grip({ label, value, text, min = 0, max, className = '', style, valueAt, onHold, onPut, step }: Props) {
  const clamp = (next: number): number => Math.max(min, Math.min(max ?? Infinity, next))
  const onKeyDown = (event: KeyboardEvent): void => {
    const by = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    if (!by) return
    event.preventDefault()
    event.stopPropagation()
    const next = clamp(value + by)
    if (next !== value) onPut(next, true)
  }
  return (
    <button className={`end-grip ${className}`} style={style} role="slider" aria-label={label} aria-valuenow={value} aria-valuetext={text} aria-valuemin={min} aria-valuemax={max} title={`${label}: 끌거나 ← → 키로 조절`} onClick={(event) => event.stopPropagation()} onKeyDown={onKeyDown} onPointerDown={(event) => beginDrag(event, {
      move: (move) => onHold(clamp(valueAt(move))),
      cancel: () => onHold(null),
      end: (move) => {
        onHold(null)
        const next = clamp(valueAt(move))
        if (next !== value) onPut(next, false)
      }
    })} />
  )
}
