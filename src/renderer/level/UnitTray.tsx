import { useEffect } from 'react'
import { gainPairs, gainVerb } from '../../shared/gains'
import { moveGain } from '../../shared/level'
import { pieceName, updatePiece, type PieceRef } from '../../shared/pieces'
import { josa } from '../../shared/korean'
import type { Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { RefMark } from '../plan/LinkChips'
import { useCarry, type DropSpot } from '../ui/useCarry'
import { putGoal } from './GoalLine'
import { foeRefs, gainRefs } from './UnitCard'

/** 단위를 놓을 자리로 치는 것. 모양마다 카드가 차례 바꾸기에 쓰는 이름이 다르다. */
const UNIT_DROPS = ['unit', 'stage', 'segment']

/** 레벨에 끌어 놓을 것. 카드나 곡선의 칸에 놓으면 거기서 나오거나 얻는다. 고른 카드가 있으면 눌러서도 넣는다. */
export function UnitTray() {
  const { plan, edit, selected, linking, press, say } = usePlan()
  const foes = foeRefs(plan)
  const gains = gainRefs(plan)
  const unitOf = (id: string | null): Unit | undefined => plan.level.units.find((unit) => unit.id === id)
  const target = unitOf(selected)

  const put = (ref: PieceRef, { group, id: to }: DropSpot): void => {
    const unit = unitOf(to)
    if (!unit) return
    const { id } = ref.piece
    const label = `「${unit.name || plan.words.unit}」에 ${josa(pieceName(ref), '을', '를')} 넣기`
    if (group === 'goal') {
      edit((before) => putGoal(before, to, { kind: 'collect', item: id }), '방의 목표')
      return
    }
    const field = ref.kind === 'foe' ? 'foes' : group === 'need' ? 'needs' : 'gains'
    const { twins, idOf } = gainPairs(plan)
    if (field === 'gains' && twins.has(id)) {
      edit((before) => moveGain(before, id, to), label)
      return
    }
    if (unit[field].some((one) => idOf(one) === id)) {
      say(`${josa(pieceName(ref), '은', '는')} 이미 들어 있습니다`)
      return
    }
    edit((before) => updatePiece(before, 'unit', to, { [field]: [...unit[field], id] }), label)
  }
  const carry = useCarry((id, spot) => {
    const ref = [...foes, ...gains].find((one) => one.piece.id === id)
    if (ref) put(ref, spot)
  })

  // 놓을 카드는 여러 모양의 화면에 흩어져 있어서, 지금 가리키는 것 하나에만 표시를 붙였다 뗀다.
  const { over } = carry
  const [group, overId] = [over?.group, over?.id]
  useEffect(() => {
    if (!group || !overId) return
    const zones = document.querySelectorAll(`.level [data-drop="${group}"][data-drop-id="${CSS.escape(overId)}"]`)
    zones.forEach((zone) => zone.classList.add('drop-here'))
    return () => zones.forEach((zone) => zone.classList.remove('drop-here'))
  }, [group, overId])

  if (!foes.length && !gains.length) return null
  const chip = (ref: PieceRef) => {
    const { id } = ref.piece
    const name = pieceName(ref)
    const drops = ref.kind === 'foe' ? UNIT_DROPS : ref.kind === 'item' ? ['need', 'goal', ...UNIT_DROPS] : ['need', ...UNIT_DROPS]
    const onClick = (): void => {
      if (linking) press(id)
      else if (target) put(ref, { group: 'unit', id: target.id })
      else say(`${josa(plan.words.unit, '을', '를')} 먼저 고르거나, 카드로 끌어다 놓으세요`)
    }
    return <button key={id} className={`tray-chip ${carry.carried === id ? 'dragged' : ''}`} title={name} onPointerDown={(event) => carry.begin(event, id, name, drops)} onClick={onClick}><RefMark item={ref} size={14} /><span>{name}</span></button>
  }
  return (
    <aside className="unit-tray" aria-label="레벨에 놓을 것" onClick={(event) => event.stopPropagation()}>
      <h2>끌어 놓을 것</h2>
      <p className="dim-text">카드에 놓으면 들어갑니다. 카드를 고른 뒤 눌러도 됩니다.</p>
      {foes.length > 0 && <><h3>{plan.sets.find((one) => one.role === 'foe')?.name || plan.words.foe}</h3><div className="tray-chips">{foes.map(chip)}</div></>}
      {gains.length > 0 && <><h3>{gainVerb(plan)} 것</h3><div className="tray-chips">{gains.map(chip)}</div></>}
      {carry.ghost}
    </aside>
  )
}
