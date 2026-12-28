import { gainVerb } from '../../shared/gains'
import { cellName, gridAxes, unitsInOrder } from '../../shared/grid'
import { active } from '../../shared/pieces'
import type { ItemSet } from '../../shared/plan'
import { usePlan } from '../plan/context'
import type { Carry } from '../ui/useCarry'
import { nameOf } from './ItemMore'

/** 카드에 끌어 놓을 것: 나오거나 얻는 곳과, 적이 요구하는 행동. 고른 카드가 있으면 눌러서도 놓는다. */
export function ItemTray({ set, carry, onPut }: { set: ItemSet; carry: Carry; onPut: (id: string, to: string) => void }) {
  const { plan, selected, linking, press, say } = usePlan()
  const item = set.items.find((one) => one.id === selected && !one.out)
  const units = unitsInOrder(plan)
  const actions = set.role === 'foe' ? active(plan.look.actions).filter((action) => action.name) : []
  const { x, y } = gridAxes(set)
  const place = item ? cellName(set, Object.fromEntries([x, y].flatMap((axis) => (axis && item.at[axis.id] ? [[axis.id, item.at[axis.id]]] : [])))) : ''
  const chip = (one: { id: string; name: string }) => {
    const onClick = (): void => {
      if (linking) press(one.id)
      else if (item) onPut(one.id, item.id)
      else say('카드를 먼저 고르거나, 카드로 끌어다 놓으세요')
    }
    return <button key={one.id} className={`tray-chip ${carry.carried === one.id ? 'dragged' : ''}`} title={nameOf(one)} onPointerDown={(event) => carry.begin(event, one.id, nameOf(one), ['item'])} onClick={onClick}><span>{nameOf(one)}</span></button>
  }
  return (
    <aside className="unit-tray" aria-label="카드에 놓을 것" onClick={(event) => event.stopPropagation()}>
      {x && <p className="dim-text side-place">{item ? `${place ? `현재 위치는 「${place}」` : '아직 배치하지 않음'}. 카드를 끌거나, 고른 뒤 방향키로 옮기세요.` : '카드를 끌면 칸을 옮기고, 빈 칸을 누르면 새 항목을 추가합니다.'}</p>}
      {units.length + actions.length > 0 && <><h2>끌어 놓을 것</h2><p className="dim-text">카드에 놓으면 들어갑니다. 카드를 고른 뒤 눌러도 됩니다.</p></>}
      {units.length > 0 && <><h3>{set.role === 'item' ? `${gainVerb(plan, item?.id)} ${plan.words.unit}` : `나오는 ${plan.words.unit}`}</h3><div className="tray-chips">{units.map(chip)}</div></>}
      {actions.length > 0 && <><h3>요구하는 행동</h3><div className="tray-chips">{actions.map(chip)}</div></>}
    </aside>
  )
}
