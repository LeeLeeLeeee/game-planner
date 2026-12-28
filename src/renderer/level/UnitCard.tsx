import { useState, type ReactNode } from 'react'
import { gainPairs, gainVerb } from '../../shared/gains'
import { firstGains, moveGain } from '../../shared/level'
import { newId } from '../../shared/id'
import { active, activePieces, itemsOf, type PieceRef } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { PlaceArt } from '../art/Glyph'
import { toggled } from '../detail/fields'
import { ChipPick } from '../detail/pickers'
import { SketchField } from '../detail/SketchField'
import { usePlan } from '../plan/context'
import { ConfDot, PieceText } from '../plan/parts'
import { EditableText } from '../ui/EditableText'
import { useGainDrag } from './gainDrag'
import { GoalLine } from './GoalLine'
import './card.css'

/** 이 단위에서 처음 얻거나 꼭 필요하다고 정할 수 있는 것. */
export function gainRefs(plan: Parameters<typeof itemsOf>[0]): PieceRef[] {
  const ids = [...itemsOf(plan, 'item'), ...active(plan.look.actions).filter((action) => action.ability), ...active(plan.rules.steps)].map((one) => one.id)
  const pieces = activePieces(plan)
  const { idOf } = gainPairs(plan, pieces)
  return [...new Set(ids.map(idOf))].flatMap((id) => pieces.get(id) ?? [])
}
export function foeRefs(plan: Parameters<typeof itemsOf>[0]): PieceRef[] {
  const pieces = activePieces(plan)
  return itemsOf(plan, 'foe').flatMap((foe) => pieces.get(foe.id) ?? [])
}

/** 판에서 크게 펼친 카드. 이름과 설명부터 모두 그 자리에서 고친다. */
export function UnitCard({ unit, badge, warning }: { unit: Unit; badge?: ReactNode; warning?: string | null }) {
  const { plan, select } = usePlan()
  return (
    <div className="unit-card">
      <header>
        {badge}<b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} /></b>
        <button className="cross" aria-label="카드 접기" title="카드 접기" onClick={(event) => { event.stopPropagation(); select(null) }}>✕</button>
      </header>
      {warning && <p className="bad-text">{warning}</p>}
      <UnitMore unit={unit} line />
    </div>
  )
}

/** 고른 단위에서 더 고칠 것. 카드가 목록 안에 있는 모양에서는 카드 아래에 이어서 편다. */
export function UnitMore({ unit, line = false }: { unit: Unit; line?: boolean }) {
  const { plan, set, edit, shape } = usePlan()
  const { begin } = useGainDrag()
  const foes = foeRefs(plan)
  const gains = gainRefs(plan)
  const pairs = gainPairs(plan)
  const here = firstGains(plan, pairs)(unit)
  const { idOf } = pairs
  const needs = unit.needs.map(idOf)
  const toggleGain = (id: string): void => {
    if (!pairs.twins.has(id)) return set('unit', unit.id, { gains: toggled(unit.gains, id) })
    edit((before) => moveGain(before, id, here.includes(id) ? null : unit.id), `${gainVerb(plan, id)} 곳 바꾸기`)
  }
  const toggleNeed = (id: string): void => {
    const next = needs.includes(id) ? unit.needs.filter((one) => idOf(one) !== id) : [...unit.needs, id]
    set('unit', unit.id, { needs: next })
  }
  // 시간이나 철로 나눈 단위는 방이 아니다. 이미 적은 것이 있으면 어디서든 보인다.
  const isRoom = shape !== 'time' && shape !== 'days'
  return (
    <div className="unit-more" onClick={(event) => event.stopPropagation()}>
      {line && <p className="unit-line"><PieceText kind="unit" piece={unit} field="line" placeholder="여기서 무슨 일이 일어나나요?" /></p>}
      {shape === 'days' && <Sky unit={unit} />}
      {shape === 'regions' && <Todos unit={unit} />}
      {(isRoom || unit.goal) && <GoalLine unit={unit} />}
      <ChipPick drop={{ kind: 'unit', id: unit.id }} label={plan.sets.find((one) => one.role === 'foe')?.name || plan.words.foe} options={foes} on={unit.foes} onToggle={(id) => set('unit', unit.id, { foes: toggled(unit.foes, id) })} />
      <ChipPick drop={{ kind: 'unit', id: unit.id }} onGrab={begin} label={`${gainVerb(plan)} 것`} options={gains} on={here} onToggle={toggleGain} />
      <ChipPick drop={{ kind: 'need', id: unit.id }} label="꼭 필요한 것" options={gains} on={needs} onToggle={toggleNeed} />
      <Looks unit={unit} isRoom={isRoom} />
    </div>
  )
}

/** 그림으로 정하는 것: 장소, 스케치, 큰 고비. */
function Looks({ unit, isRoom }: { unit: Unit; isRoom: boolean }) {
  const { plan, set } = usePlan()
  const [open, setOpen] = useState(false)
  const places = active(plan.world.places)
  const place = places.find((one) => one.id === unit.place)
  const put = (id: string | null): void => {
    setOpen(false)
    set('unit', unit.id, { place: id })
  }
  return (
    <>
      <div className="unit-looks">
        {places.length > 0 && <button className="unit-place" aria-label={`장소: ${place?.name || '미정'}`} aria-expanded={open} title="누르면 장소를 고릅니다" onClick={() => setOpen(!open)}><PlaceArt name={place?.art ?? '_'} palette={plan.look.palette} /><span>{place ? place.name || '이름 없음' : '장소 미정'}</span></button>}
        {(isRoom || unit.sketch) && <SketchField unit={unit} />}
        <button className={`unit-boss ${unit.boss ? 'on' : ''}`} aria-pressed={unit.boss} onClick={() => set('unit', unit.id, { boss: !unit.boss })}>큰 고비</button>
      </div>
      {open && (
        <div className="unit-places" role="group" aria-label="장소 고르기">
          {places.map((one) => <button key={one.id} className={one === place ? 'on' : ''} aria-pressed={one === place} onClick={() => put(one.id)}><PlaceArt name={one.art} palette={plan.look.palette} /><span>{one.name || '이름 없음'}</span></button>)}
          <button className={place ? '' : 'on'} aria-pressed={!place} onClick={() => put(null)}><PlaceArt name="_" palette={plan.look.palette} /><span>미정</span></button>
        </div>
      )}
    </>
  )
}

function Sky({ unit }: { unit: Unit }) {
  const { set } = usePlan()
  const { days } = unit.byShape
  if (!days) return null
  return <p className="unit-sky"><small>날씨</small><EditableText value={days.sky} placeholder="예: 비" onCommit={(sky) => set('unit', unit.id, { byShape: { ...unit.byShape, days: { ...days, sky } } })} /></p>
}

/** 지역의 할 일. 앞의 네모를 누르면 이야기와 할 일이 서로 바뀐다. */
function Todos({ unit }: { unit: Unit }) {
  const { set } = usePlan()
  const [made, setMade] = useState({ id: '', token: 0 })
  const { regions } = unit.byShape
  if (!regions) return null
  const { todos } = regions
  const put = (next: typeof todos): void => set('unit', unit.id, { byShape: { ...unit.byShape, regions: { ...regions, todos: next } } })
  const change = (id: string, values: Partial<(typeof todos)[number]>): void => put(todos.map((one) => (one.id === id ? { ...one, ...values } : one)))
  const add = (): void => {
    const id = newId('todo')
    put([...todos, { id, text: '', kind: 'task' }])
    setMade((before) => ({ id, token: before.token + 1 }))
  }
  return (
    <div className="unit-todos" role="group" aria-label="할 일">
      {todos.map((todo) => (
        <div key={todo.id}>
          <button className={`todo-kind ${todo.kind}`} title="누르면 이야기와 할 일을 서로 바꿉니다" onClick={() => change(todo.id, { kind: todo.kind === 'story' ? 'task' : 'story' })}>{todo.kind === 'story' ? '이야기' : '할 일'}</button>
          <EditableText value={todo.text} placeholder="무엇을 하나요?" focusToken={made.id === todo.id ? made.token : 0} onCommit={(text) => change(todo.id, { text })} />
          <button className="cross" aria-label="할 일 빼기" onClick={() => put(todos.filter((one) => one.id !== todo.id))}>✕</button>
        </div>
      ))}
      <button className="unit-add" onClick={add}>+ 할 일</button>
    </div>
  )
}
