import { findings, type Finding } from '../../shared/checks'
import { putBack, removeReview } from '../../shared/edit'
import { removeDeclined } from '../../shared/ideas'
import { drawer, pieceName } from '../../shared/pieces'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'
import { kindLabel } from './kinds'
import { usePlan } from './context'
import type { SessionView } from './session'

interface Props {
  view: SessionView
  onHome: () => void
  onUndo: () => void
  onRedo: () => void
}

export function TopBar({ view, onHome, onUndo, onRedo }: Props) {
  const { plan, today } = usePlan()
  const found = findings(plan, today)
  const out = drawer(plan)
  return (
    <header className="top">
      <button className="brand" onClick={onHome} title="모든 기획"><i className="logo" /><span>게임 기획판</span></button>
      <span className="top-title">{plan.title || '이름 없는 게임'}</span>
      <span className="saved" role="status">{saveText(view)}</span>
      <div className="top-right">
        <Popover className="review-menu" label={<>다시 볼 것 <b className={found.length ? 'gold' : ''}>{found.length}</b></>}>
          {(close) => <ReviewList found={found} close={close} />}
        </Popover>
        {out.length + plan.declined.length > 0 && (
          <Popover className="drawer-menu" label={<>서랍 <b>{out.length + plan.declined.length}</b></>}>{() => <DrawerList />}</Popover>
        )}
        <button className="btn icon" disabled={!view.undo} onClick={onUndo} aria-label="되돌리기" title={view.undo ? `되돌리기: ${view.undo}` : '되돌릴 것이 없음'}><Icon name="undo" /></button>
        <button className="btn icon" disabled={!view.redo} onClick={onRedo} aria-label="다시 하기" title={view.redo ? `다시 하기: ${view.redo}` : '다시 할 것이 없음'}><Icon name="redo" /></button>
      </div>
    </header>
  )
}

function saveText({ saving, error, conflict }: SessionView): string {
  if (error || conflict) return '저장 안 됨'
  return saving ? '저장하는 중' : '저장됨'
}

function ReviewList({ found, close }: { found: Finding[]; close: () => void }) {
  const { edit, go } = usePlan()
  const visit = (finding: Finding): void => {
    const { review } = finding
    if (review) edit((plan) => removeReview(plan, review), '다시 볼 것 봄')
    go(finding.screen, finding.piece)
    close()
  }
  return (
    <>
      <h3>다시 볼 것</h3>
      {!found.length && <p className="dim-text">지금은 없습니다. 고친 것 때문에 어긋나는 곳이 생기면 여기 나옵니다.</p>}
      {found.map((finding) => (
        <button key={finding.id} className={`review ${finding.severe ? 'bad' : ''}`} onClick={() => visit(finding)}>
          <b>{finding.what}</b>
          <span>{finding.why}</span>
        </button>
      ))}
    </>
  )
}

function DrawerList() {
  const { plan, edit } = usePlan()
  const out = drawer(plan)
  return (
    <>
      {out.length > 0 && <><h3>서랍</h3><p className="dim-text">뺀 것은 여기 남습니다. 되살리면 이어진 것도 돌아옵니다.</p></>}
      {out.map((ref) => (
        <div key={ref.piece.id} className="drawer-row">
          <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>
          <span>{pieceName(ref)}</span>
          <button className="btn sm" onClick={() => edit((before) => putBack(before, ref.piece.id), `「${pieceName(ref)}」 되살리기`)}>되살리기</button>
        </div>
      ))}
      {plan.declined.length > 0 && (
        <section className="declined">
          <h3>이건 아님</h3>
          <p className="dim-text">거절한 AI 후보입니다. 다음 후보가 이것과 까닭을 피합니다. 지우면 다시 나올 수 있습니다.</p>
          {plan.declined.map((one) => (
            <div key={`${one.kind}:${one.text}`} className="drawer-row two">
              <span>{one.text}<small>{one.why}</small></span>
              <button className="btn sm" onClick={() => edit((before) => removeDeclined(before, one), '거절한 것 지우기')}>지우기</button>
            </div>
          ))}
        </section>
      )}
    </>
  )
}
