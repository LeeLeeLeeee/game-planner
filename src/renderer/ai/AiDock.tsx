import { useEffect, useRef, useState } from 'react'
import { findPiece, pieceName } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import type { Ask, AskTarget } from './asks'
import { CandidateCard } from './CandidateCard'
import { useAi } from './context'
import { isTooEmpty } from './stub'

export type DockPlace = 'top' | 'trays' | 'foot' | 'level'

/** 띠가 끼어드는 자리. 부른 곳 가까이에 놓는다. */
function placeOf({ target, screen }: Ask): DockPlace {
  if (screen === 'level') return 'level'
  if (target.do !== 'add' && target.do !== 'fill') return 'top'
  if (target.kind === 'item' || target.kind === 'foe') return 'trays'
  return target.kind === 'unit' ? 'foot' : 'top'
}

function titleOf(plan: Plan, target: AskTarget): string {
  if (target.do === 'intro') return '한 줄 소개'
  if (target.do === 'pillar') return '지킬 것'
  if (target.do === 'add') return `${plan.sets.find((set) => set.id === target.setId)?.name || kindLabel(plan, target.kind)} 더하기`
  const ref = findPiece(plan, target.id)
  if (!ref) return kindLabel(plan, target.kind)
  const name = pieceName(ref)
  return `${kindLabel(plan, target.kind)}${name === '이름 없음' ? '' : ` 「${name}」`} 채우기`
}

/** 후보 셋이 놓이는 띠. 판 위에 뜨지 않고 줄 사이에 끼어들어 아무것도 가리지 않는다. */
export function AiDock({ at }: { at: DockPlace }) {
  const { view } = useAi()
  const ask = view.open ? view.asks.get(view.open) : undefined
  if (!ask || placeOf(ask) !== at) return null
  return <Dock key={ask.key} ask={ask} at={at} />
}

function Dock({ ask, at }: { ask: Ask; at: DockPlace }) {
  const { plan } = usePlan()
  const { close, start } = useAi()
  const box = useRef<HTMLElement>(null)
  useEffect(() => box.current?.scrollIntoView({ block: 'nearest' }), [])
  const count = ask.cards?.length ?? 0
  return (
    <section ref={box} className={`ai-dock at-${at}`} aria-label="AI 후보" onClick={(event) => event.stopPropagation()}>
      <header>
        <b>AI 후보</b>
        <span className="ai-title">{titleOf(plan, ask.target)}</span>
        {count > 0 && !ask.running && <span>고르면 「짐작」으로 들어감</span>}
        {ask.cards && !ask.running && <button className="text-button" onClick={() => start(ask.key)}>다른 셋</button>}
        <button className="cross" aria-label="후보 닫기" title="닫아도 받은 후보는 남음" onClick={close}>✕</button>
      </header>
      <Body ask={ask} />
    </section>
  )
}

function Body({ ask }: { ask: Ask }) {
  const { plan } = usePlan()
  const { told, agree, start, stop, pick, decline } = useAi()
  const { target } = ask
  const ref = target.do === 'fill' ? findPiece(plan, target.id) : null
  if (target.do === 'fill' && (!ref || ref.piece.out)) return <p className="ai-line">채울 자리가 없어졌습니다. 서랍에 넣었다면 되살린 뒤 다시 누르세요.</p>
  if (ask.running) return <Waiting since={ask.running.since} onStop={() => stop(ask.key)} />
  if (!ask.cards && !ask.error && isTooEmpty(plan)) return <Questions onDone={() => start(ask.key)} />
  if (!told) {
    return (
      <div className="ai-line">
        <p><b>기획 내용이 Claude에 보내집니다.</b> 내 Claude 구독의 한도를 씁니다. 이 알림은 처음 한 번만 나옵니다.</p>
        <button className="btn sm" onClick={() => agree(ask.key)}>보내고 후보 받기</button>
      </div>
    )
  }
  return (
    <>
      {ask.error && <div className="ai-line bad-text" role="alert"><p>{ask.error}</p><button className="btn sm" onClick={() => start(ask.key)}>다시 하기</button></div>}
      {!ask.error && !ask.cards && <div className="ai-line"><p>멈췄습니다.</p><button className="btn sm" onClick={() => start(ask.key)}>다시 하기</button></div>}
      {!ask.error && ask.cards?.length === 0 && <p className="ai-line">남은 후보가 없습니다. 「다른 셋」을 누르면 거절한 것을 피해서 다시 냅니다.</p>}
      {ask.cards && ask.cards.length > 0 && (
        <div className="ghosts">
          {ask.cards.map((card) => <CandidateCard key={card.texts.map((one) => one.text).join('|')} {...card} onPick={(texts) => pick(ask, card, texts)} onDecline={(why) => decline(ask, card, why)} />)}
        </div>
      )}
    </>
  )
}

function Waiting({ since, onStop }: { since: number; onStop: () => void }) {
  const [now, setNow] = useState(since)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.round((now - since) / 1000))
  return (
    <div className="ghosts waiting">
      <article className="ghost" role="status"><b>서로 다른 셋을 만드는 중</b><p>기다리는 동안 판을 계속 고쳐도 됩니다. {seconds}초</p><div className="ghost-row"><button className="btn sm" onClick={onStop}>멈추기</button></div></article>
      <article className="ghost" aria-hidden="true" /><article className="ghost" aria-hidden="true" />
    </div>
  )
}

const ASKS = [
  { field: 'who', question: '누가 나오나요?', example: '예: 야간 청소원이' },
  { field: 'does', question: '무엇을 하나요?', example: '예: 분실물을 쓸어 담으며' },
  { field: 'but', question: '무엇이 막나요?', example: '예: 첫차가 들어올 때까지 버틴다' }
] as const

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
      <p>아직 아는 것이 적어 먼저 묻습니다. 하나만 답해도 됩니다. 답은 한 줄 소개에 들어갑니다.</p>
      {ASKS.map(({ field, question, example }, at) => (
        <label key={field}>{question}<input className="text-input" autoFocus={at === 0} placeholder={example} value={answers[field]} onKeyDown={(event) => event.stopPropagation()} onChange={(event) => { const { value } = event.target; setAnswers((before) => ({ ...before, [field]: value })) }} /></label>
      ))}
      <button className="btn sm" disabled={isEmpty}>답을 적고 후보 받기</button>
    </form>
  )
}
