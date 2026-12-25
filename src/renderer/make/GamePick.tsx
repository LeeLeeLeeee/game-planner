import type { GameLink } from '../../shared/game'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'

/** 이미 있는 게임을 골라 기획에 잇는다. */
export function GamePick({ close }: { close: () => void }) {
  const { plan, edit } = usePlan()
  const { games, link, setProblem } = useGame()
  const put = (game: GameLink | null, label: string): void => {
    setProblem(null)
    edit((before) => ({ ...before, game }), label)
    close()
  }
  const pick = async (): Promise<void> => {
    const answer = await window.planner.pickGame()
    if (!answer) return
    if (answer.ok) put(answer.picked, '게임 연결')
    else {
      setProblem(answer.reason)
      close()
    }
  }
  return (
    <>
      <h3>기존 게임 연결하기</h3>
      <p className="dim-text">기획판은 게임 파일을 읽기만 합니다.</p>
      {games?.map((game) => (
        <button key={game.link.folder} className="mk-game" disabled={game.link.folder === link?.folder} onClick={() => put(game.link, `게임 「${game.name}」 연결`)}>
          <b>{game.name}</b><span>{game.link.folder}</span>
          {game.link.folder === link?.folder && <em>연결된 게임</em>}
          {game.plan && game.plan !== plan.id && <em>다른 기획에서 만든 게임</em>}
        </button>
      ))}
      <div className="mk-row"><button className="btn sm" onClick={() => void pick()}>폴더에서 고르기</button>{plan.game && <button className="text-button" onClick={() => put(null, '게임 연결 끊기')}>연결 끊기</button>}</div>
    </>
  )
}
