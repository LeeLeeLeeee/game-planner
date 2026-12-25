import { activeUnits } from '../../shared/level'
import { aboutWhen, countOf, daysLeft, endDate } from '../../shared/make'
import { active } from '../../shared/pieces'
import type { Amount, Plan } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { PieceText, ZoneLink } from '../plan/parts'
import { NumberField } from '../detail/fields'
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
          return <span key={amount.id} title={`${amount.name} ${count}개, 완료 ${amount.done}개`}><i style={{ height: 4 + (count / most) * 46 }}><u style={{ height: `${count ? Math.min(1, amount.done / count) * 100 : 0}%` }} /></i><em>{count}</em><small>{amount.name}</small></span>
        })}
      </div>
    </section>
  )
}

function MakeEditor() {
  const { plan, edit, add, set } = usePlan()
  const { make } = plan
  const put = (values: Partial<Plan['make']>, group?: string): void => edit((before) => ({ ...before, make: { ...before.make, ...values } }), '제작 분량', group)
  const putAmount = (id: string, values: Partial<Amount>): void => put({ amounts: make.amounts.map((amount) => (amount.id === id ? { ...amount, ...values } : amount)) }, `amount:${id}`)
  const number = (value: number, label: string, onChange: (value: number) => void, step = 1) => (
    <input type="number" min={0} step={step} value={value} aria-label={label} onChange={(event) => {
      const next = event.target.valueAsNumber
      if (next >= 0) onChange(next)
    }} />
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
              <td>{number(amount.done, `${amount.name} 완료 개수`, (done) => putAmount(amount.id, { done }))}</td>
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
          <select value={work.when} aria-label={`${work.name} 제작 시기`} onChange={(event) => {
            const { value } = event.target
            if (value === 'now' || value === 'next' || value === 'never') set('work', work.id, { when: value })
          }}>
            <option value="now">이번 게임</option><option value="next">다음 게임</option><option value="never">만들지 않음</option>
          </select>
          <button className="cross" aria-label={`${work.name} 빼기`} onClick={() => set('work', work.id, { out: true })}>✕</button>
        </div>
      ))}
      <button className="btn sm" onClick={() => add('work')}>작업 추가</button>
      <NumberField label="주당 작업일" unit="일" value={make.daysPerWeek} min={0.5} max={7} step={0.5} onChange={(daysPerWeek) => put({ daysPerWeek }, 'daysPerWeek')} />
      <label className="field"><span className="field-name">목표일</span><input type="date" value={make.due ?? ''} onChange={(event) => put({ due: event.target.value || null }, 'due')} /></label>
    </>
  )
}
