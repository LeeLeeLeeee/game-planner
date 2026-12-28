import { useLayoutEffect, useRef, useState } from 'react'
import { mainGenre, tensionLabel } from '../../shared/genres'
import { minutesText } from '../../shared/korean'
import { firstGains, playOrder } from '../../shared/level'
import { active, activePieces, pieceName } from '../../shared/pieces'
import type { Scene, Shape, Unit } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { Glyph } from '../art/Glyph'
import { Mark, PieceText } from '../plan/parts'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { UnitMinutes } from './UnitMinutes'
import { beginDrag } from '../ui/drag'
import { Grip } from '../ui/Grip'
import { columnsOf, hardRuns, tensionAt, tensionY, tickStep, type CurveBox } from './layout'

/** 곡선 아래에 나오는 것과 이름이 서는 자리. 낮은 판에서는 이름을 한 줄로 줄인다. */
const FOOT = 88
const LOW_FOOT = 62
/** 고르게 나눈 칸에서 시간 한 눈금을 바꾸는 거리(px). */
const MINUTE_PX = 8

/** 긴장 곡선. 점을 위아래로 끌고, 이야기, 나오는 것, 얻는 것이 같은 자리에 선다. 판과 레벨 화면이 함께 쓴다. */
export function ScoreCurve({ shape, lit }: { shape: Shape; lit?: ReadonlySet<string> | null }) {
  const { plan, next, addUnit } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { order, stuck } = playOrder(plan, shape)
  const isEmpty = !order.length && !stuck.length
  return (
    <div className={`score ${size.height < 196 ? 'low' : ''}`} ref={box}>
      {isEmpty && (
        <div className="score-empty">
          <p><b>아직 레벨이 없습니다.</b> {mainGenre(plan).questions[0]}</p>
          <button className={`btn ${next?.screen === 'level' ? 'asked' : ''}`} onClick={(event) => { event.stopPropagation(); addUnit(null) }}>첫 {plan.words.unit} 추가하기</button>
          <AiButton target={{ do: 'add', kind: 'unit', after: null, shape }} name={plan.words.unit} label="후보 3개 보기" />
        </div>
      )}
      {!isEmpty && size.width > 0 && <Curve {...size} shape={shape} order={order} stuck={stuck} lit={lit ?? null} />}
    </div>
  )
}

function Curve({ width, height, shape, order, stuck, lit }: { width: number; height: number; shape: Shape; order: Unit[]; stuck: Unit[]; lit: ReadonlySet<string> | null }) {
  const { plan, set, near, press, selected, select } = usePlan()
  const [drag, setDrag] = useState<{ id: string; tension: number } | null>(null)
  /** 끄는 동안만 보일 시간과, 손이 옮겨 간 거리. */
  const [stretch, setStretch] = useState<{ id: string; minutes: number; dx: number } | null>(null)
  const area = useRef<SVGSVGElement>(null)

  const saved = [...order, ...stuck]
  const all = stretch ? saved.map((unit) => (unit.id === stretch.id ? { ...unit, minutes: stretch.minutes } : unit)) : saved
  const byTime = shape === 'time'
  const scenes = plan.folded.includes('story') ? [] : active(plan.story.scenes).filter((scene) => all.some((unit) => unit.id === scene.unit))
  const rows = Math.max(0, ...all.map((unit) => scenes.filter((scene) => scene.unit === unit.id).length))
  const box: CurveBox = { left: width < 900 ? 74 : 104, right: width - 12, top: 26 + rows * 20, bottom: height - (height < 196 ? LOW_FOOT : FOOT) }
  const columns = columnsOf(all.map((unit) => unit.id), box, byTime ? all.map((unit) => unit.minutes) : undefined)
  const tensionOf = (unit: Unit): number => (drag?.id === unit.id ? drag.tension : unit.tension)
  const middle = (index: number): number => columns[index].x + columns[index].width / 2
  const hard = hardRuns(order.map(tensionOf))
  const points = order.map((unit, index) => `${middle(index)},${tensionY(tensionOf(unit), box)}`)
  const total = all.reduce((sum, unit) => sum + unit.minutes, 0)
  const step = tickStep(total)
  const minuteStep = byTime ? 0.5 : 5
  /** 시간에 맞춰 나눈 칸은 눈금대로, 고르게 나눈 칸은 MINUTE_PX마다 한 눈금씩 바뀐다. */
  const minutesAt = (unit: Unit, dx: number): number => {
    const perPixel = byTime ? saved.reduce((sum, one) => sum + one.minutes, 0) / (box.right - box.left) : minuteStep / MINUTE_PX
    return Math.max(minuteStep, Math.round((unit.minutes + dx * perPixel) / minuteStep) * minuteStep)
  }
  const pieces = activePieces(plan)
  const gainsOf = firstGains(plan)
  const seen = new Set<string>()

  const dragPoint = (unit: Unit) => (event: React.PointerEvent): void => {
    const read = (y: number): number => tensionAt(y - (area.current?.getBoundingClientRect().top ?? 0), box)
    beginDrag(event, {
      start: () => select(unit.id),
      move: ({ y }) => setDrag({ id: unit.id, tension: read(y) }),
      cancel: () => setDrag(null),
      end: ({ y }) => {
        setDrag(null)
        const tension = read(y)
        if (tension !== unit.tension) set('unit', unit.id, { tension })
      }
    })
  }
  const pick = (id: string) => (event: React.MouseEvent): void => {
    event.stopPropagation()
    press(id)
  }

  return (
    <>
      <svg ref={area} width={width} height={height}>
        {[1, 2, 3, 4, 5].map((level) => (
          <g key={level}>
            <line className="level-line" x1={box.left} x2={box.right} y1={tensionY(level, box)} y2={tensionY(level, box)} />
            {(box.bottom - box.top > 74 || level % 2 === 1) && <text className="level-name" x={box.left - 12} y={tensionY(level, box) + 4} textAnchor="end">{tensionLabel(plan, level)}</text>}
          </g>
        ))}
        {all.map((unit, index) => (
          <rect key={unit.id} className={`column ${near(unit.id)} ${hard.has(index) ? 'hard' : ''} ${index % 2 ? 'odd' : ''}`} x={columns[index].x + 1} y={0} width={Math.max(2, columns[index].width - 2)} height={height} rx={5} onClick={pick(unit.id)} />
        ))}
        {stretch && !byTime && saved.map((unit, index) => (unit.id === stretch.id ? <rect key={unit.id} className="column stretching" x={columns[index].x} y={0} width={Math.max(8, columns[index].width + stretch.dx)} height={height} /> : null))}
        {points.length > 1 && (
          <>
            <path className="tension-fill" d={`M${middle(0)},${box.bottom} L${points.join(' L')} L${middle(points.length - 1)},${box.bottom}z`} />
            <polyline className="tension-line" points={points.join(' ')} />
          </>
        )}
        {all.map((unit, index) => (
          <g key={unit.id} className={`point ${near(unit.id)} ${index >= order.length ? 'stuck' : ''} ${lit && !lit.has(unit.id) ? 'off' : ''}`} data-point={unit.id} onPointerDown={dragPoint(unit)} onClick={pick(unit.id)}>
            <title>{`${unit.name || '이름 없음'}: ${tensionLabel(plan, tensionOf(unit))}. 위아래로 끌어 조절`}</title>
            <circle className="grab" cx={middle(index)} cy={tensionY(tensionOf(unit), box)} r={18} />
            <circle cx={middle(index)} cy={tensionY(tensionOf(unit), box)} r={unit.id === selected ? 8 : 5.5} />
            {drag?.id === unit.id && <text className="drag-word" x={Math.max(box.left + 50, Math.min(middle(index), width - 70))} y={tensionY(drag.tension, box) + (drag.tension > 3 ? 32 : -16)} textAnchor="middle">{tensionLabel(plan, drag.tension)}</text>}
          </g>
        ))}
        {byTime && Array.from({ length: Math.floor(total / step) + 1 }, (_, index) => index * step).map((minute) => (
          <text key={minute} className="tick" x={box.left + (minute / total) * (box.right - box.left)} y={box.bottom + 13} textAnchor={minute === 0 ? 'start' : minute === total ? 'end' : 'middle'}>{minutesText(minute)}</text>
        ))}
      </svg>
      {scenes.map((scene) => {
        const column = columns[all.findIndex((unit) => unit.id === scene.unit)]
        const row = scenes.filter((other) => other.unit === scene.unit).indexOf(scene)
        return <SceneFlag key={scene.id} scene={scene} left={column.x + 3} width={column.width - 6} top={2 + row * 20} />
      })}
      {all.map((unit, index) => {
        const { x, width: wide } = columns[index]
        const foes = unit.foes.flatMap((id) => {
          const ref = pieces.get(id)
          return ref?.kind === 'foe' ? [ref.piece] : []
        })
        const fresh = new Set(foes.filter((foe) => !seen.has(foe.id)).map((foe) => foe.id))
        foes.forEach((foe) => seen.add(foe.id))
        const gains = gainsOf(unit).flatMap((id) => pieces.get(id) ?? [])
        const y = tensionY(tensionOf(unit), box)
        return (
          <div key={unit.id}>
            <div className={`score-unit ${near(unit.id)} ${index >= order.length ? 'stuck' : ''}`} data-piece={unit.id} data-drop="unit" data-drop-id={unit.id} style={{ left: x, width: wide, top: box.bottom + (byTime ? 16 : 8) }} onClick={pick(unit.id)}>
              <span className="marks">
                {foes.slice(0, Math.max(1, Math.floor((wide - 4) / 24))).map((foe) => <i key={foe.id} className={`${near(foe.id)} ${fresh.has(foe.id) ? 'new' : ''}`} title={fresh.has(foe.id) ? `${foe.name}, 첫 등장` : foe.name}><Mark piece={foe} size={19} /></i>)}
              </span>
              <MadeTag dot id={unit.id} /><PieceText className={`unit-name ${wide < 74 ? 'tiny' : ''}`} kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} />
            </div>
            {gains.length > 0 && drag?.id !== unit.id && (
              <span className={`gain ${near(unit.id)}`} style={{ left: middle(index), top: y - (y - 26 < box.top - 14 ? -12 : 28) }} title={`여기서 획득: ${gains.map(pieceName).join(', ')}`}>
                {gains.slice(0, 2).map((ref) => (ref.kind === 'item' ? <Mark key={ref.piece.id} piece={ref.piece} size={14} /> : <Glyph key={ref.piece.id} name="up" size={13} />))}
                {wide > 92 && gains.length === 1 && <b>{pieceName(gains[0])}</b>}
              </span>
            )}
          </div>
        )
      })}
      {saved.map((unit, index) => {
        const { x, width: wide } = columns[index]
        const isHeld = stretch?.id === unit.id
        const isOn = unit.id === selected
        // 시간에 맞춰 나눈 칸은 칸 자체가 늘어나고, 고르게 나눈 칸은 손잡이만 손을 따라간다.
        const edge = x + wide + (isHeld && !byTime ? Math.max(8 - wide, stretch.dx) : 0)
        const minutes = isHeld ? stretch.minutes : unit.minutes
        const flip = edge > width - 120
        return (
          <div key={unit.id}>
            <Grip className={`minutes-grip ${isOn || isHeld ? '' : 'idle'}`} label={`${unit.name || plan.words.unit} 플레이 시간`} value={minutes} text={minutesText(minutes)} min={Math.min(0.5, unit.minutes)} step={minuteStep} style={{ left: edge }}
              valueAt={({ dx }) => minutesAt(unit, dx)}
              onHold={(value) => setStretch(value === null ? null : { id: unit.id, minutes: value, dx: ((value - unit.minutes) / minuteStep) * MINUTE_PX })}
              onPut={(value, isKey) => set('unit', unit.id, { minutes: value }, isKey ? `minutes:${unit.id}` : undefined)} />
            {isOn && !isHeld && <span className="minutes-now" style={{ left: edge }}><UnitMinutes value={unit.minutes} step={minuteStep} onChange={(value) => set('unit', unit.id, { minutes: value }, `minutes:${unit.id}`)} />분</span>}
            {isHeld && <span className={`minutes-now held ${flip ? 'flip' : ''}`} style={{ left: edge }}>{minutesText(unit.minutes)} → {minutesText(minutes)}</span>}
          </div>
        )
      })}
      {stuck.length > 0 && <span className="stuck-label" style={{ left: columns[order.length].x + 8, top: 2 + rows * 20 }}>못 가는 {plan.words.unit}</span>}
    </>
  )
}

function SceneFlag({ scene, left, width, top }: { scene: Scene; left: number; width: number; top: number }) {
  const { near, press } = usePlan()
  const isPeak = scene.kind === 'peak' || scene.kind === 'ending'
  return (
    <button data-flag={scene.id} className={`scene-flag ${isPeak ? 'peak' : ''} ${near(scene.id)}`} style={{ left, width, top }} title={scene.title} onClick={(event) => { event.stopPropagation(); press(scene.id) }}>{scene.title || '이름 없음'}</button>
  )
}
