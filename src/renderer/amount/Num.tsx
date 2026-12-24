/** 글 사이에 끼워 바로 고치는 수. */
export function Num({ value, label, step = 1, max, onChange }: { value: number; label: string; step?: number; max?: number; onChange: (value: number) => void }) {
  return (
    <input className="num" type="number" min={0} max={max} step={step} value={value} aria-label={label} onClick={(event) => event.stopPropagation()} onChange={(event) => {
      const next = event.target.valueAsNumber
      if (next >= 0 && (max === undefined || next <= max)) onChange(next)
    }} />
  )
}
