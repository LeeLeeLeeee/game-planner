import { useEffect } from 'react'
import { cellName, gridOf, placeItem } from '../../shared/grid'
import { quoted } from '../../shared/korean'
import { findPiece, pieceName } from '../../shared/pieces'
import type { ItemSet } from '../../shared/plan'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { Workspace } from '../plan/Workspace'
import { useCarry } from '../ui/useCarry'
import { AxisChoices } from './AxisMenu'
import { cellFrom } from './cells'
import { ItemCard } from './ItemCard'
import { ItemGrid } from './ItemGrid'
import { ItemSide } from './ItemSide'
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

  const carry = useCarry((id, spot) => {
    const ref = findPiece(plan, id)
    if (!ref?.set) return
    const cell = cellFrom(spot.id)
    const label = cell ? `「${pieceName(ref)}」 옮기기: ${cellName(ref.set, cell)}` : `「${pieceName(ref)}」 자리 비우기`
    edit((before) => placeItem(before, id, cell), label)
    // 「시험하는 행동」으로 나눈 격자에서는 그 칸도 함께 바뀌므로 알린다.
    const after = findPiece(placeItem(plan, id, cell), id)
    if (ref.kind !== 'foe' || after?.kind !== 'foe' || after.piece.tests === ref.piece.tests) return
    const action = after.piece.tests ? findPiece(plan, after.piece.tests) : null
    if (action) say(`시험하는 행동도 ${quoted(pieceName(action), '으로', '로')} 바꿨습니다`)
  })

  if (!set) {
    return (
      <Workspace className="items">
        <div className="items-none"><p>아직 목록이 없습니다. 무기, 카드, 손님처럼 여럿을 늘어놓을 것의 이름부터 적으세요.</p><AddSet label="첫 목록 만들기" /></div>
      </Workspace>
    )
  }
  const grid = gridOf(set)
  return (
    <Workspace className="items">
      <SetHead set={set} grid={grid} />
      <AiDock at="items" />
      <div className="items-body">
        {grid ? <ItemGrid key={set.id} set={set} grid={grid} carry={carry} /> : <PlainList set={set} />}
        <aside className="side items-side" onClick={(event) => event.stopPropagation()}><ItemSide set={set} /></aside>
      </div>
      {carry.ghost}
    </Workspace>
  )
}

/** 기준을 안 정한 목록. 격자로 보면 무엇이 좋은지 말하고 기준을 권한다. */
function PlainList({ set }: { set: ItemSet }) {
  const { add } = usePlan()
  const items = set.items.filter((item) => !item.out)
  return (
    <div className="items-plain">
      {items.length > 0 && (
        <section className="axis-hint" onClick={(event) => event.stopPropagation()}>
          <b>기준 둘로 나누면 겹치는 것과 빈 곳이 보입니다</b>
          <AxisChoices set={set} />
        </section>
      )}
      <div className="plain-cards">{items.map((item) => <ItemCard key={item.id} kind={set.role} item={item} />)}</div>
      {!items.length && (
        <div className="items-none"><p>떠오르는 것을 하나씩 적으세요. 몇 개 모이면 기준을 정해 나눕니다.</p><button className="btn pri" onClick={(event) => { event.stopPropagation(); add(set.role, set.id) }}>첫 번째 적기</button></div>
      )}
    </div>
  )
}
