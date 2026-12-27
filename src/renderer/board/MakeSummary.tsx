import { useState } from 'react'
import { activeUnits } from '../../shared/level'
import { aboutWhen, countOf, daysLeft, doneCount, endDate, updateAmount } from '../../shared/make'
import { active } from '../../shared/pieces'
import type { Amount, Plan } from '../../shared/plan'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { PieceText, ZoneLink } from '../plan/parts'
import { DoneNum, Num } from '../amount/Num'
import { WeekDays } from '../amount/EndLine'
import { ChoiceChips } from '../detail/pickers'
import { Popover } from '../ui/Popover'

/** 만들 양: 개수와 짐작 날수로 센 간단한 것. */
export function MakeSummary() {
  const { plan, today } = usePlan()
  const { amounts, due } = plan.make
  const end = endDate(plan, today)
  const late = due !== null && end > new Date(`${due}T23:59`)
  const most = Math.max(1, ...amounts.map((amount) => countOf(plan, amount)))
  return (
    <section className="make" onClick={(event) => event.stopPropagation()}>
      <header className="zone-head"><ZoneLink to="amount">제작 분량</ZoneLink><Popover className="make-menu" buttonClass="text-button" label="수정">{() => <MakeEditor />}</Popover></header>
      {activeUnits(plan).length
        ? <><b className={late ? 'bad-text' : ''}>{aboutWhen(end)}</b><small><em>예상</em> 완료일</small></>
        : <small>레벨을 추가하면 예상 완료일이 표시됩니다.</small>}
      <div className="bars">
        {amounts.map((amount) => {
          const count = countOf(plan, amount)
          const done = doneCount(plan, amount)
          return <span key={amount.id} title={`${amount.name} ${count}개, 완료 ${done}개`}><i style={{ height: 4 + (count / most) * 46 }}><u style={{ height: `${count ? done / count * 100 : 0}%` }} /></i><em>{count}</em><small>{amount.name}</small></span>
        })}
      </div>
    </section>
  )
}

const WHENS = [{ value: 'now', label: '이번 게임' }, { value: 'next', label: '다음 게임' }, { value: 'never', label: '만들지 않음' }] as const

function MakeEditor() {
  const { plan, edit, add, set } = usePlan()
  const { make } = plan
  const { view } = useGame()
  /** 주당 작업일을 끄는 동안의 기획. */
  const [held, setHeld] = useState<Plan | null>(null)
  const put = (values: Partial<Plan['make']>, group?: string): void => edit((before) => ({ ...before, make: { ...before.make, ...values } }), '제작 분량', group)
  const putAmount = (id: string, values: Partial<Amount>): void => edit((before) => updateAmount(before, id, values, view), '제작 분량', `amount:${id}`)
  const number = (value: number, label: string, onChange: (value: number) => void, step = 1) => (
    <Num value={value} label={label} step={step} onChange={onChange} />
  )
  return (
    <>
      <h3>제작 분량</h3>
      <p className="dim-text">남은 작업은 {Math.ceil(daysLeft(plan))}일 분량입니다. 개당 작업일은 모두 예상치입니다.</p>
      <table>
        <thead><tr><th /><th>개수</th><th>완료</th><th>개당 작업일</th></tr></thead>
        <tbody>
          {make.amounts.map((amount) => (
            <tr key={amount.id}>
              <th>{amount.name}</th>
              <td>{amount.counts && amount.count === null ? `${countOf(plan, amount)} (자동 집계)` : number(countOf(plan, amount), `${amount.name} 개수`, (count) => putAmount(amount.id, { count }))}</td>
              <td><DoneNum value={doneCount(plan, amount)} label={`${amount.name} 완료 개수`} onChange={(done) => putAmount(amount.id, { done })} /></td>
              <td>{number(amount.daysEach, `${amount.name} 개당 작업일`, (daysEach) => putAmount(amount.id, { daysEach, recorded: false, said: true }), 0.5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>추가 작업</h3>
      {active(make.work).map((work) => (
        <div className="work-row" key={work.id}>
          <PieceText kind="work" piece={work} field="name" placeholder="무엇을 만드나요?" />
          {number(work.days, `${work.name} 작업일`, (days) => set('work', work.id, { days }, `days:${work.id}`), 0.5)}일
          <button className="cross" aria-label={`${work.name} 빼기`} onClick={() => set('work', work.id, { out: true })}>✕</button>
          <ChoiceChips label={`${work.name} 제작 시기`} options={WHENS} value={work.when} onPick={(when) => set('work', work.id, { when })} />
        </div>
      ))}
      <button className="btn sm" onClick={() => add('work')}>작업 추가</button>
      <WeekDays shown={held ?? plan} onHold={setHeld} withMake={(values) => ({ ...plan, make: { ...make, ...values } })} />
      <label className="field"><span className="field-name">목표일</span><input type="date" value={make.due ?? ''} onChange={(event) => put({ due: event.target.value || null }, 'due')} /></label>
    </>
  )
}
