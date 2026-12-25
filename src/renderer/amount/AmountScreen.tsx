import { useState } from 'react'
import { quoted } from '../../shared/korean'
import { sortInto, type When } from '../../shared/make'
import { findPiece, pieceName } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { Workspace } from '../plan/Workspace'
import { useCarry } from '../ui/useCarry'
import { AmountRows } from './AmountRows'
import { EndLine } from './EndLine'
import { SORT, WhenColumns } from './WhenColumns'
import './amount.css'

const MOVED: Record<When, string> = { now: '이번 게임에 넣었습니다', next: '다음 게임으로 미뤘습니다', never: '제작에서 제외했습니다' }
const isWhen = (id: string): id is When => id in MOVED

/** 만들 양: 이대로면 언제 끝나고, 무엇을 빼면 얼마나 당겨지나. */
export function AmountScreen() {
  const { plan, edit, say } = usePlan()
  /** 끌고 있는 동안의 기획. 놓기 전에는 저장하지 않는다. */
  const [held, setHeld] = useState<Plan | null>(null)

  const move = (id: string, when: When): void => {
    const ref = findPiece(plan, id)
    const next = sortInto(plan, id, when)
    if (!ref || next === plan) return
    const name = pieceName(ref)
    edit(() => next, `「${name}」 옮기기`)
    // 기획의 조각은 다른 화면에서도 사라지므로 어디로 갔는지 알린다.
    say(`${quoted(name, '을', '를')} ${MOVED[when]}${ref.kind !== 'work' && when !== 'now' ? '. 보관함에 있습니다' : ''}`)
  }
  const carry = useCarry((id, spot) => {
    if (isWhen(spot.id)) move(id, spot.id)
  })
  const { carried, over } = carry
  const carriedTo = carried && over?.group === SORT && isWhen(over.id) ? sortInto(plan, carried, over.id) : null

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
