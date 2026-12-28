import { useRef, useState, type KeyboardEvent } from 'react'
import { newId } from '../../shared/id'
import { firstGains, activeUnits, moneyLeft, seasonalItems, seasonIndex } from '../../shared/level'
import { active, activePieces, pieceName } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { itemSeasonLabel } from '../../shared/planText'
import { removeSeason } from '../../shared/shapes'
import { usePlan } from '../plan/context'
import { ConfDot, Mark, PieceBox, PieceText } from '../plan/parts'
import { DoneNum, Num } from '../amount/Num'
import { beginDrag, dropIdAt } from '../ui/drag'
import { EditableText } from '../ui/EditableText'
import { Grip } from '../ui/Grip'
import { UnitMore } from './UnitCard'

/** 하루와 계절: 위는 하루, 아래는 철. 막대는 번 돈과 쓴 돈. */
export function DaysShape() {
  const { plan, edit, set, add, selected } = usePlan()
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null)
  const { seasons, startingMoney } = plan.level
  const units = activeUnits(plan)
  const items = seasonalItems(plan)
  const empty = plan.genres.includes('farming') ? '심을 것 없음' : '쓸 것 없음'
  const left = moneyLeft(plan)
  // 잔액은 카드 목록과 달리 철의 순서대로 들어 있다.
  const shortId = [...left].find(([, balance]) => balance < 0)?.[0]
  const short = units.find((unit) => unit.id === shortId)
  const firstShort = short ? seasonIndex(plan, short) : -1
  const pieces = activePieces(plan)
  const gainsOf = firstGains(plan)
  const amounts = units.flatMap((unit) => [unit.byShape.days?.income ?? 0, unit.byShape.days?.spend ?? 0])
  const showMoney = !!startingMoney || amounts.some(Boolean)
  const most = Math.max(10, ...amounts)
  const putSeasons = (next: typeof seasons, label: string): void => edit((before) => ({ ...before, level: { ...before.level, seasons: next } }), label)

  const move = (unit: Unit) => (event: React.PointerEvent): void => beginDrag(event, {
    start: () => setDrag({ id: unit.id, over: null }),
    move: ({ x, y }) => setDrag({ id: unit.id, over: dropIdAt('season', x, y) }),
    cancel: () => setDrag(null),
    end: ({ x, y }) => {
      setDrag(null)
      const season = dropIdAt('season', x, y)
      if (season) putSeason(unit, season)
    }
  })
  const putSeason = (unit: Unit, season: string): void => {
    if (season === unit.byShape.days?.season) return
    set('unit', unit.id, { byShape: { ...unit.byShape, days: { income: 0, spend: 0, sky: '', ...unit.byShape.days, season } } })
  }
  const step = (unit: Unit) => (event: KeyboardEvent): void => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    const next = by ? seasons[seasonIndex(plan, unit) + by] : undefined
    if (!next) return
    event.preventDefault()
    putSeason(unit, next.id)
    // 다른 계절의 칸에 새로 그려지므로 커서를 따라 옮긴다.
    setTimeout(() => document.querySelector<HTMLElement>(`.days [data-piece="${CSS.escape(unit.id)}"]`)?.focus())
  }

  return (
    <div className="days">
      <section className="one-day">
        {active(plan.level.day).map((part, index) => (
          <PieceBox key={part.id} id={part.id} className={`day-part d${index % 4}`}>
            <b><PieceText kind="day" piece={part} field="name" placeholder="시간대" /></b>
            <p><PieceText kind="day" piece={part} field="line" placeholder="이때 무엇을 하나요?" /></p>
          </PieceBox>
        ))}
        <button className="plus" aria-label="시간대 추가" title="시간대 추가" onClick={(event) => { event.stopPropagation(); add('day') }}>+</button>
      </section>
      {showMoney && (
        <div className="starting-money">
          <label>시작 자금 <DoneNum value={startingMoney ?? 0} label="시작 자금" emptyAsZero
            onChange={(value) => edit((before) => ({ ...before, level: { ...before.level, startingMoney: value || undefined } }), '시작 자금')} /></label>
          {firstShort >= 0 && <span className="bad-text">{seasons[firstShort]?.name || `${firstShort + 1}번째 철`}부터 돈이 모자랍니다</span>}
        </div>
      )}
      <section className="year" style={{ gridTemplateColumns: `repeat(${Math.max(1, seasons.length)}, minmax(210px, 1fr)) 34px` }}>
        {seasons.map((season, index) => {
          const picked = items.filter((item) => item.seasonIds?.includes(season.id))
          const here = units.filter((unit) => seasonIndex(plan, unit) === index)
          return (
            <div key={season.id} className={`season s${index % 4} ${drag?.over === season.id ? 'over' : ''}`} data-drop="season" data-drop-id={season.id}>
              <h3>
                <EditableText value={season.name} placeholder="계절 이름" onCommit={(name) => putSeasons(seasons.map((one) => (one.id === season.id ? { ...one, name } : one)), '계절 이름')} />
                {!here.length && seasons.length > 1 && <button className="cross" aria-label={`${season.name} 빼기`} onClick={(event) => { event.stopPropagation(); edit((before) => removeSeason(before, season.id), '계절 빼기') }}>✕</button>}
              </h3>
              {items.length > 0 && (
                <section className="season-items">
                  <small className={picked.length ? '' : 'dim-text'}>{picked.length ? itemSeasonLabel(plan) : empty}</small>
                  {picked.map((item) => <span key={item.id}><Mark piece={item} size={16} />{item.name || '이름 없음'}</span>)}
                </section>
              )}
              <div>
                {here.map((unit) => {
                  const money = unit.byShape.days
                  const gains = gainsOf(unit).flatMap((id) => pieces.get(id) ?? [])
                  const rest = left.get(unit.id) ?? 0
                  return (
                    <PieceBox key={unit.id} id={unit.id} className={`day-unit ${drag?.id === unit.id ? 'dragged' : ''}`} title="다른 계절로 끌거나 ← → 키로 옮기기" data-drop="unit" data-drop-id={unit.id} onPointerDown={move(unit)} onKeyDown={step(unit)}>
                      <b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} /></b>
                      {money?.sky && unit.id !== selected && <small>{money.sky}</small>}
                      {money && unit.id === selected && <Money unit={unit} money={money} most={most} rest={rest} />}
                      {money && unit.id !== selected && (money.income > 0 || money.spend > 0) && (
                        <>
                          <div className="money"><i className="in" style={{ width: `${(money.income / most) * 100}%` }} /><i className="out" style={{ width: `${(money.spend / most) * 100}%` }} /></div>
                          <p><span>+{money.income}</span><span className="bad-text">−{money.spend}</span><span className={rest < 0 ? 'bad-text' : 'dim-text'}>남은 돈 {rest}</span></p>
                        </>
                      )}
                      {gains.length > 0 && <p className="gold">{gains.map(pieceName).join(', ')} 해금</p>}
                      {unit.id === selected && <UnitMore unit={unit} line />}
                    </PieceBox>
                  )
                })}
              </div>
            </div>
          )
        })}
        <button className="plus" aria-label="계절 추가" title="계절 추가" onClick={(event) => { event.stopPropagation(); putSeasons([...seasons, { id: newId('season'), name: '' }], '계절 추가') }}>+</button>
      </section>
    </div>
  )
}

type Days = NonNullable<Unit['byShape']['days']>

/** 고른 단위의 번 돈과 쓴 돈. 막대 끝을 끌고, 수를 누르면 그대로 적는다. */
function Money({ unit, money, most, rest }: { unit: Unit; money: Days; most: number; rest: number }) {
  const { set } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<Partial<Days>>({})
  const shown = { ...money, ...held }
  // 큰돈은 큰 단위로 끌린다: 가장 큰 막대가 40이면 1씩, 4000이면 100씩.
  const unitOfMoney = 10 ** Math.max(0, Math.floor(Math.log10(most)) - 1)
  const put = (values: Partial<Days>, group?: string): void => set('unit', unit.id, { byShape: { ...unit.byShape, days: { ...money, ...values } } }, group)
  const bar = (field: 'income' | 'spend', label: string, look: string) => {
    const width = `${Math.min(100, (shown[field] / most) * 100)}%`
    return (
      <div>
        <i className={look} style={{ width }} />
        <Grip label={label} value={shown[field]} text={String(shown[field])} step={unitOfMoney} style={{ left: width }}
          valueAt={({ dx }) => Math.round((money[field] + (dx * most) / (box.current?.clientWidth || 1)) / unitOfMoney) * unitOfMoney}
          onHold={(value) => setHeld(value === null ? {} : { [field]: value })}
          onPut={(value, isKey) => put({ [field]: value }, isKey ? `${field}:${unit.id}` : undefined)} />
      </div>
    )
  }
  return (
    <div onClick={(event) => event.stopPropagation()}>
      <div className="money" ref={box}>{bar('income', '번 돈', 'in')}{bar('spend', '쓴 돈', 'out')}</div>
      <p>
        <span>번 돈 <Num value={shown.income} label="번 돈 적기" onChange={(income) => put({ income }, `income:${unit.id}`)} /></span>
        <span className="bad-text">쓴 돈 <Num value={shown.spend} label="쓴 돈 적기" onChange={(spend) => put({ spend }, `spend:${unit.id}`)} /></span>
        <span className={rest < 0 ? 'bad-text' : 'dim-text'}>남은 돈 {rest}</span>
      </p>
    </div>
  )
}
