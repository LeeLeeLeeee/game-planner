import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { CONFIDENCE_LABELS } from '../../shared/genres'
import type { PieceKind, PieceTypes } from '../../shared/pieces'
import { CONFIDENCES, type Confidence, type Item, type Person } from '../../shared/plan'
import { Glyph } from '../art/Glyph'
import { useMade } from '../game/context'
import { GameArt } from '../game/GameArt'
import { EditableText } from '../ui/EditableText'
import type { Screen } from '../../shared/screens'
import { usePlan } from './context'
import { Picture } from './Picture'

// 판과 레벨 화면이 함께 쓰는 조각의 작은 부품.

/** 형식에 적힌 칸만. looseObject는 모르는 칸도 받아서 keyof만으로는 모든 글이 칸 이름이 된다. */
type Known<T> = { [K in keyof T as string extends K ? never : K]: T[K] }
type TextFieldOf<T> = { [K in keyof T]-?: T[K] extends string ? K : never }[keyof T] & string
export type TextField<K extends PieceKind> = TextFieldOf<Known<PieceTypes[K]>>

interface PieceTextProps<K extends PieceKind> {
  kind: K
  piece: PieceTypes[K]
  field: TextField<K>
  placeholder: string
  className?: string
  /** 고른 것 옆의 창에서는 커서를 가져오지 않는다. */
  still?: boolean
}

/** 조각의 글 한 칸. 누른 자리에서 바로 고친다. */
export function PieceText<K extends PieceKind>({ kind, piece, field, placeholder, className, still = false }: PieceTextProps<K>) {
  const { set, focus, nextKey, goNext, fresh, giveUpFresh, addUnit } = usePlan()
  const value = String(piece[field as keyof typeof piece] ?? '')
  const isAsked = !still && nextKey === `${piece.id}:${field}`
  const isFresh = !still && fresh === piece.id
  return (
    <EditableText
      className={`${className ?? ''} ${isAsked ? 'asked' : ''}`}
      value={value}
      placeholder={placeholder}
      name={still ? undefined : `${piece.id}:${field}`}
      focusToken={!still && focus.key === `${piece.id}:${field}` ? focus.token : 0}
      // field는 글이 든 칸으로만 받는다. 계산된 열쇠라 TypeScript가 Partial로 좁히지 못한다.
      onCommit={(next) => set(kind, piece.id, { [field]: next } as Partial<PieceTypes[K]>)}
      onEnter={(typed) => {
        if (isAsked && typed) goNext()
        if (!isFresh) return
        if (!typed) giveUpFresh()
        else if (kind === 'unit') addUnit(piece.id)
      }}
      onEscape={() => {
        if (isFresh && !value) giveUpFresh()
      }}
    />
  )
}

/** 확신을 점으로 보인다: 점선 짐작, 반쯤 찬 해 봄, 찬 정함. */
export const ConfDot = ({ conf }: { conf: Confidence }) => <i className={`conf-dot ${conf}`} title={CONFIDENCE_LABELS[conf]} />

export function ConfButton({ kind, piece }: { kind: PieceKind; piece: { id: string; conf: Confidence } }) {
  const { set } = usePlan()
  const next = CONFIDENCES[(CONFIDENCES.indexOf(piece.conf) + 1) % CONFIDENCES.length]
  return (
    <button className={`conf ${piece.conf}`} title="누르면 구상 중, 테스트 완료, 확정 순서로 바뀝니다" onClick={() => set(kind, piece.id, { conf: next })}>
      {CONFIDENCE_LABELS[piece.conf]}
    </button>
  )
}

interface MarkProps { piece: Pick<Item | Person, 'id' | 'icon' | 'color' | 'picture'>; size: number }

/** 아이템, 적, 인물의 작은 그림. 게임이나 aixel에 진짜 그림이 있으면 그것을 보인다. */
export function Mark({ piece, size }: MarkProps) {
  const picture = useMade(piece.id)?.picture
  const planned = <PlanMark piece={piece} size={size} />
  return picture ? <GameArt picture={picture} height={size * 1.25} fallback={planned} /> : planned
}

/** 기획에 적힌 그림. */
export function PlanMark({ piece, size }: MarkProps) {
  if (piece.picture) return <Picture path={piece.picture} height={size * 1.25} />
  return <Glyph name={piece.icon} color={piece.color || 'currentColor'} size={size} />
}

/** 누르면 골라지는 조각의 틀. 이어진 것을 밝히고, 끌기와 옆 창의 자리에도 쓴다. */
export function PieceBox({ id, className = '', children, onPress, isOn, onKeyDown: onOtherKey, ...rest }: { id: string; className?: string; children: ReactNode; onPress?: () => void; isOn?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  const { near, press, selected } = usePlan()
  const activate = onPress ?? (() => press(id))
  const onClick = (event: MouseEvent): void => {
    event.stopPropagation()
    // 이미 고른 것의 글을 고치려고 누른 것이면 고른 채로 둔다.
    const onText = event.target instanceof Element && event.target.closest('[contenteditable]')
    if (onText && (isOn ?? selected === id)) return
    activate()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target !== event.currentTarget) return
    if (event.key !== 'Enter' && event.key !== ' ') {
      onOtherKey?.(event)
      return
    }
    event.preventDefault()
    activate()
  }
  return (
    <div {...rest} className={`bit ${className} ${near(id)}`} data-piece={id} tabIndex={0} onClick={onClick} onKeyDown={onKeyDown}>
      {children}
    </div>
  )
}

export const Plus = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="plus" aria-label={`${label} 추가`} title={`${label} 추가`} onClick={(event) => { event.stopPropagation(); onClick() }}>+</button>
)

export const FoldButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="text-button" onClick={(event) => { event.stopPropagation(); onClick() }}>{label}</button>
)

/** 영역의 이름. 누르면 고른 것을 그대로 두고 자세히 짜는 화면으로 간다. */
export function ZoneLink({ to, children }: { to: Screen; children: string }) {
  const { go, selected } = usePlan()
  return <button className="zone-link" onClick={(event) => { event.stopPropagation(); go(to, selected) }}>{children} ›</button>
}
