import { fitToGame, leaveTodo, type Difference, type GameView } from '../../shared/match'
import { GameArt } from '../game/GameArt'
import { usePlan } from '../plan/context'

/** 기획과 게임이 다른 곳. 기획을 고치거나, 게임을 고칠 일로 남긴다. */
export function Gaps({ view }: { view: GameView }) {
  const fresh = view.differences.filter((gap) => !gap.isTodo)
  const todo = view.differences.filter((gap) => gap.isTodo)
  return (
    <section className="mk-gaps" aria-label="기획과 게임의 차이">
      <h3>기획과 게임의 차이 {fresh.length > 0 && <span>{fresh.length}</span>}</h3>
      {!view.differences.length && <p className="dim-text">파일로 확인할 수 있는 범위에서는 차이가 없습니다.</p>}
      {fresh.map((gap) => <Gap key={gap.id} gap={gap} />)}
      {todo.length > 0 && <h4>할 일로 남긴 항목</h4>}
      {todo.map((gap) => <Gap key={gap.id} gap={gap} />)}
      {view.unknown.length > 0 && (
        <details>
          <summary>파일로 확인할 수 없는 항목 {view.unknown.length}</summary>
          {view.unknown.map((one) => <p key={one.id}><b>{one.what}</b><span>{one.why}</span></p>)}
        </details>
      )}
    </section>
  )
}

export function Gap({ gap }: { gap: Difference }) {
  const { edit, say } = usePlan()
  return (
    <article className={`mk-gap ${gap.isTodo ? 'todo' : ''}`} aria-label={gap.what}>
      {gap.picture && <div className="mk-art"><GameArt picture={gap.picture} /></div>}
      <div>
        <b>{gap.what}</b>
        <p><small>기획</small>{gap.plan}</p>
        <p><small>게임</small>{gap.game}</p>
      </div>
      <div className="mk-row">
        <button className="btn sm" onClick={() => edit((before) => fitToGame(before, gap), `${gap.what}: 기획을 게임에 맞추기`)}>기획을 게임에 맞추기</button>
        {!gap.isTodo && <button className="btn sm" onClick={() => { edit((before) => leaveTodo(before, gap), `${gap.what}: 할 일로 남기기`); say('「제작 분량」의 작업에 넣었습니다') }}>할 일로 남기기</button>}
      </div>
    </article>
  )
}
