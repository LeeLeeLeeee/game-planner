import { useLayoutEffect, useRef, useState } from 'react'
import { SCENE_KIND_LABELS } from '../../shared/genres'
import { active } from '../../shared/pieces'
import { LOOP_PARTS, type Loop } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { IntroLine, LOOP_ASKS, useIntro } from '../intro/IntroLine'
import { PieceBox, PieceText, ZoneLink } from '../plan/parts'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'
import { GenreMenu } from './GenreMenu'
import { arrowOn, centerY, pointOn, ringsFor, WAY, wayAngle } from './rings'

export function Center() {
  const { plan, edit } = usePlan()
  const { intro } = plan
  return (
    <section className="center">
      <h1 className="game-name"><EditableText value={plan.title} placeholder="이름 없는 게임" onCommit={(title) => edit((before) => ({ ...before, title }), '게임 이름')} /></h1>
      <div className="meta" onClick={(event) => event.stopPropagation()}>
        <GenreMenu />
        <Minutes label="1회 플레이" unit="분" field="sessionMinutes" scale={1} step={5} />
        <Minutes label="총 플레이" unit="시간" field="totalMinutes" scale={60} step={0.5} />
        <ZoneLink to="intro">소개와 재미</ZoneLink>
        <AiButton target={{ do: 'intro' }} name="한 줄 소개" label="소개 후보" />
      </div>
      <p className="say">
        <IntroLine field="who" placeholder="누가" label="한 줄 소개" />{' '}
        <IntroLine field="does" placeholder="무엇을 하려는데" label="한 줄 소개" />{intro.does && intro.but && ','}{' '}
        <IntroLine field="but" placeholder="어떤 문제가 생기나요?" label="한 줄 소개" />
      </p>
      <Rings />
    </section>
  )
}

export function Minutes({ label, unit, field, scale, step }: { label: string; unit: string; field: 'sessionMinutes' | 'totalMinutes'; scale: number; step: number }) {
  const { plan, focus, nextKey } = usePlan()
  const put = useIntro()
  const input = useRef<HTMLInputElement>(null)
  const asked = focus.key === `intro:${field}` ? focus.token : 0
  // 0.25를 적는 동안 앞의 0을 남긴다. 되돌리기로 값이 바뀌면 저장된 값을 따른다.
  const [draft, setDraft] = useState('')
  const shown = draft && Number(draft) * scale === plan.intro[field] ? draft : plan.intro[field] / scale || ''
  useLayoutEffect(() => {
    if (asked) input.current?.select()
  }, [asked])
  return (
    <label>
      {label}{' '}
      <input ref={input} className={nextKey === `intro:${field}` ? 'asked' : ''} type="number" min={0} step={step} value={shown} onBlur={() => setDraft('')} onChange={(event) => {
        setDraft(event.target.value)
        const value = event.target.value ? event.target.valueAsNumber : 0
        if (value >= 0) put({ [field]: value * scale }, '플레이 시간', field)
      }} />{' '}
      {unit}
    </label>
  )
}

function Rings() {
  const { plan, near, add, selected } = usePlan()
  const box = useRef<HTMLDivElement>(null)
  const [aspect, setAspect] = useState(0.68)
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setAspect(entry.contentRect.height / entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const { center } = plan.intro
  const cy = centerY(center)
  const rings = ringsFor(center)
  const loops = active(plan.intro.loops).slice(0, rings.length)
  const from = pointOn(WAY, cy, WAY.from)
  const to = pointOn(WAY, cy, WAY.to)
  return (
    <div className={`rings ${center}`} ref={box}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {center === 'arc' && <path className={`way ${selected ? 'dim' : ''}`} d={`M${from.x} ${from.y}A${WAY.rx} ${WAY.ry} 0 0 1 ${to.x} ${to.y}`} vectorEffect="non-scaling-stroke" />}
        {loops.map((loop, index) => <ellipse key={loop.id} className={`ring r${index} ${near(loop.id)} ${loop.act && loop.gain && loop.change ? '' : 'open'}`} cx="50" cy={cy} rx={rings[index].rx} ry={rings[index].ry} vectorEffect="non-scaling-stroke" />).reverse()}
      </svg>
      <div className="hub" style={{ top: `${cy}%` }}><small>기획 원칙 <AiButton target={{ do: 'pillar' }} name="기획 원칙" /></small><IntroLine field="pillar" placeholder="꼭 지킬 원칙은?" label="기획 원칙" /></div>
      {center === 'arc' && <Way cy={cy} onAdd={() => add('scene')} />}
      {loops.map((loop, index) => <LoopNodes key={loop.id} loop={loop} index={index} cy={cy} aspect={aspect} center={center} />)}
    </div>
  )
}

function LoopNodes({ loop, index, cy, aspect, center }: { loop: Loop; index: number; cy: number; aspect: number; center: 'loop' | 'arc' }) {
  const { near } = usePlan()
  const ring = ringsFor(center)[index]
  return LOOP_PARTS.map((field, at) => {
    const point = pointOn(ring, cy, ring.angles[at])
    const side = point.x < 50 ? 'left' : point.x > 50 ? 'right' : ''
    const arrow = arrowOn(ring, cy, ring.angles[at] + (at === 2 ? 62 : 59), aspect)
    return (
      <div className="ring-part" key={field}>
        <PieceBox id={loop.id} className={`node r${index} ${side}`} style={{ left: `${point.x}%`, top: `${point.y}%` }}>
          {at === 0 && <small>{loop.tag}</small>}
          <PieceText kind="loop" piece={loop} field={field} placeholder={LOOP_ASKS[field]} />
        </PieceBox>
        <i className={`arrow r${index} ${near(loop.id)}`} style={{ left: `${arrow.x}%`, top: `${arrow.y}%`, transform: `translate(-50%, -50%) rotate(${arrow.turn}deg)` }} />
      </div>
    )
  })
}

/** 이야기가 있는 게임의 바깥 길. 장면이 처음부터 끝까지 놓인다. */
function Way({ cy, onAdd }: { cy: number; onAdd: () => void }) {
  const { plan } = usePlan()
  const scenes = active(plan.story.scenes)
  if (!scenes.length) {
    const { x, y } = pointOn(WAY, cy, wayAngle(0, 1))
    return <button className="node way-node empty" style={{ left: `${x}%`, top: `${y}%` }} onClick={(event) => { event.stopPropagation(); onAdd() }}>주요 장면 추가하기</button>
  }
  return scenes.map((scene, index) => {
    const { x, y } = pointOn(WAY, cy, wayAngle(index, scenes.length))
    const edge = x < 12 ? 'at-left' : x > 88 ? 'at-right' : ''
    const isPeak = scene.kind === 'peak' || scene.kind === 'ending'
    return (
      <PieceBox key={scene.id} id={scene.id} className={`node way-node ${edge} ${isPeak ? 'peak' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
        {scenes.length > 1 && index === 0 && <small>처음</small>}
        {scenes.length > 1 && index === scenes.length - 1 && <small>끝</small>}
        <PieceText kind="scene" piece={scene} field="title" placeholder={SCENE_KIND_LABELS[scene.kind]} />
      </PieceBox>
    )
  })
}
