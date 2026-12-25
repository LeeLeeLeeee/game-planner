import { CONFIDENCE_LABELS } from '../../shared/genres'
import { findPiece, pieceName } from '../../shared/pieces'
import { CONFIDENCES } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { usePlan } from './context'
import { kindLabel } from './kinds'
import { ConfButton, ConfDot } from './parts'

/** 맨 위 띠: 고른 것이 없으면 다음에 정할 것, 있으면 고른 것과 이어진 것. */
export function Lead() {
  const { plan, next, selected, linking, setLinking, connections, press, select, remove, go, screen } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  if (!ref) {
    return (
      <div className="lead">
        {next && (
          <>
            <small>다음에 정할 것</small>
            <button className="next" onClick={(event) => { event.stopPropagation(); go(next.field && screen === 'intro' ? screen : next.screen, next.piece, next.field) }}>{next.title}</button>
          </>
        )}
        <p>{next?.why}</p>
        <span className="conf-legend">{CONFIDENCES.map((conf) => <span key={conf}><ConfDot conf={conf} />{CONFIDENCE_LABELS[conf]}</span>)}</span>
      </div>
    )
  }
  const joined = [...(connections.get(ref.piece.id)?.keys() ?? [])].flatMap((id) => findPiece(plan, id) ?? [])
  return (
    <div className="lead on" onClick={(event) => event.stopPropagation()}>
      <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>
      <b className="lead-name">{pieceName(ref)}</b>
      <ConfButton kind={ref.kind} piece={ref.piece} />
      <div className="lead-links">
        {linking && <p>연결할 항목을 누르세요. 직접 연결한 항목은 다시 누르면 연결이 끊깁니다.</p>}
        {!linking && !joined.length && <span className="bad-text">연결된 항목 없음</span>}
        {!linking && joined.length > 0 && <span>연결 {joined.length}개</span>}
        {!linking && joined.slice(0, 5).map((other) => <button key={other.piece.id} onClick={() => press(other.piece.id)}>{pieceName(other)}</button>)}
        {!linking && joined.length > 5 && <em>+{joined.length - 5}</em>}
      </div>
      {!linking && <AiButton target={{ do: 'fill', piece: ref.piece.id }} name={pieceName(ref)} label="AI 후보" className="btn sm ai" />}
      <button className={`btn sm ${linking ? 'on' : ''}`} aria-pressed={linking} onClick={() => setLinking(!linking)}>{linking ? '연결 완료' : '연결하기'}</button>
      {ref.kind !== 'loop' && <button className="text-button" onClick={() => remove(ref.piece.id)}>빼기</button>}
      <button className="text-button" onClick={() => select(null)}>닫기</button>
    </div>
  )
}
