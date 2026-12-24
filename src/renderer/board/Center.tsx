import { useLayoutEffect, useRef, useState } from 'react'
import { SCENE_KIND_LABELS } from '../../shared/genres'
import { active } from '../../shared/pieces'
import type { Loop, Plan } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { PieceBox, PieceText } from '../plan/parts'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'
import { Popover } from '../ui/Popover'
import { GenreMenu } from './GenreMenu'
import { arrowOn, centerY, pointOn, ringsFor, WAY, wayAngle } from './rings'

type Intro = Plan['intro']
type IntroText = 'who' | 'does' | 'but' | 'pillar' | 'audience' | 'unknown' | 'test'

const LOOP_FIELDS = ['act', 'gain', 'change'] as const
const LOOP_ASKS = { act: '무엇을 하면', gain: '무엇을 얻고', change: '무엇이 달라지나' }

function useIntro(): (values: Partial<Intro>, label: string, group?: string) => void {
  const { edit } = usePlan()
  return (values, label, group) => edit((plan) => ({ ...plan, intro: { ...plan.intro, ...values } }), label, group)
}

function IntroLine({ field, placeholder, label, className }: { field: IntroText; placeholder: string; label: string; className?: string }) {
  const { plan, focus, nextKey, goNext } = usePlan()
  const put = useIntro()
  const isAsked = nextKey === `intro:${field}`
  return <EditableText className={`${className ?? ''} ${isAsked ? 'asked' : ''}`} value={plan.intro[field]} placeholder={placeholder} focusToken={focus.key === `intro:${field}` ? focus.token : 0} onCommit={(text) => put({ [field]: text }, label)} onEnter={(typed) => { if (isAsked && typed) goNext() }} />
}

export function Center() {
  const { plan, edit } = usePlan()
  const { intro } = plan
  return (
    <section className="center">
      <h1 className="game-name"><EditableText value={plan.title} placeholder="이름 없는 게임" onCommit={(title) => edit((before) => ({ ...before, title }), '게임 이름')} /></h1>
      <div className="meta" onClick={(event) => event.stopPropagation()}>
        <GenreMenu />
        <Minutes label="한 번에" unit="분" field="sessionMinutes" scale={1} step={5} />
        <Minutes label="모두" unit="시간" field="totalMinutes" scale={60} step={0.5} />
        <Popover className="intro-menu" buttonClass="text-button" label="소개 더 적기">{() => <IntroMore />}</Popover>
        <AiButton target={{ do: 'intro' }} name="한 줄 소개" label="한 줄 후보" />
      </div>
      <p className="say">
        <IntroLine field="who" placeholder="누가" label="한 줄 소개" />{' '}
        <IntroLine field="does" placeholder="무엇을 하는데" label="한 줄 소개" />{intro.does && intro.but && ','}{' '}
        <IntroLine field="but" placeholder="무엇이 막는다" label="한 줄 소개" />
      </p>
      <Rings />
    </section>
  )
}

function Minutes({ label, unit, field, scale, step }: { label: string; unit: string; field: 'sessionMinutes' | 'totalMinutes'; scale: number; step: number }) {
  const { plan, focus, nextKey } = usePlan()
  const put = useIntro()
  const input = useRef<HTMLInputElement>(null)
  const asked = focus.key === `intro:${field}` ? focus.token : 0
  useLayoutEffect(() => {
    if (asked) input.current?.select()
  }, [asked])
  return (
    <label>
      {label}{' '}
      <input ref={input} className={nextKey === `intro:${field}` ? 'asked' : ''} type="number" min={0} step={step} value={plan.intro[field] / scale || ''} onChange={(event) => {
        const value = event.target.value ? event.target.valueAsNumber : 0
        if (value >= 0) put({ [field]: Math.round(value * scale) }, '걸리는 시간', field)
      }} />{' '}
      {unit}
    </label>
  )
}

function IntroMore() {
  const { plan, add, set } = usePlan()
  const similar = active(plan.intro.similar)
  return (
    <>
      <h3>누가 하는 게임인가</h3>
      <p><IntroLine field="audience" placeholder="어떤 때, 어떤 사람" label="누가 하는 게임인가" /></p>
      <h3>가장 모르는 것</h3>
      <p><IntroLine field="unknown" placeholder="해 보기 전에는 모르는 것 하나" label="가장 모르는 것" /></p>
      <h3>어떻게 해 볼까</h3>
      <p><IntroLine field="test" placeholder="가장 작게 해 보는 방법" label="해 볼 방법" /></p>
      <h3>비슷한 게임</h3>
      {similar.map((game) => (
        <div className="similar" key={game.id}>
          <b><PieceText kind="similar" piece={game} field="name" placeholder="게임 이름" /></b>
          <p><small>닮은 점</small> <PieceText kind="similar" piece={game} field="same" placeholder="무엇이 닮았나" /></p>
          <p><small>다른 점</small> <PieceText kind="similar" piece={game} field="different" placeholder="무엇이 다른가" /></p>
          <button className="cross" aria-label="비슷한 게임 빼기" onClick={() => set('similar', game.id, { out: true })}>✕</button>
        </div>
      ))}
      <button className="btn sm" onClick={() => add('similar')}>비슷한 게임 더하기</button>
    </>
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
      <div className="hub" style={{ top: `${cy}%` }}><small>지킬 것 <AiButton target={{ do: 'pillar' }} name="지킬 것" /></small><IntroLine field="pillar" placeholder="이것만은 지킨다" label="지킬 것" /></div>
      {center === 'arc' && <Way cy={cy} onAdd={() => add('scene')} />}
      {loops.map((loop, index) => <LoopNodes key={loop.id} loop={loop} index={index} cy={cy} aspect={aspect} center={center} />)}
    </div>
  )
}

function LoopNodes({ loop, index, cy, aspect, center }: { loop: Loop; index: number; cy: number; aspect: number; center: 'loop' | 'arc' }) {
  const { near } = usePlan()
  const ring = ringsFor(center)[index]
  return LOOP_FIELDS.map((field, at) => {
    const point = pointOn(ring, cy, ring.angles[at])
    const arrow = arrowOn(ring, cy, ring.angles[at] + (at === 2 ? 62 : 59), aspect)
    return (
      <div className="ring-part" key={field}>
        <PieceBox id={loop.id} className={`node r${index}`} style={{ left: `${point.x}%`, top: `${point.y}%` }}>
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
    return <button className="node way-node empty" style={{ left: `${x}%`, top: `${y}%` }} onClick={(event) => { event.stopPropagation(); onAdd() }}>이야기의 큰 순간 적기</button>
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
