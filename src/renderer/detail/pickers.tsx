import { useState, type ReactNode } from 'react'
import { SYSTEM_KIND_LABELS } from '../../shared/genres'
import { HUD_LABELS } from '../../shared/look'
import { pieceName, type PieceRef } from '../../shared/pieces'
import { HUD_SHAPES, SYSTEM_KINDS, type Hud, type HudShape, type Item, type Person, type System } from '../../shared/plan'
import { Glyph } from '../art/Glyph'
import { GLYPHS } from '../art/glyphData'
import { usePlan } from '../plan/context'
import { SYSTEM_GLYPHS } from '../plan/kinds'
import { RefMark } from '../plan/LinkChips'
import { Mark } from '../plan/parts'
import { ColorField, GlyphField, pieceColors } from './fields'
import './pickers.css'

// 카드의 그림이나 칩을 눌러 고르는 것들.

const PEOPLE = ['person', 'cap', 'bun', 'tall', 'small']

type FaceProps = { kind: 'person'; piece: Person } | { kind: 'item' | 'foe'; piece: Item }

/** 카드의 그림. 누르면 모양과 색을 고른다. `children`은 그림 옆의 이름. */
export function FacePick({ kind, piece, children }: FaceProps & { children: ReactNode }) {
  const { plan, set } = usePlan()
  const [open, setOpen] = useState(false)
  const shown = kind === 'person' && !piece.icon ? { ...piece, icon: 'person' } : piece
  return (
    <>
      <div className="face-row">
        <button className="face" aria-label="그림과 색 고르기" aria-expanded={open} title="그림과 색 고르기" onClick={(event) => { event.stopPropagation(); setOpen(!open) }}><Mark piece={shown} size={26} /></button>
        {children}
      </div>
      {open && (
        <div className="face-more" onClick={(event) => event.stopPropagation()}>
          <GlyphField names={kind === 'person' ? PEOPLE : Object.keys(GLYPHS)} value={shown.icon} color={piece.color} onChange={(icon) => set(kind, piece.id, { icon, picture: '' })} />
          <ColorField value={piece.color} options={pieceColors(plan)} onChange={(color) => set(kind, piece.id, { color })} />
        </div>
      )}
    </>
  )
}

/** 규칙의 종류를 그림으로 고른다. */
export function SystemKindPick({ system }: { system: System }) {
  const { set } = usePlan()
  return (
    <div className="kind-pick" role="group" aria-label="종류">
      {SYSTEM_KINDS.map((kind) => <button key={kind} className={kind === system.kind ? 'on' : ''} aria-pressed={kind === system.kind} onClick={() => set('system', system.id, { kind })}><Glyph name={SYSTEM_GLYPHS[kind]} size={16} />{SYSTEM_KIND_LABELS[kind]}</button>)}
    </div>
  )
}

/** HUD가 화면에 보이는 모습. 글만 보이는 것은 그림이 없다. */
export function HudPicture({ shape }: { shape: HudShape }): ReactNode {
  if (shape === 'bar') return <i className="hud-bar" />
  if (shape === 'number') return <b>120</b>
  if (shape === 'icons') return <i className="hud-icons"><u /><u /><u className="off" /></i>
  if (shape === 'map') return <i className="hud-map"><u /><u /><u /></i>
  return null
}

/** HUD의 표시 방식을 그림으로 고른다. */
export function HudShapePick({ hud }: { hud: Hud }) {
  const { set } = usePlan()
  return (
    <div className="kind-pick hud-shapes" role="group" aria-label="표시 방식">
      {HUD_SHAPES.map((shape) => <button key={shape} className={shape === hud.shape ? 'on' : ''} aria-pressed={shape === hud.shape} onClick={() => set('hud', hud.id, { shape })}><span>{shape === 'text' ? <b>가나</b> : <HudPicture shape={shape} />}</span>{HUD_LABELS[shape]}</button>)}
    </div>
  )
}

/** 몇 가지 가운데 하나를 고르는 칩들. */
export function ChoiceChips<T extends string>({ label, options, value, onPick }: { label: string; options: readonly { value: T; label: string }[]; value: T | null; onPick: (value: T) => void }) {
  return (
    <div className="choice-chips" role="group" aria-label={label}>
      {options.map((option) => <button key={option.value} className={`unit-option ${option.value === value ? 'on' : ''}`} aria-pressed={option.value === value} onClick={() => onPick(option.value)}>{option.label}</button>)}
    </div>
  )
}

interface ChipPickProps {
  label: string
  options: PieceRef[]
  on: string[]
  onToggle: (id: string) => void
  /** 하나도 없을 때 보일 말. */
  empty?: string
  /** 끌어 놓을 자리. */
  drop?: { kind: string; id: string }
  /** 칩을 끌어 다른 곳으로 옮긴다. */
  onGrab?: (event: React.PointerEvent, id: string) => void
}

/** 카드에 놓인 것들. 끌어 놓거나 ＋로 고르고, ✕로 뺀다. */
export function ChipPick({ label, options, on, onToggle, empty, drop, onGrab }: ChipPickProps) {
  const [open, setOpen] = useState(false)
  if (!options.length) return null
  const here = options.filter((ref) => on.includes(ref.piece.id))
  const rest = options.filter((ref) => !on.includes(ref.piece.id))
  return (
    <div className="unit-refs" role="group" aria-label={label} data-drop={drop?.kind} data-drop-id={drop?.id}>
      <small>{label}</small>
      <div>
        {!here.length && empty && <span className="dim-text">{empty}</span>}
        {here.map((ref) => {
          const { id } = ref.piece
          return (
            <span key={id} className={`unit-ref ${onGrab ? 'movable' : ''}`} title={onGrab ? '끌어서 다른 곳으로 옮기기' : undefined} onPointerDown={onGrab && ((event) => onGrab(event, id))}>
              <RefMark item={ref} size={14} />{pieceName(ref)}
              <button className="cross" aria-label={`${pieceName(ref)} 빼기`} onPointerDown={(event) => event.stopPropagation()} onClick={() => onToggle(id)}>✕</button>
            </span>
          )
        })}
        {rest.length > 0 && <button className="unit-add" aria-label={`${label} 추가`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '접기' : '+'}</button>}
        {open && rest.map((ref) => <button key={ref.piece.id} className="unit-option" onClick={() => onToggle(ref.piece.id)}><RefMark item={ref} size={14} />{pieceName(ref)}</button>)}
      </div>
    </div>
  )
}
