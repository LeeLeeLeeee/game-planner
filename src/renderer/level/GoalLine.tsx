import { useState } from 'react'
import { addPiece } from '../../shared/edit'
import { goalItem, newGoal } from '../../shared/goal'
import { josa } from '../../shared/korean'
import { activePieces, itemsOf, updatePiece } from '../../shared/pieces'
import type { Goal, Plan, Unit } from '../../shared/plan'
import { Num } from '../amount/Num'
import { usePlan } from '../plan/context'
import { Mark } from '../plan/parts'
import { EditableText } from '../ui/EditableText'

const goalIn = (plan: Plan, id: string): Goal => plan.level.units.find((unit) => unit.id === id)?.goal ?? newGoal()

/** 목표의 칸을 고친다. 아직 목표가 없으면 새로 만든다. */
export const putGoal = (plan: Plan, id: string, values: Partial<Goal>): Plan => updatePiece(plan, 'unit', id, { goal: { ...goalIn(plan, id), ...values } })

/** 방의 목표를 한 문장으로 적는다: 무엇을 몇 개 모아 어디에 도착하면 무슨 일이 일어나나. */
export function GoalLine({ unit }: { unit: Unit }) {
  const { plan, edit } = usePlan()
  const { goal } = unit
  const put = (values: Partial<Goal>, group?: string): void => edit((before) => putGoal(before, unit.id, values), '방의 목표', group)
  const kindButton = (kind: Goal['kind'], label: string) => <button className={goal?.kind === kind ? 'on' : ''} aria-pressed={goal?.kind === kind} onClick={() => put({ kind })}>{label}</button>
  return (
    <div className="unit-goal" role="group" aria-label={`${plan.words.unit}의 목표`} data-drop="goal" data-drop-id={unit.id}>
      <div className="goal-kinds">
        <small>목표</small>
        {kindButton('collect', '모아서 도착하기')}{kindButton('note', '직접 적기')}
        {goal && <button className="cross" aria-label="목표 없애기" title="목표 없애기" onClick={() => edit((before) => updatePiece(before, 'unit', unit.id, { goal: undefined }), '방의 목표')}>✕</button>}
      </div>
      {goal?.kind === 'note' && <p><EditableText value={goal.note} placeholder="무엇을 해내면 끝나나요?" onCommit={(note) => put({ note })} /></p>}
      {goal?.kind === 'collect' && (
        <>
          <Collect unit={unit} goal={goal} onCount={(count) => put({ count }, `goal-count:${unit.id}`)} onPick={(item) => put({ item })} />
          <p><small>도착할 곳</small><EditableText value={goal.destination} placeholder="예: 괘종시계 앞" onCommit={(destination) => put({ destination })} /></p>
          <p><small>성공하면</small><EditableText value={goal.action} placeholder="예: 시계추가 흔들리고 똑딱 소리가 남" onCommit={(action) => put({ action })} /></p>
        </>
      )}
    </div>
  )
}

/** 모을 것의 그림과 개수. 그림을 누르면 고를 것이 펼쳐진다. */
function Collect({ unit, goal, onCount, onPick }: { unit: Unit; goal: Goal; onCount: (count: number) => void; onPick: (id: string) => void }) {
  const { plan, edit } = usePlan()
  const [open, setOpen] = useState(false)
  const picked = goalItem(goal, activePieces(plan))?.piece
  const make = (name: string): void => {
    if (!name) return
    setOpen(false)
    edit((before) => {
      const added = addPiece(before, 'item', { name })
      return putGoal(added.plan, unit.id, { item: added.id })
    }, `목표 아이템 「${name}」 추가`)
  }
  return (
    <>
      <div className="goal-collect">
        <button className="goal-item" aria-label={`모을 것: ${picked ? picked.name || '이름 없음' : '미정'}`} aria-expanded={open} title="누르면 모을 것을 고릅니다" onClick={() => setOpen(!open)}>{picked ? <><Mark piece={picked} size={20} />{picked.name || '이름 없음'}</> : '무엇을 모으나요?'}</button>
        <Num value={goal.count} label="모을 개수" min={1} max={999} onChange={(count) => onCount(Math.round(count))} />개 이상 모으기
      </div>
      {open && (
        <div className="goal-options" role="group" aria-label="모을 것 고르기">
          {itemsOf(plan, 'item').map((item) => <button key={item.id} className={`unit-option ${item === picked ? 'on' : ''}`} aria-pressed={item === picked} onClick={() => { setOpen(false); onPick(item.id) }}><Mark piece={item} size={16} />{item.name || '이름 없음'}</button>)}
          <input className="text-input" aria-label="목록에 없는 아이템 추가" placeholder={`새 ${josa(plan.words.item, '을', '를')} 적고 Enter`} onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            make(event.currentTarget.value.trim())
          }} />
        </div>
      )}
    </>
  )
}
