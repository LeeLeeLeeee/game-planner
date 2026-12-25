import { useState } from 'react'
import { VIEW_LABELS } from '../../shared/genres'
import { newGameRequest } from '../../shared/handoff'
import { gameSummary } from '../../shared/handoffSummary'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { Popover } from '../ui/Popover'
import { GamePick } from './GamePick'
import { SummaryList } from './SendSheet'

/** 아직 게임이 없는 기획. 할 일은 게임 하나를 만드는 것뿐이다. */
export function StartGame() {
  const { plan } = usePlan()
  const { opening, openWorkbench, setProblem } = useGame()
  const [isSent, setSent] = useState(false)
  const { look, title } = plan
  const ready = newGameRequest(plan, '')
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
      <h2>이 기획으로 게임 만들기</h2>
      {ready.ok ? <SummaryList summary={gameSummary(plan, ready.request)} /> : <p>「{title || '이름 없는 게임'}」, 화면 {look.width}×{look.height}, {VIEW_LABELS[look.view]}</p>}
      <div className="mk-row">
        <button className="btn pri" disabled={opening !== null} onClick={() => void start()}>{opening ? 'Workbench 여는 중' : '새 게임 만들기'}</button>
        <Popover className="mk-games" buttonClass="text-button" label="기존 게임 연결하기">{(close) => <GamePick close={close} />}</Popover>
      </div>
      <p className="dim-text">{isSent ? 'Workbench에서 ‘게임 만들기’를 누르면 새 게임이 이 기획에 자동으로 연결됩니다.' : 'Workbench가 열리면 게임 이름과 주인공 키를 확인하고 ‘게임 만들기’를 누르세요.'}</p>
    </div>
  )
}
