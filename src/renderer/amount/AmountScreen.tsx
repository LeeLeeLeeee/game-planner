import { useState } from 'react'
import { sortInto, type When } from '../../shared/make'
import type { Plan } from '../../shared/plan'
import { AiDock } from '../ai/AiDock'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { Workspace } from '../plan/Workspace'
import { useCarry } from '../ui/useCarry'
import { AmountRows } from './AmountRows'
import { EndLine } from './EndLine'
import { SORT, WhenColumns } from './WhenColumns'
import './amount.css'

const isWhen = (id: string): id is When => ['now', 'next', 'never'].includes(id)

/** 만들 양: 이대로면 언제 끝나고, 무엇을 빼면 얼마나 당겨지나. */
export function AmountScreen() {
  const { plan, move } = usePlan()
  const { view } = useGame()
  /** 끌고 있는 동안의 기획. 놓기 전에는 저장하지 않는다. */
  const [held, setHeld] = useState<Plan | null>(null)

  const carry = useCarry((id, spot) => {
    if (isWhen(spot.id)) move(id, spot.id)
  })
  const { carried, over } = carry
  const carriedTo = carried && over?.group === SORT && isWhen(over.id) ? sortInto(plan, carried, over.id, undefined, view) : null

  return (
    <Workspace className="amount-work">
      <EndLine shown={held ?? carriedTo ?? plan} onHold={setHeld} />
      <AiDock at="amount" />
      <div className="amount-body">
        <AmountRows shown={held ?? plan} onHold={setHeld} carry={carry} />
        <WhenColumns carry={carry} onMove={move} />
      </div>
      {carry.ghost}
    </Workspace>
  )
}
