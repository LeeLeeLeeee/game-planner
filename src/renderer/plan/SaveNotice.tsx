import type { PlanSession, SessionView } from './session'

/** 저장하지 못했거나 밖에서 파일이 바뀌었을 때만 보인다. */
export function SaveNotice({ session, view }: { session: PlanSession; view: SessionView }) {
  if (view.conflict) {
    return (
      <div className="notice" role="alert">
        <p><b>이 기획이 앱 밖에서 바뀌었습니다.</b> 방금 고친 내용은 아직 저장하지 않았습니다.</p>
        <button className="btn sm" onClick={() => session.takeTheirs()}>바뀐 내용 불러오기</button>
        <button className="btn sm" onClick={() => void session.keepMine()}>내가 고친 내용으로 덮어쓰기</button>
      </div>
    )
  }
  if (view.error) {
    return (
      <div className="notice bad" role="alert">
        <p><b>저장하지 못했습니다.</b> {view.error}</p>
        <button className="btn sm" onClick={() => void session.flush()}>다시 저장</button>
      </div>
    )
  }
  if (!view.unreadable) return null
  return <div className="notice bad" role="alert"><p><b>앱 밖에서 바뀐 파일을 읽을 수 없습니다.</b> {view.unreadable}</p></div>
}
