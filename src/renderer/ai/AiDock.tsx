import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cellName } from '../../shared/grid'
import { ideaFields, INTRO_QUESTIONS, isTooEmpty, rewriting, type IdeaTarget } from '../../shared/ideas'
import { quoted } from '../../shared/korean'
import { findPiece, pieceName } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import type { Ask } from './asks'
import { CandidateCard } from './CandidateCard'
import { useAi } from './context'

export type DockPlace = 'doc' | 'top' | 'trays' | 'foot' | 'level' | 'items' | 'world' | 'places' | 'sides' | 'story' | 'people' | 'intro' | 'rules' | 'growth' | 'look' | 'controls' | 'tempo' | 'amount'

/** 띠가 끼어드는 자리. 부른 곳 가까이에 놓는다. */
function placeOf(plan: Plan, { target, screen }: Ask): DockPlace {
  const kind = target.do === 'add' ? target.kind : target.do === 'fill' ? findPiece(plan, target.piece)?.kind : null
  if (screen === 'world') return kind === 'place' ? 'places' : kind === 'side' ? 'sides' : 'world'
  if (screen === 'story') return kind === 'person' ? 'people' : 'story'
  if (screen === 'look') return kind === 'action' ? 'controls' : kind === 'music' ? 'tempo' : 'look'
  if (screen === 'rules') return kind === 'step' ? 'growth' : 'rules'
  if (screen !== 'board' && screen !== 'make') return screen
  if (kind === 'item' || kind === 'foe') return 'trays'
  return kind === 'unit' ? 'foot' : 'top'
}

function titleOf(plan: Plan, target: IdeaTarget, isRewrite: boolean, now: string): string {
  const tail = isRewrite ? ' 다시 쓰기' : ''
  if (target.do === 'intro') return `${target.fields ? ideaFields(plan, target).map((one) => one.label).join(', ') : '한 줄 소개'}${tail}`
  if (target.do === 'pillar') return `기획 원칙${tail}`
  if (target.do === 'add') {
    const set = 'setId' in target ? plan.sets.find((one) => one.id === target.setId) : undefined
    const cell = set && 'at' in target && target.at ? cellName(set, target.at) : ''
    return `${set?.name || kindLabel(plan, target.kind)} 추가${cell && `: 「${cell}」 칸`}`
  }
  const ref = findPiece(plan, target.piece)
  if (!ref) return ''
  const name = pieceName(ref)
  // 이름이 곧 지금 글이면(규칙 등) 아래 「기존 문구」에 나오므로 되풀이하지 않는다.
  const isShown = name !== '이름 없음' && !(isRewrite && now === name)
  return `${kindLabel(plan, ref.kind)}${isShown ? ` 「${name}」` : ''}${tail || ' 채우기'}`
}

/** 고르면 바뀔 지금 글. 빈 칸만 채우면 빈 글이다. 기다리는 동안에는 다르게 적을 글이다. */
function textNow(plan: Plan, { target, cards }: Ask): string {
  if (target.do === 'add') return ''
  if (!cards?.length) return rewriting(plan, target).map((part) => part.text).join(' ')
  const values: object | undefined = target.do === 'fill' ? findPiece(plan, target.piece)?.piece : plan.intro
  const texts = new Map(Object.entries(values ?? {}))
  return cards[0].parts.map((part) => String(texts.get(part.field) ?? '').trim()).filter(Boolean).join(' ')
}

/** 후보 셋이 놓이는 띠. 판 위에 뜨지 않고 줄 사이에 끼어들어 아무것도 가리지 않는다. */
export function AiDock({ at }: { at: DockPlace }) {
  const { plan, screen } = usePlan()
  const { view } = useAi()
  const ask = view.open ? view.asks.get(view.open) : undefined
  if (!ask || ask.screen !== screen || placeOf(plan, ask) !== at) return null
  return <Dock key={ask.key} ask={ask} at={at} />
}

function Dock({ ask, at }: { ask: Ask; at: DockPlace }) {
  const { plan } = usePlan()
  const { close, start } = useAi()
  const box = useRef<HTMLElement>(null)
  // 판은 띠의 높이만큼 길어진다. 다른 것은 눌리지 않고 아래로 밀린다.
  useLayoutEffect(() => {
    const dock = box.current
    const board = dock?.closest<HTMLElement>('.board')
    if (!dock || !board) return
    const observer = new ResizeObserver(() => {
      board.style.setProperty('--dock', `${dock.offsetHeight}px`)
      // 고쳐서 넣기로 띠가 길어지면 단추까지 보인다. 다른 곳을 보고 있을 때는 끌어오지 않는다.
      if (dock.contains(document.activeElement)) dock.scrollIntoView({ block: 'nearest' })
    })
    observer.observe(dock)
    return () => {
      observer.disconnect()
      board.style.removeProperty('--dock')
    }
  }, [])
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const count = ask.cards?.length ?? 0
  const now = textNow(plan, ask)
  const isRewrite = count > 0 ? Boolean(ask.cards?.[0].way) : now !== ''
  return (
    <section ref={box} className={`ai-dock at-${at}`} aria-label="AI 후보" onClick={(event) => event.stopPropagation()}>
      <header>
        <b>AI 후보</b>
        <span className="ai-title">{titleOf(plan, ask.target, isRewrite, now)}</span>
        {count > 0 && !ask.running && <span>{isRewrite ? '고르면 문구만 바뀝니다' : now ? `고르면 기존 문구 ${quoted(now, '이', '가')} 바뀝니다` : '고르면 「구상 중」 상태로 들어갑니다'}</span>}
        {ask.cards && !ask.running && <button className="text-button" onClick={() => start(ask.key)}>다른 후보 받기</button>}
        <button className="cross" aria-label="후보 닫기" title="닫아도 받은 후보는 남습니다" onClick={close}>✕</button>
      </header>
      {isRewrite && now && <p className="ai-now"><small>기존 문구</small>{now}</p>}
      <Body ask={ask} />
    </section>
  )
}

function Body({ ask }: { ask: Ask }) {
  const { plan } = usePlan()
  const { told, agree, start, stop, pick, decline } = useAi()
  const { target } = ask
  if (!ideaFields(plan, target).length) return <p className="ai-line">채울 항목이 없습니다. 보관함에 있다면 되살린 뒤 다시 눌러 주세요.</p>
  if (ask.running) return <Waiting title={rewriting(plan, target).length ? '같은 뜻으로 다시 쓰는 중' : '서로 다른 후보 3개를 만드는 중'} since={ask.running.since} onStop={() => stop(ask.key)} />
  if (!ask.cards && !ask.error && isTooEmpty(plan)) return <Questions onDone={() => start(ask.key)} />
  if (!told) {
    return (
      <div className="ai-line">
        <p><b>기획 내용을 Claude에 보냅니다.</b> 내 Claude 구독 사용량을 씁니다. 이 안내는 처음 한 번만 나옵니다.</p>
        <button className="btn sm" onClick={() => agree(ask.key)}>보내고 후보 받기</button>
      </div>
    )
  }
  return (
    <>
      {ask.error && <div className="ai-line bad-text" role="alert"><p>{ask.error}</p><button className="btn sm" onClick={() => start(ask.key)}>다시 시도</button></div>}
      {!ask.error && !ask.cards && <div className="ai-line"><p>중지했습니다.</p><button className="btn sm" onClick={() => start(ask.key)}>다시 시도</button></div>}
      {!ask.error && ask.cards?.length === 0 && <p className="ai-line">남은 후보가 없습니다. 「다른 후보 받기」를 누르면 제외한 후보를 피해 새로 제안합니다.</p>}
      {ask.cards && ask.cards.length > 0 && (
        <div className="ghosts">
          {ask.cards.map((card) => <CandidateCard key={card.id} idea={card} labelled={target.do !== 'add' && !(card.way && card.parts.length === 1)} onPick={(idea) => pick(ask, idea)} onDecline={(why) => decline(ask, card, why)} />)}
        </div>
      )}
    </>
  )
}

function Waiting({ title, since, onStop }: { title: string; since: number; onStop: () => void }) {
  const [now, setNow] = useState(since)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.round((now - since) / 1000))
  return (
    <div className="ghosts waiting">
      <article className="ghost" role="status"><b>{title}</b><p>기다리는 동안 기획을 계속 고쳐도 됩니다. {seconds}초</p><div className="ghost-row"><button className="btn sm" onClick={onStop}>중지</button></div></article>
      <article className="ghost" aria-hidden="true" /><article className="ghost" aria-hidden="true" />
    </div>
  )
}

const EXAMPLES = { who: '예: 야간 청소원이', does: '예: 분실물을 쓸어 담으며', but: '예: 첫차가 들어올 때까지 버틴다' }

/** 한 줄 소개도 없으면 지어내지 않고 먼저 묻는다. 답은 한 줄 소개에 들어간다. */
function Questions({ onDone }: { onDone: () => void }) {
  const { edit } = usePlan()
  const [answers, setAnswers] = useState({ who: '', does: '', but: '' })
  const isEmpty = !Object.values(answers).some((one) => one.trim())
  return (
    <form className="ai-asks" onSubmit={(event) => {
      event.preventDefault()
      if (isEmpty) return
      edit((plan) => ({ ...plan, intro: { ...plan.intro, who: answers.who.trim(), does: answers.does.trim(), but: answers.but.trim() } }), '한 줄 소개')
      onDone()
    }}>
      <p>아직 기획 내용이 적어 먼저 몇 가지를 묻습니다. 하나만 답해도 됩니다. 답은 한 줄 소개에 들어갑니다.</p>
      {INTRO_QUESTIONS.map(({ field, question }, at) => (
        <label key={field}>{question}<input className="text-input" autoFocus={at === 0} placeholder={EXAMPLES[field]} value={answers[field]} onKeyDown={(event) => event.stopPropagation()} onChange={(event) => { const { value } = event.target; setAnswers((before) => ({ ...before, [field]: value })) }} /></label>
      ))}
      <button className="btn sm" disabled={isEmpty}>답하고 후보 받기</button>
    </form>
  )
}
