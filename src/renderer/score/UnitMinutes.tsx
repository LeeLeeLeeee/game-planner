import { useState } from 'react'

/** 0.25분을 입력하는 동안 앞의 0을 남기되 길이 0인 구간은 만들지 않는다. */
export function UnitMinutes({ value, step, onChange }: { value: number; step: number; onChange: (minutes: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input className="num" type="number" min={0} step={step} aria-label="플레이 시간" value={draft ?? value}
      onClick={(event) => event.stopPropagation()} onBlur={() => setDraft(null)}
      onChange={({ target }) => {
        if (target.value === '' || target.valueAsNumber === 0) return setDraft(target.value)
        if (target.valueAsNumber < 0) return
        setDraft(null)
        onChange(target.valueAsNumber)
      }} />
  )
}
