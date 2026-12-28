import { useState } from 'react'

/** 분을 먼저 지우고 초를 넣는 동안에도 길이 0인 구간은 저장하지 않는다. */
export function UnitMinutes({ value, onChange }: { value: number; onChange: (minutes: number) => void }) {
  const [draft, setDraft] = useState<{ minutes: string; seconds: string } | null>(null)
  const total = Math.round(value * 60)
  const time = draft ?? { minutes: String(Math.floor(total / 60)), seconds: String(total % 60) }

  function update(next: typeof time) {
    setDraft(next)
    const minutes = Number(next.minutes)
    const seconds = Number(next.seconds)
    if (!Number.isInteger(minutes) || minutes < 0 || !Number.isInteger(seconds) || seconds < 0 || seconds >= 60) return
    if (minutes || seconds) onChange(minutes + seconds / 60)
  }

  return (
    <span className="unit-minutes" onClick={(event) => event.stopPropagation()} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDraft(null)
    }}>
      <input className="num" type="number" min={0} step={1} aria-label="플레이 시간 분" value={time.minutes}
        onChange={({ target }) => update({ ...time, minutes: target.value })} />분
      <input className="num" type="number" min={0} max={59} step={1} aria-label="플레이 시간 초" value={time.seconds}
        onChange={({ target }) => update({ ...time, seconds: target.value })} />초
    </span>
  )
}
