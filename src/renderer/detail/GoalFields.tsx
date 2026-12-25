import { addPiece } from '../../shared/edit'
import { newGoal } from '../../shared/goal'
import { josa } from '../../shared/korean'
import { itemsOf, updatePiece } from '../../shared/pieces'
import type { Goal, Plan, Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'
import { Field, NumberField } from './fields'

const KINDS = [{ value: 'collect', label: '모아서 도착하기' }, { value: 'note', label: '직접 적기' }] as const

const goalIn = (plan: Plan, id: string): Goal => plan.level.units.find((unit) => unit.id === id)?.goal ?? newGoal()

/** 방의 목표: 무엇을 몇 개 모아 어디에 도착하면 무슨 일이 일어나나. */
export function GoalFields({ unit }: { unit: Unit }) {
  const { plan, edit } = usePlan()
  const { goal } = unit
  const put = (values: Partial<Goal> | null, group?: string): void =>
    edit((before) => updatePiece(before, 'unit', unit.id, { goal: values ? { ...goalIn(before, unit.id), ...values } : undefined }), '방의 목표', group)
  return (
    <>
      <Field label={`${plan.words.unit}의 목표`}>
        <div className="chips">
          <button className={`chip ${goal ? '' : 'on'}`} aria-pressed={!goal} onClick={() => put(null)}>목표 없음</button>
          {KINDS.map(({ value, label }) => <button key={value} className={`chip ${goal?.kind === value ? 'on' : ''}`} aria-pressed={goal?.kind === value} onClick={() => put({ kind: value })}>{label}</button>)}
        </div>
      </Field>
      {goal?.kind === 'note' && <Field label="목표 내용"><EditableText value={goal.note} placeholder="무엇을 해내면 끝나나요?" onCommit={(note) => put({ note })} /></Field>}
      {goal?.kind === 'collect' && (
        <>
          <GoalItem unit={unit} picked={goal.item} onPick={(item) => put({ item })} />
          <NumberField label="몇 개 이상 모으나요?" unit="개" value={goal.count} min={1} max={999} onChange={(count) => put({ count: Math.round(count) }, `goal-count:${unit.id}`)} />
          <Field label="다 모으면 어디로 가나요?"><EditableText value={goal.destination} placeholder="예: 괘종시계 앞" onCommit={(destination) => put({ destination })} /></Field>
          <Field label="성공하면 무슨 일이 일어나나요?"><EditableText value={goal.action} placeholder="예: 시계추가 흔들리고 똑딱 소리가 남" onCommit={(action) => put({ action })} /></Field>
        </>
      )}
    </>
  )
}

function GoalItem({ unit, picked, onPick }: { unit: Unit; picked: string | null; onPick: (id: string) => void }) {
  const { plan, edit } = usePlan()
  const make = (name: string): void => {
    if (!name) return
    edit((before) => {
      const added = addPiece(before, 'item', { name })
      return updatePiece(added.plan, 'unit', unit.id, { goal: { ...goalIn(before, unit.id), item: added.id } })
    }, `목표 아이템 「${name}」 추가`)
  }
  return (
    <Field label="무엇을 모으나요?">
      <div className="chips">
        {itemsOf(plan, 'item').map((item) => <button key={item.id} className={`chip ${item.id === picked ? 'on' : ''}`} aria-pressed={item.id === picked} onClick={() => onPick(item.id)}>{item.name || '이름 없음'}</button>)}
      </div>
      <input className="text-input" aria-label="목록에 없는 아이템 추가" placeholder={`새 ${josa(plan.words.item, '을', '를')} 적고 Enter`} onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
        make(event.currentTarget.value.trim())
        event.currentTarget.value = ''
      }} />
    </Field>
  )
}
