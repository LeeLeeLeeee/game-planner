import type { Item, ItemSet } from '../../shared/plan'
import { inDeckGenre } from '../../shared/planText'
import { DoneNum } from '../amount/Num'
import { usePlan } from '../plan/context'

export function DeckCount({ kind, item }: { kind: ItemSet['role']; item: Item }) {
  const { plan, set } = usePlan()
  if (!inDeckGenre(plan, kind)) return null
  const count = item.startCopies ?? 0
  const change = (value: number): void => {
    if (!Number.isSafeInteger(value) || value < 0) return
    set(kind, item.id, { startCopies: value || undefined })
  }
  return (
    <div className="deck-count" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
      <small>시작 덱</small>
      <button className="unit-option" aria-label="시작 덱 한 장 빼기" disabled={!count} onClick={() => change(count - 1)}>−</button>
      <DoneNum key={item.id} label="시작 덱 장수" value={count} onChange={change} />장
      <button className="unit-option" aria-label="시작 덱 한 장 더하기" disabled={count === Number.MAX_SAFE_INTEGER} onClick={() => change(count + 1)}>+</button>
    </div>
  )
}
