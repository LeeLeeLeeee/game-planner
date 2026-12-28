import type { PointerEvent } from 'react'
import type { Item, ItemSet } from '../../shared/plan'
import { deckCount } from '../../shared/planText'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, Mark, PieceBox } from '../plan/parts'
import { ItemMore } from './ItemMore'

interface Props {
  set: ItemSet
  item: Item
  /** 붐비는 칸에서는 이름만 보인다. 나머지는 고르면 카드가 커지며 나온다. */
  short?: boolean
  carried?: boolean
  /** 끌어 온 것을 여기에 놓으려는 중. */
  isOver?: boolean
  onPointerDown?: (event: PointerEvent) => void
}

/** 물건 하나. 고르면 그 자리에서 커져 모두 고친다. 고르기 전에는 이름을 잡고도 끌 수 있다. */
export function ItemCard({ set, item, short = false, carried = false, isOver = false, onPointerDown }: Props) {
  const { plan, selected, linking } = usePlan()
  const count = item.startCopies ? deckCount(plan, set, item) : ''
  const kind = set.role
  const drop = { 'data-drop': 'item', 'data-drop-id': item.id, onPointerDown }
  const state = `${carried ? 'dragged' : ''} ${isOver ? 'drop-here' : ''}`
  if (selected === item.id && !linking) {
    return <PieceBox id={item.id} {...drop} className={`item-card open ${state}`}><ItemMore key={item.id} kind={kind} item={item} set={set} /></PieceBox>
  }
  return (
    <PieceBox id={item.id} {...drop} className={`item-card ${short ? 'short' : ''} ${state}`} title={short ? item.line : undefined}>
      <Mark piece={item} size={short ? 16 : 24} />
      <div className="item-text">
        <b><ConfDot conf={item.conf} />{item.name || <em>이름 없음</em>}{item.boss && <small className="gold">큰 고비</small>}{count && <small className="gold">{count}</small>}<MadeTag id={item.id} dot={short} /></b>
        {!short && item.line && <p>{item.line}</p>}
        {!short && item.lose && <p className="item-lose">{kind === 'item' ? '대신' : '대처법:'} {item.lose}</p>}
      </div>
    </PieceBox>
  )
}
