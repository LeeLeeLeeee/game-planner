import { useState } from 'react'
import { VIEW_LABELS } from '../../shared/genres'
import { newGameRequest } from '../../shared/handoff'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { Popover } from '../ui/Popover'
import { GamePick } from './GamePick'

/** 아직 게임이 없는 기획. 할 일은 게임 하나를 만드는 것뿐이다. */
export function StartGame() {
  const { plan } = usePlan()
  const { opening, openWorkbench, setProblem } = useGame()
  const [isSent, setSent] = useState(false)
  const { look, title } = plan
  const start = async (): Promise<void> => {
    try {
      const built = newGameRequest(plan, await window.planner.newGameFolder(title))
      if (built.ok) setSent(await openWorkbench(built.request))
      else setProblem(built.reason)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    }
  }
  return (
    <div className="mk-start" onClick={(event) => event.stopPropagation()}>
      <h2>이 기획으로 게임을 만듭니다</h2>
      <p>「{title || '이름 없는 게임'}」, 화면 {look.width}×{look.height}, {VIEW_LABELS[look.view]}</p>
      <div className="mk-row">
        <button className="btn pri" disabled={opening !== null} onClick={() => void start()}>{opening ? 'Workbench 여는 중' : '새 게임 만들기'}</button>
        <Popover className="mk-games" buttonClass="text-button" label="이미 있는 게임 잇기">{(close) => <GamePick close={close} />}</Popover>
      </div>
      <p className="dim-text">{isSent ? 'Workbench에 채워 두었습니다. 거기서 만들기를 누르면 이 화면에 저절로 이어집니다.' : 'Workbench가 이름, 화면 크기, 보는 방향을 채워 열립니다. 만드는 것은 거기서 누릅니다.'}</p>
    </div>
  )
}
