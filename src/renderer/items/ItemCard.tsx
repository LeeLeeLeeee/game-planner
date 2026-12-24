import type { PointerEvent } from 'react'
import type { Item, ItemSet } from '../../shared/plan'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, Mark, PieceBox, PieceText } from '../plan/parts'

interface Props {
  kind: ItemSet['role']
  item: Item
  /** 붐비는 칸에서는 이름만 보인다. 나머지는 고르면 오른쪽에 나온다. */
  short?: boolean
  carried?: boolean
  onPointerDown?: (event: PointerEvent) => void
}

/** 물건 하나. 이름은 고른 뒤에 눌러 고친다. 고르기 전에는 이름을 잡고도 끌 수 있다. */
export function ItemCard({ kind, item, short = false, carried = false, onPointerDown }: Props) {
  const { selected } = usePlan()
  const isPicked = selected === item.id
  return (
    <PieceBox id={item.id} className={`item-card ${short ? 'short' : ''} ${carried ? 'dragged' : ''}`} title={short ? item.line : undefined} onPointerDown={onPointerDown}>
      <Mark piece={item} size={short ? 16 : 24} />
      <div className="item-text">
        <b><ConfDot conf={item.conf} />{isPicked ? <PieceText kind={kind} piece={item} field="name" placeholder="이름" /> : item.name || <em>이름 없음</em>}{item.boss && <small className="gold">큰 고비</small>}<MadeTag id={item.id} dot={short} /></b>
        {!short && item.line && <p>{item.line}</p>}
        {!short && item.lose && <p className="item-lose">{kind === 'item' ? '대신' : '대하는 법:'} {item.lose}</p>}
      </div>
    </PieceBox>
  )
}
