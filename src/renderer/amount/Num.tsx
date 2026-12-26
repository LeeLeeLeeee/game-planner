/** 글 사이에 끼워 바로 고치는 수. */
export function Num({ value, label, step = 1, min = 0, max, onChange }: { value: number; label: string; step?: number; min?: number; max?: number; onChange: (value: number) => void }) {
  return (
    <input className="num" type="number" min={min} max={max} step={step} value={value} aria-label={label} onClick={(event) => event.stopPropagation()} onChange={(event) => {
      const next = event.target.valueAsNumber
      if (next >= min && (max === undefined || next <= max)) onChange(next)
    }} />
  )
}
