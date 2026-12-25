import { newId } from '../../shared/id'
import type { Shape, Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'
import { Field, NumberField, SelectField } from './fields'

type ByShape = Unit['byShape']

/** 지금 보는 모양에만 있는 칸. 다른 모양의 값은 건드리지 않는다. */
export function ShapeFields({ unit, shape }: { unit: Unit; shape: Shape }) {
  const { plan, set } = usePlan()
  const { byShape } = unit
  const put = (values: Partial<ByShape>, group?: string): void => set('unit', unit.id, { byShape: { ...byShape, ...values } }, group)

  if (shape === 'time') {
    return <NumberField label="선택 횟수" unit="번" value={byShape.time?.picks ?? 0} max={9} onChange={(picks) => put({ time: { ...byShape.time, picks } }, `picks:${unit.id}`)} />
  }
  if (shape === 'days' && byShape.days) {
    const { days } = byShape
    return (
      <>
        <SelectField label="철" value={days.season} options={plan.level.seasons.map((season) => ({ value: season.id, label: season.name || '이름 없음' }))} onChange={(season) => put({ days: { ...days, season } })} />
        <NumberField label="번 돈" value={days.income} onChange={(income) => put({ days: { ...days, income } }, `income:${unit.id}`)} />
        <NumberField label="쓴 돈" value={days.spend} onChange={(spend) => put({ days: { ...days, spend } }, `spend:${unit.id}`)} />
        <Field label="날씨"><EditableText value={days.sky} placeholder="예: 비" onCommit={(sky) => put({ days: { ...days, sky } })} /></Field>
      </>
    )
  }
  if (shape === 'regions' && byShape.regions) {
    const { regions } = byShape
    const putTodos = (todos: typeof regions.todos): void => put({ regions: { ...regions, todos } })
    return (
      <Field label="할 일">
        <div className="todos">
          {regions.todos.map((todo) => (
            <div key={todo.id}>
              <button className={`todo-kind ${todo.kind}`} title="누르면 이야기와 할 일을 서로 바꿉니다" onClick={() => putTodos(regions.todos.map((one) => (one.id === todo.id ? { ...one, kind: one.kind === 'story' ? 'task' : 'story' } : one)))}>{todo.kind === 'story' ? '이야기' : '할 일'}</button>
              <EditableText value={todo.text} placeholder="무엇을 하나요?" onCommit={(text) => putTodos(regions.todos.map((one) => (one.id === todo.id ? { ...one, text } : one)))} />
              <button className="cross" aria-label="할 일 빼기" onClick={() => putTodos(regions.todos.filter((one) => one.id !== todo.id))}>✕</button>
            </div>
          ))}
          <button className="text-button" onClick={() => putTodos([...regions.todos, { id: newId('todo'), text: '', kind: 'task' }])}>할 일 추가</button>
        </div>
      </Field>
    )
  }
  return null
}
