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
import { beginDrag } from '../ui/drag'
import { useReorder } from '../ui/useReorder'

/** 한 판의 시간: 구간을 끌어 옮기고, 오른쪽 끝을 끌어 길이를 바꾼다. 줄마다 무엇이 나오는지 켠다. */
export function TimeShape() {
  const { plan, edit, set, press } = usePlan()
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
  const reorder = useReorder('segment', units.map((unit) => unit.id), (id, before) => edit((now) => movePiece(now, id, before), '차례 바꾸기'))

  const pull = (unit: Unit) => (event: React.PointerEvent): void => {
    const perPixel = total / (track.current?.clientWidth || 1)
    const next = (dx: number): number => Math.max(0.5, Math.round((unit.minutes + dx * perPixel) * 2) / 2)
    beginDrag(event, {
      move: ({ dx }) => setStretch({ id: unit.id, minutes: next(dx) }),
      cancel: () => setStretch(null),
      end: ({ dx }) => {
        setStretch(null)
        set('unit', unit.id, { minutes: next(dx) })
      }
    })
  }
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
                <i className="stretch" title="끌어서 길이 바꾸기" onPointerDown={pull(unit)} />
              </PieceBox>
            )
          })}
        </div>
      </div>
      <div className="time-row">
        <span>고르는 때</span>
        <div onClick={(event) => event.stopPropagation()}>
          {units.map((unit) => {
            const picks = unit.byShape.time?.picks ?? 0
            return (
              <div key={unit.id} className="picks" style={at(unit)}>
                {picks > 0 && <button aria-label={`${unit.name} 고르는 횟수 줄이기`} title="누르면 하나 줄어듦" onClick={() => setPicks(unit, -1)}>{Array.from({ length: picks }, (_, index) => <i key={index} />)}</button>}
                <button aria-label={`${unit.name} 고르는 횟수 늘리기`} onClick={() => setPicks(unit, 1)}>+</button>
              </div>
            )
          })}
        </div>
      </div>
      {itemsOf(plan, 'foe').map((foe) => (
        <div className="time-row lane" key={foe.id}>
          <span onClick={(event) => { event.stopPropagation(); press(foe.id) }}><Mark piece={foe} size={17} />{foe.name || '이름 없음'}</span>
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
