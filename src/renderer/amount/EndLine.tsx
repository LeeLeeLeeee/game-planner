import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { activeUnits } from '../../shared/level'
import { josa } from '../../shared/korean'
import { betweenText, daysBetween, daysLeft, dueDate, endDate, endRange, lateDays, spanText } from '../../shared/make'
import type { Plan } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { beginDrag } from '../ui/drag'

const addDays = (date: Date, days: number): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
const fileDate = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dayText = (date: Date): string => `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`

/** 끝나는 때의 폭과 끝내려는 날을 한 줄에. `shown`은 끄는 동안의 기획이다. */
export function EndLine({ shown, onHold }: { shown: Plan; onHold: (plan: Plan | null) => void }) {
  const { plan, today, edit } = usePlan()
  const line = useRef<HTMLDivElement>(null)
  /** 끄는 동안 눈금이 따라 움직이지 않게 잡아 둔 길이. */
  const [frozen, setFrozen] = useState<number | null>(null)
  const range = endRange(shown, today)
  const due = dueDate(shown)
  const saved = endRange(plan, today)
  const full = Math.max(30, daysBetween(today, saved.to), plan.make.due ? daysBetween(today, dueDate(plan) ?? today) : 0) * 1.12
  const span = frozen ?? full
  const at = (date: Date): string => `${Math.max(0, Math.min(100, (daysBetween(today, date) / span) * 100))}%`
  const change = daysBetween(endDate(plan, today), endDate(shown, today))
  const withMake = (values: Partial<Plan['make']>): Plan => ({ ...plan, make: { ...plan.make, ...values } })

  const drag = (event: ReactPointerEvent, valueAt: (x: number) => Partial<Plan['make']>, label: string): void => beginDrag(event, {
    start: () => setFrozen(full),
    move: ({ x }) => onHold(withMake(valueAt(x))),
    cancel: () => { setFrozen(null); onHold(null) },
    end: ({ x }) => {
      const next = withMake(valueAt(x))
      setFrozen(null)
      onHold(null)
      edit(() => next, label)
    }
  })
  const dueAt = (x: number): Partial<Plan['make']> => {
    const box = line.current?.getBoundingClientRect()
    if (!box) return {}
    return { due: fileDate(addDays(today, Math.round(Math.max(0, Math.min(1, (x - box.left) / box.width)) * full))) }
  }
  const stepDue = (event: KeyboardEvent): void => {
    const step = event.key === 'ArrowLeft' ? -7 : event.key === 'ArrowRight' ? 7 : 0
    if (!step || !due) return
    event.preventDefault()
    edit(() => withMake({ due: fileDate(addDays(due, step)) }), '끝내려는 날', 'due')
  }

  if (!activeUnits(plan).length) {
    return (
      <section className="end-line empty" aria-label="끝나는 때" onClick={(event) => event.stopPropagation()}>
        <h2>레벨에 {josa(plan.words.unit, '을', '를')} 적으면 끝나는 때를 짐작합니다</h2>
      </section>
    )
  }
  const late = lateDays(shown, today)
  return (
    <section className="end-line" aria-label="끝나는 때" onClick={(event) => event.stopPropagation()}>
      <div className="end-say">
        <small>이대로면</small>
        <h2 className={late ? 'bad-text' : ''}>{betweenText(range)}</h2>
        <p role="status">{change === 0 ? <Verdict plan={shown} today={today} /> : <b className={change < 0 ? 'sooner' : 'later'}>{spanText(Math.abs(change))} {change < 0 ? '당겨짐' : '늦어짐'}</b>}</p>
      </div>
      <div className="end-track">
        <div className="end-bar" ref={line}>
          <i className="end-sure" style={{ width: at(range.from) }} />
          <i className={`end-band ${late ? 'late' : ''}`} style={{ left: at(range.from), width: `calc(${at(range.to)} - ${at(range.from)})` }} />
          {change !== 0 && <i className="end-was" style={{ left: at(saved.from), width: `calc(${at(saved.to)} - ${at(saved.from)})` }} />}
          {months(today, span).map(({ day, label }) => <small key={day} className="end-month" style={{ left: `${(day / span) * 100}%` }}>{label}</small>)}
          {due && (
            <button className="end-due" style={{ left: at(due) }} role="slider" aria-label="끝내려는 날" aria-valuenow={daysBetween(today, due)} aria-valuemin={0} aria-valuetext={dayText(due)} onKeyDown={stepDue} onPointerDown={(event) => drag(event, dueAt, '끝내려는 날')}>
              <span>끝내려는 날 {due.getMonth() + 1}월 {due.getDate()}일</span>
            </button>
          )}
        </div>
      </div>
      <div className="end-set">
        <label>끝내려는 날<input type="date" value={plan.make.due ?? ''} onChange={(event) => { const { value } = event.target; edit(() => withMake({ due: value || null }), '끝내려는 날', 'due') }} /></label>
        <WeekDays shown={shown} onHold={onHold} withMake={withMake} />
        <span className="spec">일할 날 {Math.ceil(daysLeft(shown))}일쯤</span>
      </div>
    </section>
  )
}

function Verdict({ plan, today }: { plan: Plan; today: Date }) {
  const due = dueDate(plan)
  const late = lateDays(plan, today)
  const guesses = plan.make.amounts.filter((amount) => !amount.recorded).length
  const basis = guesses === plan.make.amounts.length ? '모두 짐작한 날수로 셈' : guesses ? `${plan.make.amounts.length}가지 가운데 ${plan.make.amounts.length - guesses}가지는 만든 기록으로 셈` : '만든 기록으로 셈'
  if (!due) return <>{basis}</>
  if (late) return <><b className="bad-text">끝내려는 날보다 {spanText(late)}쯤 늦음</b>, {basis}</>
  return <>{endRange(plan, today).to > due ? '끝내려는 날에 빠듯함' : '끝내려는 날 안에 끝남'}, {basis}</>
}

/** 한 주에 만드는 날. 칸을 누르거나 끈다. */
function WeekDays({ shown, onHold, withMake }: { shown: Plan; onHold: (plan: Plan | null) => void; withMake: (values: Partial<Plan['make']>) => Plan }) {
  const { plan, edit } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  const { daysPerWeek } = shown.make
  const at = (x: number): number => {
    const rect = box.current?.getBoundingClientRect()
    return rect ? Math.max(1, Math.min(7, Math.ceil(((x - rect.left) / rect.width) * 7))) : plan.make.daysPerWeek
  }
  const put = (days: number, group?: string): void => {
    onHold(null)
    if (days !== plan.make.daysPerWeek) edit(() => withMake({ daysPerWeek: days }), '한 주에 만드는 날', group)
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = event.key === 'ArrowLeft' ? -0.5 : event.key === 'ArrowRight' ? 0.5 : 0
    if (!step) return
    event.preventDefault()
    put(Math.max(0.5, Math.min(7, plan.make.daysPerWeek + step)), 'daysPerWeek')
  }
  return (
    <div className="week">
      <span>한 주에</span>
      <div ref={box} className="week-days" role="slider" tabIndex={0} aria-label="한 주에 만드는 날" aria-valuenow={daysPerWeek} aria-valuemin={0.5} aria-valuemax={7} aria-valuetext={`${daysPerWeek}일`} onKeyDown={onKeyDown}
        onClick={(event) => put(at(event.clientX))}
        onPointerDown={(event) => beginDrag(event, { move: ({ x }) => onHold(withMake({ daysPerWeek: at(x) })), cancel: () => onHold(null), end: ({ x }) => put(at(x)) })}>
        {[0, 1, 2, 3, 4, 5, 6].map((day) => <i key={day}><u style={{ width: `${Math.max(0, Math.min(1, daysPerWeek - day)) * 100}%` }} /></i>)}
      </div>
      <b>{daysPerWeek}일</b>
    </div>
  )
}

/** 눈금에 적을 달. 많으면 몇 달씩 건너뛴다. */
function months(today: Date, span: number): { day: number; label: string }[] {
  const step = Math.max(1, Math.ceil(span / 30 / 9))
  const found: { day: number; label: string }[] = []
  for (let i = 1; ; i += step) {
    const date = new Date(today.getFullYear(), today.getMonth() + i, 1)
    const day = daysBetween(today, date)
    if (day > span * 0.97) return found
    const isNewYear = !found.length || date.getFullYear() !== new Date(today.getFullYear(), today.getMonth() + i - step, 1).getFullYear()
    found.push({ day, label: `${isNewYear ? `${date.getFullYear()}년 ` : ''}${date.getMonth() + 1}월` })
  }
}
