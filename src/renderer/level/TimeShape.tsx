import { useRef, useState } from 'react'
import { movePiece } from '../../shared/edit'
import { minutesText } from '../../shared/korean'
import { activeUnits, startsOf } from '../../shared/level'
import { itemsOf } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { toggled } from '../detail/fields'
import { usePlan } from '../plan/context'
import { Mark, PieceBox, PieceText } from '../plan/parts'
import { tickStep } from '../score/layout'
import { Grip } from '../ui/Grip'
import { useReorder } from '../ui/useReorder'
import { UnitMore } from './UnitCard'

/** 한 판의 시간: 구간을 끌어 옮기고, 오른쪽 끝을 끌어 길이를 바꾼다. 줄마다 무엇이 나오는지 켠다. */
export function TimeShape() {
  const { plan, edit, set, press, selected } = usePlan()
  const track = useRef<HTMLDivElement>(null)
  const [stretch, setStretch] = useState<{ id: string; minutes: number } | null>(null)
  // 끄는 동안에는 바뀔 길이로 다시 센다. 저장은 놓을 때 한 번이다.
  const shown = stretch ? { ...plan, level: { ...plan.level, units: plan.level.units.map((unit) => (unit.id === stretch.id ? { ...unit, minutes: stretch.minutes } : unit)) } } : plan
  const units = activeUnits(shown)
  const starts = startsOf(shown)
  const total = units.reduce((sum, unit) => sum + unit.minutes, 0)
  const percent = (minutes: number): string => `${(minutes / total) * 100}%`
  const at = (unit: Unit) => ({ left: percent(starts.get(unit.id) ?? 0), width: percent(unit.minutes) })
  const step = tickStep(total)
  const reorder = useReorder('segment', units.map((unit) => unit.id), (id, before) => edit((now) => movePiece(now, id, before), '순서 바꾸기'))

  // 끄는 동안 전체 길이가 바뀌어도 손에서 벗어나지 않게 저장된 길이로 센다.
  const saved = activeUnits(plan)
  const perPixel = (): number => saved.reduce((sum, unit) => sum + unit.minutes, 0) / (track.current?.clientWidth || 1)
  const open = units.find((unit) => unit.id === selected)
  const setPicks = (unit: Unit, change: number): void => {
    const picks = Math.max(0, Math.min(9, (unit.byShape.time?.picks ?? 0) + change))
    set('unit', unit.id, { byShape: { ...unit.byShape, time: { ...unit.byShape.time, picks } } }, `picks:${unit.id}`)
  }

  return (
    <div className="timeline">
      <div className="time-row"><span /><div className="ruler">{Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => index * step).map((minute) => <i key={minute} style={{ left: percent(minute) }}>{minutesText(minute)}</i>)}</div></div>
      <div className="time-row segments-row">
        <span>{plan.words.unit}</span>
        <div ref={track}>
          {units.map((unit) => {
            const { className, ...drag } = reorder(unit.id)
            return (
              <PieceBox key={unit.id} id={unit.id} className={`segment t${unit.tension} ${unit.boss ? 'big' : ''} ${className}`} style={at(unit)} {...drag}>
                <PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} />
                <small>{minutesText(unit.minutes)}</small>
                <Grip className="stretch" label={`${unit.name || plan.words.unit} 길이`} value={unit.minutes} text={minutesText(unit.minutes)} min={0.5} step={0.5}
                  valueAt={({ dx }) => Math.round(((saved.find((one) => one.id === unit.id)?.minutes ?? unit.minutes) + dx * perPixel()) * 2) / 2}
                  onHold={(minutes) => setStretch(minutes === null ? null : { id: unit.id, minutes })}
                  onPut={(minutes, isKey) => set('unit', unit.id, { minutes }, isKey ? `minutes:${unit.id}` : undefined)} />
              </PieceBox>
            )
          })}
        </div>
      </div>
      {open && (
        <div className="time-row">
          <span>{open.name || plan.words.unit}</span>
          <div><div className="segment-more" style={{ marginLeft: `min(${percent(starts.get(open.id) ?? 0)}, calc(100% - 330px))` }}><UnitMore unit={open} line /></div></div>
        </div>
      )}
      <div className="time-row">
        <span>선택 횟수</span>
        <div onClick={(event) => event.stopPropagation()}>
          {units.map((unit) => {
            const picks = unit.byShape.time?.picks ?? 0
            return (
              <div key={unit.id} className="picks" style={at(unit)}>
                {picks > 0 && <button aria-label={`${unit.name} 선택 횟수 줄이기`} title="누르면 한 번 줄임" onClick={() => setPicks(unit, -1)}>{Array.from({ length: picks }, (_, index) => <i key={index} />)}</button>}
                <button aria-label={`${unit.name} 선택 횟수 늘리기`} onClick={() => setPicks(unit, 1)}>+</button>
              </div>
            )
          })}
        </div>
      </div>
      {itemsOf(plan, 'foe').map((foe) => (
        <div className="time-row lane" key={foe.id}>
          <span data-flag={foe.id} onClick={(event) => { event.stopPropagation(); press(foe.id) }}><Mark piece={foe} size={17} />{foe.name || '이름 없음'}</span>
          <div onClick={(event) => event.stopPropagation()}>
            {units.map((unit) => {
              const on = unit.foes.includes(foe.id)
              return (
                <button key={unit.id} className={`lane-cell ${on ? 'on' : ''} ${foe.boss ? 'big' : ''}`} style={at(unit)} aria-pressed={on} aria-label={`${unit.name}에 ${foe.name}`} onClick={() => set('unit', unit.id, { foes: toggled(unit.foes, foe.id) })}>
                  {on && <i style={{ background: foe.color || 'var(--g2)', height: foe.boss ? 20 : 6 + unit.tension * 3 }} />}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
