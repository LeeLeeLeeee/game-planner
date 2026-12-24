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
      <header className="zone-head"><ZoneLink to="amount">만들 양</ZoneLink><Popover className="make-menu" buttonClass="text-button" label="고치기">{() => <MakeEditor />}</Popover></header>
      {activeUnits(plan).length
        ? <><b className={late ? 'bad-text' : ''}>{aboutWhen(end)}</b><small>이대로 만들면 끝나는 때 <em>짐작</em></small></>
        : <small>레벨을 적으면 끝나는 때를 짐작합니다</small>}
      <div className="bars">
        {amounts.map((amount) => {
          const count = countOf(plan, amount)
          return <span key={amount.id} title={`${amount.name} ${count}개, 만든 것 ${amount.done}개`}><i style={{ height: 4 + (count / most) * 46 }}><u style={{ height: `${count ? Math.min(1, amount.done / count) * 100 : 0}%` }} /></i><em>{count}</em><small>{amount.name}</small></span>
        })}
      </div>
    </section>
  )
}

function MakeEditor() {
  const { plan, edit, add, set } = usePlan()
  const { make } = plan
  const put = (values: Partial<Plan['make']>, group?: string): void => edit((before) => ({ ...before, make: { ...before.make, ...values } }), '만들 양', group)
  const putAmount = (id: string, values: Partial<Amount>): void => put({ amounts: make.amounts.map((amount) => (amount.id === id ? { ...amount, ...values } : amount)) }, `amount:${id}`)
  const number = (value: number, label: string, onChange: (value: number) => void, step = 1) => (
    <input type="number" min={0} step={step} value={value} aria-label={label} onChange={(event) => {
      const next = event.target.valueAsNumber
      if (next >= 0) onChange(next)
    }} />
  )
  return (
    <>
      <h3>만들 양</h3>
      <p className="dim-text">남은 일 {Math.ceil(daysLeft(plan))}일어치. 하나 만드는 날수는 모두 짐작입니다.</p>
      <table>
        <thead><tr><th /><th>개수</th><th>만든 것</th><th>하나에 며칠</th></tr></thead>
        <tbody>
          {make.amounts.map((amount) => (
            <tr key={amount.id}>
              <th>{amount.name}</th>
              <td>{amount.counts && amount.count === null ? `${countOf(plan, amount)} (판에서 셈)` : number(countOf(plan, amount), `${amount.name} 개수`, (count) => putAmount(amount.id, { count }))}</td>
              <td>{number(amount.done, `${amount.name} 만든 것`, (done) => putAmount(amount.id, { done }))}</td>
              <td>{number(amount.daysEach, `${amount.name} 하나에 며칠`, (daysEach) => putAmount(amount.id, { daysEach, recorded: false, said: true }), 0.5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>따로 만들 일</h3>
      {active(make.work).map((work) => (
        <div className="work-row" key={work.id}>
          <PieceText kind="work" piece={work} field="name" placeholder="무엇을 만드나" />
          {number(work.days, `${work.name} 걸리는 날`, (days) => set('work', work.id, { days }, `days:${work.id}`), 0.5)}일
          <select value={work.when} aria-label={`${work.name} 언제`} onChange={(event) => {
            const { value } = event.target
            if (value === 'now' || value === 'next' || value === 'never') set('work', work.id, { when: value })
          }}>
            <option value="now">이번</option><option value="next">다음 게임</option><option value="never">버림</option>
          </select>
          <button className="cross" aria-label={`${work.name} 빼기`} onClick={() => set('work', work.id, { out: true })}>✕</button>
        </div>
      ))}
      <button className="btn sm" onClick={() => add('work')}>만들 일 더하기</button>
      <NumberField label="한 주에 만드는 날" unit="일" value={make.daysPerWeek} min={0.5} max={7} step={0.5} onChange={(daysPerWeek) => put({ daysPerWeek }, 'daysPerWeek')} />
      <label className="field"><span className="field-name">끝내려는 날</span><input type="date" value={make.due ?? ''} onChange={(event) => put({ due: event.target.value || null }, 'due')} /></label>
    </>
  )
}
