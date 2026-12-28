import { useLayoutEffect, useMemo, useState } from 'react'
import { tensionLabel } from '../../shared/genres'
import { josa, minutesText } from '../../shared/korean'
import { firstGains, type floors } from '../../shared/level'
import { active, activePieces, pieceName } from '../../shared/pieces'
import type { Scene, Unit } from '../../shared/plan'
import { UnitMinutes } from './UnitMinutes'
import { MadeTag } from '../game/GameArt'
import { ForkShape } from '../level/ForkShape'
import { usePlan } from '../plan/context'
import { Mark, PieceText } from '../plan/parts'
import { beginDrag } from '../ui/drag'
import { Grip } from '../ui/Grip'
import { useCarry, type Carry } from '../ui/useCarry'
import { useSize } from '../ui/useSize'
import { branch, forkLayout, forkPaths } from './forkLayout'
import { hardRuns, tensionAt, tensionY } from './layout'
import './fork.css'

const AXIS = 80
const NEW_FLOOR = 60
const ROW = 46

/** 지도와 곡선이 한 판에서 함께 가로로 움직인다. 기획 전체에서는 곡선만 한 줄로 보인다. */
export function ForkCurve({ columns, map = false }: { columns: ReturnType<typeof floors>; map?: boolean }) {
  const { plan, selected, press, set, near } = usePlan()
  const [box, size] = useSize()
  const [drag, setDrag] = useState<{ id: string; value: number } | null>(null)
  const [hover, pointTo] = useState<string | null>(null)
  const [focus, focusOn] = useState<string | null>(null)
  const route = (target: EventTarget) => target instanceof Element ? target.closest<HTMLElement>('[data-route]')?.dataset.route ?? null : null
  const scenes = plan.folded.includes('story') ? [] : active(plan.story.scenes)
  const carry = useCarry((id, spot) => {
    if (scenes.find((scene) => scene.id === id)?.unit !== spot.id) set('scene', id, { unit: spot.id })
  })
  useLayoutEffect(() => {
    if (carry.carried) box.current?.querySelector<HTMLElement>('.fork-list:popover-open')?.hidePopover()
  }, [box, carry.carried])
  const pieces = activePieces(plan)
  const gainsOf = firstGains(plan)
  const picked = selected ? pieces.get(selected) : null
  const current = drag?.id ?? carry.over?.id ?? hover ?? focus ?? (picked?.kind === 'unit' ? selected : null)
  const available = size.width - AXIS - (map ? NEW_FLOOR : 0)
  const maxRows = map && size.height >= 555 ? 3 : map && size.height >= 395 ? 2 : 1
  const height = map ? Math.min(296, Math.floor(size.height * 0.46)) : size.height
  // 층 제목 26px을 빼고 카드와 선을 그릴 틈을 한 줄에 74px씩 둔다.
  const mapRows = Math.max(1, Math.floor((size.height - height - 26) / 74))
  const layout = useMemo(() => forkLayout(columns, available, maxRows, mapRows), [columns, available, maxRows, mapRows])
  const width = layout.reduce((sum, col) => sum + col.width, 0)
  const rows = Math.max(...layout.map((col) => col.rows))
  const rowTop = height - rows * ROW - 7
  const area = { left: 0, right: width, top: map ? 42 : 33, bottom: rowTop - (map ? 16 : 32) }
  const points = layout.map((col) => col.units.map((unit, index) => {
    const value = drag?.id === unit.id ? drag.value : unit.tension
    const group = Math.floor(index / col.rows)
    const count = Math.min(col.rows, col.units.length - group * col.rows)
    const x = col.x + (group + 0.5) * col.slot + (index % col.rows - (count - 1) / 2) * 32
    return { unit, x, y: tensionY(value, area), value, ...branch(index, col.units.length) }
  }))
  // 이웃한 층끼리는 모두 이어진다. 층별 최고값으로 구간을 찾고 그 안의 어려운 갈래만 칠한다.
  const hard = hardRuns(points.map((floor) => Math.max(...floor.map(({ value }) => value))))
  const difficult = (i: number, value: number) => hard.has(i) && value >= 4
  const dragPoint = (unit: Unit) => (event: React.PointerEvent<SVGGElement>) => {
    const top = event.currentTarget.ownerSVGElement!.getBoundingClientRect().top
    beginDrag(event, {
      move: ({ y }) => setDrag({ id: unit.id, value: tensionAt(y - top, area) }),
      cancel: () => setDrag(null),
      end: ({ y }) => {
        setDrag(null)
        const tension = tensionAt(y - top, area)
        if (tension !== unit.tension) set('unit', unit.id, { tension })
      }
    })
  }
  const levels = [1, 2, 3, 4, 5]
  const held = points.flat().find(({ unit }) => unit.id === drag?.id)
  return (
    <div className="score fork-score" ref={box}
      onPointerOver={(event) => pointTo(route(event.target))} onPointerLeave={() => pointTo(null)}
      onFocus={(event) => { pointTo(null); focusOn(route(event.target)) }} onBlur={() => focusOn(null)}>
      {size.height > 0 && <div className="fork-sheet" style={{ width: AXIS + width + (map ? NEW_FLOOR : 0) }}>
        {map && <ForkShape layout={layout} current={current} />}
        <div className="fork-plot" style={{ height }}>
          <div className="fork-axis" style={{ width: AXIS }}>
            <b>긴장도</b>
            {levels.filter((level) => area.bottom - area.top > 64 || level % 2).map((level) => <span key={level} style={{ top: tensionY(level, area) - 8 }}>{tensionLabel(plan, level)}</span>)}
            <div style={{ top: rowTop + 1 }}>{josa(plan.words.unit, '과', '와')} 보상{!plan.folded.includes('story') && <p>이야기</p>}</div>
          </div>
          <svg width={width} height={height} style={{ left: AXIS }}>
            {layout.map(({ floor, units, x, width }, i) => <g key={floor}>
              <rect x={x + 1} width={width - 2} height={height} fill={units.length > 1 ? '#12171d' : i % 2 ? '#08090b' : '#030304'} />
              <text x={x + width / 2} y={17} fill={units.length > 1 ? '#fff' : '#bfc1c7'}>{i + 1}층{units.length > 1 && ` · ${units.length}곳 중 하나`}</text>
            </g>)}
            {points.map((floor, i) => floor.map(({ unit, x, value }) => difficult(i, value) &&
              <rect key={unit.id} className="column hard" pointerEvents="none" x={floor.length === 1 ? layout[i].x + 1 : x - 15}
                width={floor.length === 1 ? layout[i].width - 2 : 30} y={24} height={rowTop - 24} />))}
            {levels.map((level) => <line key={level} x2={width} y1={tensionY(level, area)} y2={tensionY(level, area)} stroke={drag?.value === level ? '#ffffff80' : '#ffffff18'} />)}
            {forkPaths(points, current).map(({ key, d, bright }) => (
              <path key={key} d={d} className={bright ? 'fork-path bright' : 'fork-path'} />
            ))}
            {points.flat().map(({ unit, x, y, tag, color, value }) => (
              <g key={unit.id} className={`fork-point ${near(unit.id)}`} data-point={unit.id} data-route={unit.id} data-branch={tag}
                tabIndex={0} role="slider" aria-orientation="vertical" aria-label={unit.name || plan.words.unit} aria-valuemin={1} aria-valuemax={5} aria-valuenow={value}
                onPointerDown={dragPoint(unit)} onClick={(event) => { event.stopPropagation(); press(unit.id) }}
                onKeyDown={(event) => {
                  if (!['Enter', ' ', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
                  event.stopPropagation()
                  event.preventDefault()
                  if (event.key === 'Enter' || event.key === ' ') return press(unit.id)
                  const tension = Math.min(5, Math.max(1, value + (event.key === 'ArrowUp' ? 1 : -1)))
                  if (tension !== value) set('unit', unit.id, { tension }, `tension:${unit.id}`)
                }}>
                <title>{unit.name} · {tensionLabel(plan, value)} · 위아래로 끌어 조절</title>
                <circle cx={x} cy={y} r={15} fill="transparent" />
                <circle cx={x} cy={y} r={tag ? 11 : 7} fill={color} stroke={current === unit.id ? '#fff' : '#08090a'} strokeWidth={2} />
                <text x={x} y={y + 4}>{tag}</text>
              </g>
            ))}
            {held && <g pointerEvents="none">
              <circle cx={held.x} cy={tensionY(held.unit.tension, area)} r={9} fill="none" stroke={held.color} strokeDasharray="3 2" />
              <g transform={`translate(${held.x},${held.y + (held.value > 3 ? 28 : -28)})`}>
                <rect x={-32} y={-11} width={64} height={22} rx={6} fill={held.color} />
                <text y={4} fill="#10141a">{held.tag} {held.unit.tension} → {held.value}</text>
              </g>
            </g>}
          </svg>
          {layout.map(({ floor, grid, x, width }, i) => (
            <div key={floor} className="fork-rows" style={{ ...grid, left: AXIS + x, width, top: rowTop }}>
              {points[i].map(({ unit, tag, color, value }) => {
                const gains = gainsOf(unit).flatMap((id) => pieces.get(id) ?? []).map(pieceName)
                const reward = gains.length > 1 ? (map ? `${gains[0]} +${gains.length - 1}` : `보상 ${gains.length}`) : gains[0]
                const foes = unit.foes.flatMap((id) => {
                  const ref = pieces.get(id)
                  return ref?.kind === 'foe' ? [ref.piece] : []
                })
                return (
                  <div key={unit.id} className={`fork-row ${near(unit.id)} ${difficult(i, value) ? 'hard' : ''} ${unit.id === current ? 'on' : ''} ${carry.isOver('unit', unit.id) ? 'drop-here' : ''}`}
                    style={{ borderColor: tag ? color : '#34363c' }} data-branch={tag} data-route={unit.id} data-row={unit.id} data-piece={unit.id} data-drop="unit" data-drop-id={unit.id}>
                    <div className="fork-name" title={unit.name} onClick={(event) => { event.stopPropagation(); press(unit.id) }}>
                      {tag && <span className="branch-tag" style={{ background: color }}>{tag}</span>}
                      <MadeTag dot id={unit.id} />
                      {map ? <strong>{unit.name || '이름 없음'}</strong> : <PieceText kind="unit" piece={unit} field="name" placeholder={plan.words.unit} />}
                      {(!tag || !map) && foes.length > 0 && <span className="foes" title={foes.map((foe) => foe.name).join(', ')}><Mark piece={foes[0]} size={14} />{foes.length > 1 && `+${foes.length - 1}`}</span>}
                      {reward && <em title={gains.join(', ')}>{reward}</em>}
                      <Minutes unit={unit} />
                    </div>
                    <SceneList scenes={scenes.filter((scene) => scene.unit === unit.id)} unit={unit} carry={carry} />
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        {carry.ghost}
      </div>}
    </div>
  )
}

function SceneList({ scenes, unit, carry }: { scenes: Scene[]; unit: Unit; carry: Carry }) {
  const { press, selected, near } = usePlan()
  if (!scenes.length) return null
  const single = scenes.length === 1
  const chosen = scenes.find((scene) => scene.id === selected)?.id
  const flag = (scene: Scene) => (
    <button key={scene.id} data-flag={single ? scene.id : undefined} data-piece={single ? scene.id : undefined} className={`fork-scene ${scene.kind} ${near(scene.id)}`} title={scene.title}
      onPointerDown={(event) => carry.begin(event, scene.id, scene.title, ['unit'])}
      onClick={(event) => {
        event.stopPropagation()
        event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
        press(scene.id)
      }}>{scene.title || '이름 없음'}</button>
  )
  if (single) return flag(scenes[0])
  const id = `fork-scenes-${unit.id}`
  return <>
    <button className={`fork-scene ${chosen ? 'sel' : ''}`} data-flag={chosen} data-piece={chosen} popoverTarget={id} onClick={(event) => event.stopPropagation()}>장면 {scenes.length}개</button>
    <div id={id} popover="auto" className="fork-list">
      <b>{unit.name} · 장면 {scenes.length}개</b>
      {scenes.map(flag)}
    </div>
  </>
}

function Minutes({ unit }: { unit: Unit }) {
  const { plan, selected, set } = usePlan()
  const [held, hold] = useState<number | null>(null)
  const put = (minutes: number, key: boolean) => set('unit', unit.id, { minutes }, key ? `minutes:${unit.id}` : undefined)
  return <>
    <Grip className="fork-grip" label={`${unit.name || plan.words.unit} 플레이 시간`} value={unit.minutes} text={minutesText(held ?? unit.minutes)} min={Math.min(0.5, unit.minutes)} step={5}
      valueAt={({ dx }) => Math.max(5, Math.round((unit.minutes + dx * 5 / 8) / 5) * 5)} onHold={hold} onPut={put} />
    {(held !== null || selected === unit.id) && <span className="fork-minutes">{held !== null ? minutesText(held) :
      <><UnitMinutes value={unit.minutes} step={5} onChange={(value) => put(value, true)} />분</>}</span>}
  </>
}
