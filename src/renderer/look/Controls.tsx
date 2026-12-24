import type { CSSProperties } from 'react'
import { addPiece } from '../../shared/edit'
import { keyClashes, KEY_GROUPS, KEY_ROWS, placedActions, type Device, type KeyClash } from '../../shared/look'
import { active, findPiece } from '../../shared/pieces'
import type { Action } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { ConfDot, PieceBox, PieceText, Plus } from '../plan/parts'
import type { Carry } from '../ui/useCarry'

interface SpotProps { device: Device; spot: string; label?: string; className?: string; style?: CSSProperties; carry: Carry; at: Map<string, Action[]>; clashes: KeyClash[] }

/** 키보드, 마우스, 패드 그림에 하는 일을 끌어 놓는다. */
export function Controls({ carry }: { carry: Carry }) {
  const { plan, add, selected } = usePlan()
  const actions = active(plan.look.actions)
  const picked = selected ? findPiece(plan, selected) : null
  const isPicked = picked?.kind === 'action'
  const key = { device: 'key' as const, carry, at: placedActions(plan, 'key').at, clashes: keyClashes(plan, 'key') }
  const pad = { device: 'pad' as const, carry, at: placedActions(plan, 'pad').at, clashes: keyClashes(plan, 'pad') }
  const clashes = [...key.clashes, ...pad.clashes]
  return (
    <section className="controls">
      <header className="zone-head"><h2>조작</h2><AiButton target={{ do: 'add', kind: 'action' }} name="행동" /><Plus label="행동" onClick={() => add('action')} />
        {clashes.length > 0
          ? <span className="bad-text" role="alert">{clashes.map(({ spot, actions: both }) => `${spot}: ${both.map((one) => one.name || '이름 없음').join(', ')}`).join(' / ')} 겹침</span>
          : <span className="spec">{isPicked ? '빈 자리를 누르면 고른 일이 그리로 갑니다' : '하는 일을 끌어 놓거나, 빈 자리를 눌러 바로 적습니다'}</span>}
      </header>
      <AiDock at="controls" />
      <div className={`action-list ${carry.isOver('action-list', 'list') ? 'drop-here' : ''}`} data-drop="action-list" data-drop-id="list">
        {actions.map((action) => <ActionChip key={action.id} action={action} carry={carry} />)}
        {!actions.length && <p className="dim-text">플레이어가 버튼으로 하는 일을 적습니다.</p>}
      </div>
      <div className="devices">
        <Keyboard {...key} />
        <Mouse {...key} />
        <Pad {...pad} />
      </div>
    </section>
  )
}

function ActionChip({ action, carry }: { action: Action; carry: Carry }) {
  const isFree = !action.key && !action.pad
  return (
    <PieceBox id={action.id} className={`action-chip ${isFree ? 'free' : ''} ${carry.carried === action.id ? 'dragged' : ''}`} onPointerDown={(event) => carry.begin(event, action.id, action.name || '이름 없음', ['key', 'pad'])}>
      <i className="grip" aria-hidden="true" /><ConfDot conf={action.conf} /><PieceText kind="action" piece={action} field="name" placeholder="무엇을 하나" />
      {action.key && <kbd>{action.key}</kbd>}{action.pad && <kbd className="pad-key">{action.pad}</kbd>}
      {isFree && <small>버튼 없음</small>}
      {action.ability && <small className="gold">얻음</small>}
    </PieceBox>
  )
}

/** 키 하나. 빈 자리를 누르면 고른 일을 놓거나 새 일을 적는다. */
function Spot({ device, spot, label = spot, className = '', style, carry, at, clashes }: SpotProps) {
  const { plan, selected, set, create } = usePlan()
  const mine = at.get(spot) ?? []
  const isClash = clashes.some((one) => one.spot === spot || (KEY_GROUPS[one.spot]?.includes(spot) && mine.length > 0))
  const isHeld = [...at.keys()].some((name) => KEY_GROUPS[name]?.includes(spot))
  const press = (event: React.MouseEvent): void => {
    event.stopPropagation()
    if (mine.length) return
    const picked = selected ? findPiece(plan, selected) : null
    const values = device === 'key' ? { key: spot } : { pad: spot }
    if (picked?.kind === 'action') set('action', picked.piece.id, values)
    else create('action', (before) => addPiece(before, 'action', values), '행동 더하기')
  }
  return (
    <div className={`key ${className} ${mine.length ? 'has' : ''} ${isHeld ? 'held' : ''} ${isClash ? 'clash' : ''} ${carry.isOver(device, spot) ? 'drop-here' : ''}`} style={style} data-drop={device} data-drop-id={spot} onClick={press}>
      {mine.length ? <small>{label}</small> : <button aria-label={`${spot}에 하는 일 놓기`}>{label}</button>}
      {mine.map((action) => (
        <PieceBox key={action.id} id={action.id} className="key-action" onPointerDown={(event) => carry.begin(event, `${device}:${action.id}`, action.name || '이름 없음', [device, 'action-list'])}>
          <PieceText kind="action" piece={action} field="name" placeholder="무엇을" />
        </PieceBox>
      ))}
    </div>
  )
}

type DeviceProps = Omit<SpotProps, 'spot' | 'label' | 'className' | 'style'>

function Keyboard(props: DeviceProps) {
  return (
    <div className="keyboard" aria-label="키보드">
      {KEY_ROWS.map((row, i) => (
        <div className="key-row" key={i}>
          {row.map(([name, width = 1]) => <Spot key={name} {...props} spot={name} style={{ flexGrow: width, flexBasis: 0 }} />)}
          {i === 3 && <Spot {...props} spot="WASD" label="W A S D 함께" className="group" style={{ flexGrow: 2.2, flexBasis: 0 }} />}
          {i === 4 && <Spot {...props} spot="방향키" label="← ↑ ↓ → 방향키" className="group" style={{ flexGrow: 3.4, flexBasis: 0 }} />}
        </div>
      ))}
    </div>
  )
}

const Mouse = (props: DeviceProps) => (
  <div className="mouse" aria-label="마우스">
    <Spot {...props} spot="마우스 왼쪽" label="왼쪽" className="m-left" />
    <Spot {...props} spot="마우스 휠" label="휠" className="m-wheel" />
    <Spot {...props} spot="마우스 오른쪽" label="오른쪽" className="m-right" />
    <Spot {...props} spot="마우스 움직이기" label="움직이기" className="m-move" />
  </div>
)

const PAD_PLACES: Record<string, string> = { LT: 'lt', LB: 'lb', RT: 'rt', RB: 'rb', '왼쪽 스틱': 'ls', 십자키: 'dp', Select: 'se', Start: 'st', Y: 'y', X: 'x', B: 'b', A: 'a', '오른쪽 스틱': 'rs' }

const Pad = (props: DeviceProps) => (
  <div className="gamepad" aria-label="패드">
    {Object.entries(PAD_PLACES).map(([spot, place]) => <Spot key={spot} {...props} spot={spot} className={`p-${place}`} style={{ gridArea: place }} />)}
  </div>
)
