import type { ReactNode } from 'react'
import type { Plan } from '../../shared/plan'
import { Glyph } from '../art/Glyph'

// 옆 창에서 쓰는 칸.

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field"><span className="field-name">{label}</span>{children}</div>
)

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
