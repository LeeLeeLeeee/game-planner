import { useEffect } from 'react'
import { cellName, gridOf, placeItem, setTested, homesOf, firstHome, type Cell } from '../../shared/grid'
import { quoted } from '../../shared/korean'
import { active, findPiece, pieceName } from '../../shared/pieces'
import type { ItemSet } from '../../shared/plan'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { Workspace } from '../plan/Workspace'
import { useCarry, type Carry } from '../ui/useCarry'
import { AxisChoices } from './AxisMenu'
import { cellFrom } from './cells'
import { ItemCard } from './ItemCard'
import { ItemGrid } from './ItemGrid'
import { putHome, nameOf } from './ItemMore'
import { ItemTray } from './ItemTray'
import { AddSet, SetHead } from './SetHead'
import './items.css'

/** 아이템과 적: 목록 하나를 골라 두 기준의 격자에 놓는다. */
export function ItemsScreen() {
  const { plan, selected, openSet, setOpenSet, edit, say } = usePlan()
  const picked = selected ? findPiece(plan, selected) : null
  const set = picked?.set ?? plan.sets.find((one) => one.id === openSet) ?? plan.sets[0]
  // 고른 것을 풀어도 보던 목록에 머문다.
  const shownId = set?.id
  useEffect(() => {
    if (shownId && shownId !== openSet) setOpenSet(shownId)
  }, [shownId, openSet, setOpenSet])

  /** 끌어 놓을 때와 방향키로 옮길 때 함께 쓴다. 방향키로 이어서 옮긴 것은 되돌리기 한 번으로 묶는다. */
  const move = (id: string, cell: Cell | null, group?: string): void => {
    const ref = findPiece(plan, id)
    if (!ref?.set) return
    const label = cell ? `「${pieceName(ref)}」 옮기기: ${cellName(ref.set, cell)}` : `「${pieceName(ref)}」 배치 해제`
    edit((before) => placeItem(before, id, cell), label, group)
    // 「시험하는 행동」으로 나눈 격자에서는 그 칸도 함께 바뀌므로 알린다.
    const after = findPiece(placeItem(plan, id, cell), id)
    if (ref.kind !== 'foe' || after?.kind !== 'foe' || after.piece.tests === ref.piece.tests) return
    const action = after.piece.tests ? findPiece(plan, after.piece.tests) : null
    if (action) say(`요구하는 행동도 ${quoted(pieceName(action), '으로', '로')} 바꿨습니다`)
  }
  /** 나오는 곳이나 요구하는 행동을 카드에 놓는다. 이미 있으면 알리고 그대로 둔다. */
  const put = (id: string, to: string): void => {
    const [ref, given] = [findPiece(plan, to), findPiece(plan, id)]
    if ((ref?.kind !== 'item' && ref?.kind !== 'foe') || !given) return
    const { kind, piece } = ref
    const isThere = given.kind === 'action' ? piece.tests === id : kind === 'foe' ? homesOf(plan, to).some((unit) => unit.id === id) : firstHome(plan, to)?.id === id
    if (isThere) return say(`${quoted(pieceName(given), '은', '는')} 이미 들어 있습니다`)
    edit((before) => (given.kind === 'action' ? setTested(before, to, id) : putHome(before, kind, to, id)), `「${nameOf(piece)}」에 ${quoted(pieceName(given), '을', '를')} 넣기`)
  }
  const carry = useCarry((id, spot) => (spot.group === 'item' ? put(id, spot.id) : move(id, cellFrom(spot.id))))

  if (!set) {
    return (
      <Workspace className="items">
        <div className="items-none"><p>아직 목록이 없습니다. 무기, 카드, 손님처럼 모아서 정리할 목록의 이름부터 적으세요.</p><AddSet label="첫 목록 만들기" /></div>
      </Workspace>
    )
  }
  const grid = gridOf(set)
  return (
    <Workspace className="items">
      <SetHead set={set} grid={grid} />
      <AiDock at="items" />
      <div className="items-body">
        {grid ? <ItemGrid key={set.id} set={set} grid={grid} carry={carry} onMove={move} /> : <PlainList set={set} carry={carry} />}
        <ItemTray set={set} carry={carry} onPut={put} />
      </div>
      {carry.ghost}
    </Workspace>
  )
}

/** 이만큼 모이면 나눌 기준을 권한다. */
const ENOUGH = 3

/** 기준을 안 정한 목록. 격자로 보면 무엇이 좋은지 말하고 기준을 권한다. */
function PlainList({ set, carry }: { set: ItemSet; carry: Carry }) {
  const { add, plan } = usePlan()
  const items = active(set.items)
  return (
    <div className="items-plain">
      {items.length >= ENOUGH && (
        <section className="axis-hint" onClick={(event) => event.stopPropagation()}>
          <b>두 가지 기준으로 나누면 겹치거나 빠진 부분이 보입니다</b>
          <AxisChoices set={set} />
        </section>
      )}
      <div className="plain-cards">{items.map((item) => <ItemCard key={item.id} set={set} item={item} isOver={carry.isOver('item', item.id)} />)}
        {items.length > 0 && <button className="plain-add" onClick={(event) => { event.stopPropagation(); add(set.role, set.id) }}>+ 항목 추가</button>}
      </div>
      {!items.length && (
        <div className="items-none"><p>떠오르는 아이디어를 하나씩 적으세요. 몇 개 모이면 분류 기준을 추천합니다.</p><button className="btn pri" onClick={(event) => { event.stopPropagation(); add(set.role, set.id) }}>첫 {set.name || plan.words[set.role]} 적기</button></div>
      )}
    </div>
  )
}
