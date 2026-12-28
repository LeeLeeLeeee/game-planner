import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { placeOnStops, stopAt, type Stop } from '../../shared/intro'
import { beginDrag } from '../ui/drag'

interface Props {
  name: string
  stops: Stop[]
  value: number
  text: string
  /** 견줄 값의 표시. */
  mark?: { value: number; label: string } | null
  /** 적는 칸의 단위와, 값 1이 그 단위의 몇 분인지. */
  unit: { name: string; minutes: number }
  asked?: boolean
  focusToken?: number
  onChange: (value: number) => void
}

/** 시간을 끌어 정하는 눈금. 눈금에 붙고, 그 사이의 값은 오른쪽 칸에 적는다. */
export function StopRuler({ name, stops, value, text, mark, unit, asked, focusToken = 0, onChange }: Props) {
  const line = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [held, setHeld] = useState<number | null>(null)
  // 0.25를 적는 동안 앞의 0을 남긴다. 끌거나 되돌려 값이 바뀌면 그 값을 따른다.
  const [draft, setDraft] = useState('')
  useLayoutEffect(() => {
    if (focusToken) input.current?.select()
  }, [focusToken])
  const shown = held ?? value
  const at = (x: number): number => {
    const box = line.current?.getBoundingClientRect()
    return box ? stopAt(stops, (x - box.left) / box.width) : value
  }
  const grab = (event: ReactPointerEvent): void => beginDrag(event, {
    move: ({ x }) => setHeld(at(x)),
    cancel: () => setHeld(null),
    end: ({ x }) => {
      setHeld(null)
      onChange(at(x))
    }
  })
  const step = (event: KeyboardEvent): void => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key]
    if (!by) return
    event.preventDefault()
    const next = by > 0 ? stops.find((stop) => stop.value > value) : stops.findLast((stop) => stop.value < value)
    if (next) onChange(next.value)
  }
  return (
    <div className="ruler-row">
      <h3>{name}</h3>
      <div className="stop-ruler" onPointerDown={grab} onClick={(event) => onChange(at(event.clientX))}>
        <div className="ruler-line" ref={line}>
          <i className="ruler-fill" style={{ width: `${placeOnStops(stops, shown) * 100}%` }} />
          {stops.map((stop, i) => <span key={stop.value} className={`ruler-stop ${stop.value <= shown ? 'in' : ''}`} style={{ left: `${(i / (stops.length - 1)) * 100}%` }}>{stop.label && <small>{stop.label}</small>}</span>)}
          {mark && <span className="ruler-mark" style={{ left: `${placeOnStops(stops, mark.value) * 100}%` }}><small>{mark.label}</small></span>}
          <button className={`ruler-knob ${asked ? 'asked' : ''}`} role="slider" aria-label={name} aria-valuemin={Math.min(value, stops[0].value)} aria-valuemax={Math.max(value, stops[stops.length - 1].value)} aria-valuenow={value} aria-valuetext={text} style={{ left: `${placeOnStops(stops, shown) * 100}%` }} onKeyDown={step} onClick={(event) => event.stopPropagation()} />
        </div>
      </div>
      <label className="ruler-value">
        <input ref={input} type="number" min={0} step={unit.minutes === 1 ? 1 : 0.5} aria-label={`${name} 직접 입력`} value={draft && Number(draft) * unit.minutes === shown ? draft : shown / unit.minutes || ''} onKeyDown={(event) => event.stopPropagation()} onBlur={() => setDraft('')} onChange={(event) => {
          setDraft(event.target.value)
          const next = event.target.value ? event.target.valueAsNumber : 0
          if (next >= 0) onChange(next * unit.minutes)
        }} />
        {unit.name}
      </label>
    </div>
  )
}
