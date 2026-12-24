import { useState } from 'react'
import { pieceName, type PieceRef } from '../../shared/pieces'
import { usePlan } from './context'
import { kindLabel } from './kinds'
import { Mark, PieceBox } from './parts'

const LIMIT = 8

/** 아이템, 적, 인물이면 작은 그림도 함께. */
export function RefMark({ item, size }: { item: PieceRef; size: number }) {
  if (item.kind === 'person') return <Mark piece={{ ...item.piece, icon: item.piece.icon || 'person' }} size={size} />
  return item.kind === 'item' || item.kind === 'foe' ? <Mark piece={item.piece} size={size} /> : null
}

/** 이어진 것들. 누르면 골라지고 X를 누르면 끊긴다. 많으면 접어 둔다. */
export function LinkChips({ refs, onCut }: { refs: PieceRef[]; onCut: (id: string) => void }) {
  const { plan, selected } = usePlan()
  const [open, setOpen] = useState(false)
  const all = open || refs.length <= LIMIT + 1 || refs.slice(LIMIT).some((ref) => ref.piece.id === selected)
  return (
    <div className="link-chips">
      {(all ? refs : refs.slice(0, LIMIT)).map((ref) => {
        const name = pieceName(ref)
        return (
          <PieceBox key={ref.piece.id} id={ref.piece.id} className="link-chip" title={`${ref.set?.name || kindLabel(plan, ref.kind)}: ${name}`}>
            <RefMark item={ref} size={14} /><span>{name}</span>
            <button className="cross" aria-label={`${name} 끊기`} title="끊기" onClick={(event) => { event.stopPropagation(); onCut(ref.piece.id) }}>✕</button>
          </PieceBox>
        )
      })}
      {refs.length > LIMIT + 1 && <button className="text-button" onClick={(event) => { event.stopPropagation(); setOpen(!all) }}>{all ? '접기' : `${refs.length - LIMIT}개 더`}</button>}
    </div>
  )
}
