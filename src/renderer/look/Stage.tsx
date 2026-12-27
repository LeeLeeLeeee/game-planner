import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { VIEW_LABELS } from '../../shared/genres'
import { enlarged, heroPercentOf, heroPixels, hudRows, SCREEN_SHAPES, shapeOf, snapSpot, stepSize } from '../../shared/look'
import { active } from '../../shared/pieces'
import { VIEWS, type Hud, type Plan, type View } from '../../shared/plan'
import { HudPicture, HudShapePick } from '../detail/pickers'
import { useGame } from '../game/context'
import { growSpot } from '../level/growSpot'
import { usePlan } from '../plan/context'
import { PieceBox, PieceText } from '../plan/parts'
import { beginDrag } from '../ui/drag'
import { EditableText } from '../ui/EditableText'
import { useSize } from '../ui/useSize'
import type { Carry } from '../ui/useCarry'
import { drawStage, FEET } from './drawStage'
import { useGameArt } from './useGameArt'

type Look = Plan['look']
/** 모서리를 이만큼(px) 끌 때마다 한 단계 바뀐다. */
const SIZE_STEP = 46
const MAX_HEIGHT = 430
const HERO = { min: 2, max: 90 }

export function useLook(): (values: Partial<Look>, label: string, group?: string) => void {
  const { edit } = usePlan()
  return (values, label, group) => edit((before) => ({ ...before, look: { ...before.look, ...values } }), label, group)
}

/** 고른 크기의 실제 비율로 보는 게임 화면. 주인공의 머리, 오른쪽 아래 모서리, 늘 보이는 것을 끈다. */
export function Stage({ carry }: { carry: Carry }) {
  const { plan, selected, linking } = usePlan()
  const { game } = useGame()
  const put = useLook()
  const { look } = plan
  const [box, size] = useSize()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [held, setHeld] = useState<Partial<Pick<Look, 'width' | 'height' | 'heroPercent'>>>({})
  const { width, height, heroPercent } = { ...look, ...held }
  const { view, colors, palette } = look

  const players = game?.assets.filter((asset) => asset.where === 'game' && asset.role === 'player') ?? []
  const heroArt = useGameArt(players.length === 1 ? players[0].picture : null)
  const room = game?.rooms.find((one) => one.inGame && one.picture) ?? null
  const roomArt = useGameArt(room?.picture ?? null)

  const pixels = heroPixels(height, heroPercent)
  const scale = size.width ? Math.min(size.width / width, MAX_HEIGHT / height) : 1
  const feet = { x: FEET[view].x * width * scale, y: FEET[view].y * height * scale }
  useLayoutEffect(() => {
    if (canvas.current) drawStage(canvas.current, { width, height, view, colors, palette, hero: heroArt ? 0 : pixels })
  }, [width, height, view, colors, palette, pixels, heroArt])

  const keep = (percent: number): number => Math.max(HERO.min, Math.min(HERO.max, percent))
  const grow = (dy: number): number => keep(heroPercentOf(height, Math.round(pixels - dy / scale)))
  const grabHero = (event: ReactPointerEvent): void => beginDrag(event, {
    move: ({ dy }) => setHeld({ heroPercent: grow(dy) }),
    cancel: () => setHeld({}),
    end: ({ dy }) => {
      setHeld({})
      put({ heroPercent: grow(dy) }, '주인공 키')
    }
  })
  const sized = (dx: number, dy: number): { width: number; height: number } => {
    const steps = Math.round((dx + dy) / 2 / SIZE_STEP)
    return steps ? stepSize(look, steps) : { width: look.width, height: look.height }
  }
  const grabCorner = (event: ReactPointerEvent): void => beginDrag(event, {
    move: ({ dx, dy }) => setHeld(sized(dx, dy)),
    cancel: () => setHeld({}),
    end: ({ dx, dy }) => {
      setHeld({})
      put(sized(dx, dy), '화면 크기')
    }
  })
  const arrow = (act: (by: number) => void) => (event: KeyboardEvent): void => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key]
    if (!by) return
    event.preventDefault()
    act(by)
  }
  const heroScale = heroArt ? (pixels * scale) / (heroArt.bottom - heroArt.top) : 1
  const { times, isEven, on } = enlarged({ width, height })
  const hud = active(look.hud)
  const layer = useRef<HTMLDivElement>(null)
  const [heights, setHeights] = useState<number[]>([])
  useLayoutEffect(() => {
    if (!layer.current) return
    setHeights(Array.from(layer.current.querySelectorAll<HTMLElement>('.hud-spot'), (spot) => spot.offsetHeight))
  }, [look.hud])
  const rows = hudRows(hud, heights)
  const picked = linking ? undefined : hud.find((one) => one.id === selected)

  return (
    <div className="stage-wrap" ref={box}>
      <div className={`game-view ${carry.isOver('stage', 'stage') ? 'drop-here' : ''}`} data-drop="stage" data-drop-id="stage" style={{ width: width * scale, height: height * scale, '--u': `${(Math.min(width, height) * scale) / 100}px` } as CSSProperties}>
        <canvas ref={canvas} aria-label={`${width}×${height}, ${VIEW_LABELS[view]}`} />
        {roomArt && <img className="stage-room" src={roomArt.url} alt={room?.name ?? ''} draggable={false} />}
        {heroArt && <img className="stage-hero" src={heroArt.url} alt="게임의 주인공" draggable={false} style={{ width: heroArt.width * heroScale, height: heroArt.height * heroScale, left: feet.x - ((heroArt.left + heroArt.right) / 2) * heroScale, top: feet.y - heroArt.bottom * heroScale }} />}
        <div className="hero-size" style={{ left: feet.x, top: feet.y - pixels * scale, height: pixels * scale }}>
          <button className="hero-grip" role="slider" aria-label="주인공 키" aria-valuemin={HERO.min} aria-valuemax={HERO.max} aria-valuenow={heroPercent} aria-valuetext={`${pixels}px`} title="위아래로 끌기" onPointerDown={grabHero} onKeyDown={arrow((by) => put({ heroPercent: keep(heroPercentOf(height, pixels + by)) }, '주인공 키', 'heroPercent'))} />
          <span><b>{pixels}px</b> 화면 높이의 {heroPercent}%</span>
        </div>
        <div className="hud-layer" ref={layer}>{hud.map((one) => <HudItem key={one.id} hud={one} row={rows.get(one.id) ?? 0} />)}{picked && <HudMore key={picked.id} hud={picked} heights={heights} />}</div>
        <button className="size-grip" role="slider" aria-label="화면 크기" aria-valuenow={width} aria-valuetext={`${width}×${height}`} title="끌어서 화면 크기 바꾸기" onPointerDown={grabCorner} onKeyDown={arrow((by) => put(stepSize(look, by), '화면 크기'))} />
      </div>
      <div className="stage-foot">
        <span className="stage-size"><SizeInput field="width" value={width} name="화면 너비" />×<SizeInput field="height" value={height} name="화면 높이" /></span>
        <span className={isEven ? '' : 'bad-text'}>{on} 전체 화면에서 {times}배{!isEven && ', 도트 크기가 고르지 않음'}</span>
        {roomArt && <span className="made-tag inGame">게임의 방 「{room?.name}」</span>}
      </div>
    </div>
  )
}

function SizeInput({ field, value, name }: { field: 'width' | 'height'; value: number; name: string }) {
  const put = useLook()
  return <input type="number" min={16} max={7680} value={value} aria-label={name} onKeyDown={(event) => event.stopPropagation()} onChange={(event) => {
    const next = event.target.valueAsNumber
    if (Number.isInteger(next) && next > 0 && next <= 7680) put({ [field]: next }, '화면 크기', `size:${field}`)
  }} />
}

/** 화면에 늘 보이는 것 하나. 끌어서 자리를 옮기고, 구석과 가운데에는 붙는다. */
function HudItem({ hud, row }: { hud: Hud; row: number }) {
  const { set } = usePlan()
  const root = useRef<HTMLDivElement>(null)
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null)
  const { x, y } = held ?? hud
  const grab = (event: ReactPointerEvent): void => {
    const layer = root.current?.parentElement
    if (!root.current || !layer) return
    const room = { x: layer.clientWidth - root.current.offsetWidth, y: layer.clientHeight - root.current.offsetHeight }
    const at = (dx: number, dy: number): { x: number; y: number } => snapSpot(hud.x + (dx / Math.max(1, room.x)) * 100, hud.y + ((row + dy) / Math.max(1, room.y)) * 100)
    beginDrag(event, {
      move: ({ dx, dy }) => setHeld(at(dx, dy)),
      cancel: () => setHeld(null),
      end: ({ dx, dy }) => {
        setHeld(null)
        set('hud', hud.id, at(dx, dy))
      }
    })
  }
  return (
    <div className="hud-spot" ref={root} style={{ left: `${x}%`, top: `${y}%`, transform: `translate(${-x}%, calc(${-y}% + ${held ? 0 : row}px))` }}>
      <PieceBox id={hud.id} className={`hud ${hud.shape}`} onPointerDown={grab}>
        <PieceText kind="hud" piece={hud} field="name" placeholder="무엇을 표시하나요?" />
        <HudPicture shape={hud.shape} />
      </PieceBox>
    </div>
  )
}

/** 고른 HUD 옆의 작은 창. 다른 HUD를 가리지 않는 자리에 뜬다. */
function HudMore({ hud, heights }: { hud: Hud; heights: number[] }) {
  const { plan } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = box.current
    const layer = panel?.parentElement
    if (!panel || !layer) return
    const place = (): void => {
      const from = layer.getBoundingClientRect()
      const others = Array.from(layer.querySelectorAll<HTMLElement>('[data-piece]')).map((one) => {
        const { left, top, width, height } = one.getBoundingClientRect()
        return { id: one.dataset.piece, left: left - from.left, top: top - from.top, width, height }
      })
      const own = others.find((one) => one.id === hud.id)
      if (!own) return
      const { at } = growSpot(own, others, { width: from.width, height: from.height }, { width: panel.offsetWidth, height: panel.offsetHeight })
      panel.style.left = `${at.left}px`
      panel.style.top = `${at.top}px`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(layer)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [hud, plan, heights])
  return (
    <div ref={box} className="hud-more" onClick={(event) => event.stopPropagation()}>
      <PieceText kind="hud" piece={hud} field="line" placeholder="플레이어가 이걸 보고 무엇을 판단하나요?" />
      <HudShapePick hud={hud} />
    </div>
  )
}

/** 보는 방향 셋과 화면의 모양, 첫 장면 한 줄. */
export function StageSide() {
  const { plan } = usePlan()
  const put = useLook()
  const { look } = plan
  const shape = shapeOf(look)
  return (
    <div className="stage-side" onClick={(event) => event.stopPropagation()}>
      <h2>시점</h2>
      <div className="views">{VIEWS.map((view) => <ViewPick key={view} view={view} look={look} onPick={() => put({ view }, '시점')} />)}</div>
      <h2>화면 비율</h2>
      <div className="shapes">
        {SCREEN_SHAPES.map((one) => {
          const [w, h] = one.sizes[0]
          return <button key={one.id} aria-pressed={one === shape} className={one === shape ? 'on' : ''} onClick={() => { if (one !== shape) put(stepSize(look, 0, one), '화면 비율') }}><i style={{ aspectRatio: `${w} / ${h}` }} />{one.name}</button>
        })}
      </div>
      <h2>첫 장면</h2>
      <p className="first-line"><EditableText value={look.line} placeholder="게임을 켜면 무엇이 보이나요?" onCommit={(line) => put({ line }, '첫 장면')} /></p>
      <Colors />
    </div>
  )
}

function ViewPick({ view, look, onPick }: { view: View; look: Look; onPick: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (canvas.current) drawStage(canvas.current, { width: 128, height: 72, view, colors: look.colors, palette: look.palette, hero: 16 })
  }, [view, look.colors, look.palette])
  return <button className={look.view === view ? 'on' : ''} aria-pressed={look.view === view} onClick={onPick}><canvas ref={canvas} />{VIEW_LABELS[view]}</button>
}

/** 색을 바꾸면 위의 화면과 기획판 전체의 색이 함께 바뀐다. */
function Colors() {
  const { plan } = usePlan()
  const put = useLook()
  const { colors: [first, second], palette } = plan.look
  const swatch = (name: string, value: string, change: (color: string) => void) => (
    <label key={name} className="swatch" style={{ background: value }} title={name}><input type="color" aria-label={name} value={value} onChange={(event) => change(event.target.value)} /></label>
  )
  return (
    <>
      <h2>색과 분위기</h2>
      <div className="colors">
        <div>{swatch('주 색상', first, (color) => put({ colors: [color, second] }, '색', 'color:0'))}{swatch('보조 색상', second, (color) => put({ colors: [first, color] }, '색', 'color:1'))}</div>
        <div>{palette.map((one, i) => swatch(`배경 색 ${i + 1}`, one, (color) => put({ palette: palette.with(i, color) }, '색', `palette:${i}`)))}</div>
      </div>
    </>
  )
}
