import { useId, type ReactNode } from 'react'
import type { Plan } from '../../shared/plan'
import { Glyph } from '../art/Glyph'

// 옆 창에서 쓰는 칸.

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field"><span className="field-name">{label}</span>{children}</div>
)

export function NumberField({ label, unit, value, min = 0, max, step = 1, onChange }: { label: string; unit?: string; value: number; min?: number; max?: number; step?: number; onChange: (value: number) => void }) {
  const id = useId()
  return (
    <div className="field">
      <label className="field-name" htmlFor={id}>{label}</label>
      <span className="number">
        <input
          id={id}
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(event) => {
            const next = event.target.valueAsNumber
            if (Number.isFinite(next) && next >= min && (max === undefined || next <= max)) onChange(next)
          }}
        />
        {unit}
      </span>
    </div>
  )
}

export function SelectField<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  const id = useId()
  return (
    <div className="field">
      <label className="field-name" htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const picked = options.find((option) => option.value === event.target.value)
          if (picked) onChange(picked.value)
        }}
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </div>
  )
}

/** 여러 개를 켜고 끄는 칸. */
export function ChipsField({ label, options, on, empty = '아직 없음', onToggle }: { label: string; options: { id: string; name: string }[]; on: string[]; empty?: string; onToggle: (id: string) => void }) {
  return (
    <Field label={label}>
      <div className="chips">
        {!options.length && <span className="dim-text">{empty}</span>}
        {options.map((option) => (
          <button key={option.id} className={`chip ${on.includes(option.id) ? 'on' : ''}`} aria-pressed={on.includes(option.id)} onClick={() => onToggle(option.id)}>{option.name || '이름 없음'}</button>
        ))}
      </div>
    </Field>
  )
}

export const CheckField = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label className="check"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}</label>
)

export function GlyphField({ names, value, color, onChange }: { names: string[]; value: string; color: string; onChange: (name: string) => void }) {
  return (
    <Field label="그림">
      <div className="glyphs">
        {names.map((name) => (
          <button key={name} className={name === value ? 'on' : ''} aria-pressed={name === value} aria-label={`그림 ${name}`} onClick={() => onChange(name)}><Glyph name={name} color={color || 'currentColor'} size={20} /></button>
        ))}
      </div>
    </Field>
  )
}

export const pieceColors = (plan: Plan): string[] => [...plan.look.colors, '#c9b8f0', '#a8d7b1', '#e58f78', '#e9c277', '#9aa4c9', '#f3e6d0']

export function ColorField({ value, options, onChange }: { value: string; options: string[]; onChange: (color: string) => void }) {
  return (
    <Field label="색">
      <div className="swatches">
        {options.map((color) => <button key={color} className={color === value ? 'on' : ''} style={{ background: color }} aria-label={`색 ${color}`} aria-pressed={color === value} onClick={() => onChange(color)} />)}
      </div>
    </Field>
  )
}

export const toggled = (ids: string[], id: string): string[] => (ids.includes(id) ? ids.filter((one) => one !== id) : [...ids, id])
