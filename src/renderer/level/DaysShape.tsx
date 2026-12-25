import { useState } from 'react'
import { newId } from '../../shared/id'
import { activeUnits, moneyLeft, seasonIndex } from '../../shared/level'
import { active, activePieces, pieceName } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { ConfDot, PieceBox, PieceText } from '../plan/parts'
import { beginDrag, dropIdAt } from '../ui/drag'
import { EditableText } from '../ui/EditableText'

/** 하루와 계절: 위는 하루, 아래는 철. 막대는 번 돈과 쓴 돈. */
export function DaysShape() {
  const { plan, edit, set, add } = usePlan()
  const [drag, setDrag] = useState<{ id: string; over: string | null } | null>(null)
  const { seasons } = plan.level
  const units = activeUnits(plan)
  const left = moneyLeft(plan)
  const pieces = activePieces(plan)
  const most = Math.max(10, ...units.flatMap((unit) => [unit.byShape.days?.income ?? 0, unit.byShape.days?.spend ?? 0]))
  const putSeasons = (next: typeof seasons, label: string): void => edit((before) => ({ ...before, level: { ...before.level, seasons: next } }), label)

  const move = (unit: Unit) => (event: React.PointerEvent): void => beginDrag(event, {
    start: () => setDrag({ id: unit.id, over: null }),
    move: ({ x, y }) => setDrag({ id: unit.id, over: dropIdAt('season', x, y) }),
    cancel: () => setDrag(null),
    end: ({ x, y }) => {
      setDrag(null)
      const season = dropIdAt('season', x, y)
      if (!season || season === unit.byShape.days?.season) return
      set('unit', unit.id, { byShape: { ...unit.byShape, days: { income: 0, spend: 0, sky: '', ...unit.byShape.days, season } } })
    }
  })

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
      <section className="year" style={{ gridTemplateColumns: `repeat(${Math.max(1, seasons.length)}, minmax(210px, 1fr)) 34px` }}>
        {seasons.map((season, index) => {
          const here = units.filter((unit) => seasonIndex(plan, unit) === index)
          return (
            <div key={season.id} className={`season s${index % 4} ${drag?.over === season.id ? 'over' : ''}`} data-drop="season" data-drop-id={season.id}>
              <h3>
                <EditableText value={season.name} placeholder="계절 이름" onCommit={(name) => putSeasons(seasons.map((one) => (one.id === season.id ? { ...one, name } : one)), '계절 이름')} />
                {!here.length && seasons.length > 1 && <button className="cross" aria-label={`${season.name} 빼기`} onClick={(event) => { event.stopPropagation(); putSeasons(seasons.filter((one) => one.id !== season.id), '계절 빼기') }}>✕</button>}
              </h3>
              <div>
                {here.map((unit) => {
                  const money = unit.byShape.days
                  const gains = unit.gains.flatMap((id) => pieces.get(id) ?? [])
                  const rest = left.get(unit.id) ?? 0
                  return (
                    <PieceBox key={unit.id} id={unit.id} className={`day-unit ${drag?.id === unit.id ? 'dragged' : ''}`} onPointerDown={move(unit)}>
                      <b><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} /></b>
                      {money?.sky && <small>{money.sky}</small>}
                      {money && (money.income > 0 || money.spend > 0) && (
                        <>
                          <div className="money"><i className="in" style={{ width: `${(money.income / most) * 100}%` }} /><i className="out" style={{ width: `${(money.spend / most) * 100}%` }} /></div>
                          <p><span>+{money.income}</span><span className="bad-text">−{money.spend}</span><span className={rest < 0 ? 'bad-text' : 'dim-text'}>남은 돈 {rest}</span></p>
                        </>
                      )}
                      {gains.length > 0 && <p className="gold">{gains.map(pieceName).join(', ')} 해금</p>}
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
