import { useState, type KeyboardEvent } from 'react'

/** 카드에 보이는 글 한 칸. */
export interface CardText {
  field: string
  label: string
  text: string
}

interface Props {
  texts: CardText[]
  basis: string
  cost: string
  onPick: (texts: CardText[]) => void
  onDecline: (why: string) => void
}

const REASONS = ['이 게임 느낌이 아님', '만들기 벅참', '이미 비슷한 것이 있음']

/** 아직 기획에 없는 후보 하나. 정한 것과 헷갈리지 않게 점선에 흐린 글로 보인다. */
export function CandidateCard({ texts, basis, cost, onPick, onDecline }: Props) {
  const [mode, setMode] = useState<'read' | 'edit' | 'decline'>('read')
  if (mode === 'edit') return <EditCard texts={texts} onPick={onPick} onBack={() => setMode('read')} />
  const [head, ...rest] = texts
  return (
    <article className="ghost">
      <b>{head?.text}</b>
      {rest.map((one) => <p key={one.field}>{rest.length > 1 && <small>{one.label} </small>}{one.text}</p>)}
      {mode === 'read' && (
        <>
          <dl>
            <dt>기댄 것</dt><dd>{basis}</dd>
            <dt>포기</dt><dd>{cost}</dd>
          </dl>
          <div className="ghost-row">
            <button className="btn sm" onClick={() => onPick(texts)}>고르기</button>
            <button className="text-button" onClick={() => setMode('edit')}>고쳐서 넣기</button>
            <button className="text-button" onClick={() => setMode('decline')}>이건 아님</button>
          </div>
        </>
      )}
      {mode === 'decline' && <Reasons onDecline={onDecline} onBack={() => setMode('read')} />}
    </article>
  )
}

/** 적는 동안의 키가 판의 단축키(Esc로 고른 것 풀기 등)로 가지 않게 한다. */
function keysFor(onEnter: () => void, onEscape: () => void): (event: KeyboardEvent) => void {
  return (event) => {
    event.stopPropagation()
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') onEscape()
    if (event.key !== 'Enter') return
    event.preventDefault()
    onEnter()
  }
}

function EditCard({ texts, onPick, onBack }: { texts: CardText[]; onPick: (texts: CardText[]) => void; onBack: () => void }) {
  const [draft, setDraft] = useState(texts)
  const isEmpty = draft.every((one) => !one.text.trim())
  const put = (): void => {
    if (!isEmpty) onPick(draft.map((one) => ({ ...one, text: one.text.trim() })))
  }
  return (
    <article className="ghost editing">
      {draft.map((one, at) => (
        <label key={one.field}>
          {one.label}
          <textarea rows={2} autoFocus={at === 0} value={one.text} onKeyDown={keysFor(put, onBack)} onChange={(event) => {
            const text = event.target.value
            setDraft((before) => before.map((old) => (old.field === one.field ? { ...old, text } : old)))
          }} />
        </label>
      ))}
      <div className="ghost-row">
        <button className="btn sm" disabled={isEmpty} onClick={put}>이대로 넣기</button>
        <button className="text-button" onClick={onBack}>그만두기</button>
      </div>
    </article>
  )
}

function Reasons({ onDecline, onBack }: { onDecline: (why: string) => void; onBack: () => void }) {
  const [own, setOwn] = useState('')
  const send = (): void => {
    if (own.trim()) onDecline(own.trim())
  }
  return (
    <div className="ghost-why">
      <span>왜 아닌가요? 다음 후보가 피합니다.</span>
      {REASONS.map((why) => <button key={why} className="chip" onClick={() => onDecline(why)}>{why}</button>)}
      <input className="text-input" aria-label="까닭 직접 적기" placeholder="직접 적고 Enter" value={own} onChange={(event) => setOwn(event.target.value)} onKeyDown={keysFor(send, onBack)} />
      <button className="text-button" onClick={onBack}>그만두기</button>
    </div>
  )
}
