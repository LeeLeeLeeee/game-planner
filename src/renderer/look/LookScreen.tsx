import { useRef } from 'react'
import { josa, quoted } from '../../shared/korean'
import { keyClashes, offScreen, putOnScreen, spotOf, type Device } from '../../shared/look'
import { findPiece, pieceName, updatePiece } from '../../shared/pieces'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { Detail } from '../detail/Detail'
import { useGame } from '../game/context'
import { Gap } from '../make/Gaps'
import { usePlan } from '../plan/context'
import { Workspace } from '../plan/Workspace'
import { useCarry, type Carry } from '../ui/useCarry'
import { Controls } from './Controls'
import { Stage, StageSide } from './Stage'
import { TempoLine } from './TempoLine'
import './look.css'

const isDevice = (text: string): text is Device => text === 'key' || text === 'pad'

/** 화면과 조작: 실제 비율의 화면에서 크기와 키를 끌고, 키보드와 패드 그림에 하는 일을 놓는다. */
export function LookScreen() {
  const { plan, edit, select, say } = usePlan()
  const pointer = useRef({ x: 0, y: 0 })
  const carry = useCarry((carried, spot) => {
    if (spot.group === 'stage') {
      const stage = document.querySelector('.game-view')?.getBoundingClientRect()
      if (!stage) return
      const at = [((pointer.current.x - stage.left) / stage.width) * 100, ((pointer.current.y - stage.top) / stage.height) * 100] as const
      const { plan: next, id } = putOnScreen(plan, carried, ...at)
      edit(() => next, '화면에 놓기')
      select(id)
      return
    }
    const from = (['key', 'pad'] as const).find((device) => carried.startsWith(`${device}:`))
    const id = from ? carried.slice(from.length + 1) : carried
    if (spot.group === 'action-list') {
      if (from) edit((before) => updatePiece(before, 'action', id, { [from]: null }), '버튼에서 빼기')
      return
    }
    const { group, id: key } = spot
    if (!isDevice(group)) return
    const next = updatePiece(plan, 'action', id, { [group]: key })
    edit(() => next, `${josa(key, '으로', '로')} 하기`)
    const clash = keyClashes(next, group).find((one) => one.actions.some((action) => action.id === id))
    if (clash) say(`${clash.actions.map((action) => quoted(action.name || '이름 없음', '', '')).join(', ')}: 같은 버튼을 씁니다`)
  })
  return (
    <Workspace className="look-work">
      <div className="look-body" onPointerMove={(event) => { pointer.current = { x: event.clientX, y: event.clientY } }}>
        <div className="look-main">
          <AiDock at="look" />
          <div className="stage-row"><Stage carry={carry} /><StageSide /></div>
          <Controls carry={carry} />
          <TempoLine />
        </div>
        <LookSide carry={carry} />
        {carry.ghost}
      </div>
    </Workspace>
  )
}

/** 고른 것의 자세한 칸. 고른 것이 없으면 화면에 놓을 것과, 게임과 다른 값. */
function LookSide({ carry }: { carry: Carry }) {
  const { plan, selected, add, edit, select } = usePlan()
  const { view } = useGame()
  const ref = selected ? findPiece(plan, selected) : null
  const isMine = ref?.kind === 'hud' || ref?.kind === 'action' || ref?.kind === 'music'
  const gaps = view?.differences.filter(({ change }) => change.kind === 'screen' || change.kind === 'view' || change.kind === 'hero') ?? []
  const rules = offScreen(plan)
  const lost = ref?.kind === 'action' && ref.piece.key && !spotOf('key', ref.piece.key) ? ref.piece.key : null
  const place = (id: string): void => {
    const next = putOnScreen(plan, id, 0, 0)
    edit(() => next.plan, '화면에 놓기')
    select(next.id)
  }
  return (
    <aside className="world-tray look-side" aria-label="화면에 놓을 것" onClick={(event) => event.stopPropagation()}>
      {isMine && <Detail />}
      {lost && <p className="dim-text">「{lost}」 키는 그림에 없어 목록에만 보입니다.</p>}
      {gaps.length > 0 && <><h2>게임과 다름</h2>{gaps.map((gap) => <Gap key={gap.id} gap={gap} />)}</>}
      <h2>화면에 늘 보이는 것</h2>
      <p className="dim-text">{rules.length ? '화면 위로 끌어다 놓습니다. 누르면 왼쪽 위에 놓입니다.' : '규칙과 자원을 적으면 여기에 나옵니다.'}</p>
      <div className="tray-chips">{rules.map((one) => {
        const name = pieceName(one)
        return <button key={one.piece.id} className={`tray-chip ${carry.carried === one.piece.id ? 'dragged' : ''}`} title={name} onPointerDown={(event) => carry.begin(event, one.piece.id, name, ['stage'])} onClick={() => place(one.piece.id)}><span>{name}</span></button>
      })}</div>
      <div className="look-add"><button className="btn sm" onClick={() => add('hud')}>새로 적기</button><AiButton target={{ do: 'add', kind: 'hud' }} name="늘 보이는 것" /></div>
    </aside>
  )
}
