import { useState, type KeyboardEvent } from 'react'
import { DECLINE_REASONS, type Idea, type IdeaPart } from '../../shared/ideas'

interface Props {
  idea: Idea
  /** 칸 이름을 모두 보인다. 더하기의 이름과 한 줄은 이름표가 없어도 안다. */
  labelled: boolean
  onPick: (idea: Idea) => void
  onDecline: (why: string) => void
}

/** 아직 기획에 없는 후보 하나. 정한 것과 헷갈리지 않게 점선에 흐린 글로 보인다. */
export function CandidateCard({ idea, labelled, onPick, onDecline }: Props) {
  const [mode, setMode] = useState<'read' | 'edit' | 'decline'>('read')
  if (mode === 'edit') return <EditCard parts={idea.parts} onPick={(parts) => onPick({ ...idea, parts })} onBack={() => setMode('read')} />
  const texts = idea.parts.filter((part) => !part.options)
  const choices = idea.parts.filter((part) => part.options)
  return (
    <article className="ghost">
      {idea.way && <p className="ghost-way">{idea.way}</p>}
      {texts.map((one, at) => <p key={one.field} className={at === 0 ? 'ghost-name' : ''}>{labelled && <small>{one.label} </small>}{one.text}</p>)}
      {choices.length > 0 && <p className="ghost-choices">{choices.map((one) => <small key={one.field} title={one.label}>{one.text}</small>)}</p>}
      {mode === 'read' && (
        <>
          <dl>
            {idea.basis && <><dt>근거</dt><dd>{idea.basis}</dd></>}
            {idea.cost && <><dt>{idea.way ? '빠진 내용' : '부담'}</dt><dd>{idea.cost}</dd></>}
          </dl>
          <div className="ghost-row">
            <button className="btn sm" onClick={() => onPick(idea)}>고르기</button>
            <button className="text-button" onClick={() => setMode('edit')}>수정해서 넣기</button>
            <button className="text-button" onClick={() => setMode('decline')}>제외하기</button>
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

function EditCard({ parts, onPick, onBack }: { parts: IdeaPart[]; onPick: (parts: IdeaPart[]) => void; onBack: () => void }) {
  const [draft, setDraft] = useState(parts)
  const isEmpty = draft.every((one) => one.options || !one.text.trim())
  const change = (field: string, text: string): void => setDraft((before) => before.map((old) => (old.field === field ? { ...old, text } : old)))
  const put = (): void => {
    if (!isEmpty) onPick(draft.map((one) => ({ ...one, text: one.text.trim() })))
  }
  return (
    <article className="ghost editing">
      {draft.map((one, at) => (
        <label key={one.field} className={one.options ? 'choice' : ''}>
          {one.label}
          {one.options
            ? <select value={one.text} onChange={(event) => change(one.field, event.target.value)}>{one.options.map((option) => <option key={option}>{option}</option>)}</select>
            : <textarea rows={one.text.length > 24 ? 2 : 1} autoFocus={at === 0} value={one.text} onKeyDown={keysFor(put, onBack)} onChange={(event) => change(one.field, event.target.value)} />}
        </label>
      ))}
      <div className="ghost-row">
        <button className="btn sm" disabled={isEmpty} onClick={put}>이대로 넣기</button>
        <button className="text-button" onClick={onBack}>취소</button>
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
      <span>왜 제외하나요? 다음 후보에 반영합니다.</span>
      {DECLINE_REASONS.map((why) => <button key={why} className="chip" onClick={() => onDecline(why)}>{why}</button>)}
      <input className="text-input" aria-label="제외 이유 직접 입력" placeholder="직접 입력하고 Enter" value={own} onChange={(event) => setOwn(event.target.value)} onKeyDown={keysFor(send, onBack)} />
      <button className="text-button" onClick={onBack}>취소</button>
    </div>
  )
}
