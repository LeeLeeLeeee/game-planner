import { useState } from 'react'

/** 10을 적는 중에 1로 줄였다가 완료 표시가 다른 도구로 옮겨가지 않게 한다. */
export function DoneNum({ value, label, max, emptyAsZero, onChange }: { value: number; label: string; max?: number; emptyAsZero?: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input className="num" type="number" min={0} max={max} value={draft ?? value} aria-label={label}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      onBlur={(event) => {
        if (draft === null) return
        setDraft(null)
        const next = emptyAsZero && !draft && !event.currentTarget.validity.badInput ? 0 : event.currentTarget.valueAsNumber
        if (next !== value && next >= 0 && (max === undefined || next <= max)) onChange(next)
      }} />
  )
}

/** 글 사이에 끼워 바로 고치는 수. */
export function Num({ value, label, step = 1, min = 0, max, onChange }: { value: number; label: string; step?: number; min?: number; max?: number; onChange: (value: number) => void }) {
  return (
    <input className="num" type="number" min={min} max={max} step={step} value={value} aria-label={label} onClick={(event) => event.stopPropagation()} onChange={(event) => {
      const next = event.target.valueAsNumber
      if (next >= min && (max === undefined || next <= max)) onChange(next)
    }} />
  )
}
