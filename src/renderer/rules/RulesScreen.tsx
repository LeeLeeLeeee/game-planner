import { useRef } from 'react'
import { SYSTEM_KIND_LABELS } from '../../shared/genres'
import { quoted } from '../../shared/korean'
import { addLink, removeLink } from '../../shared/links'
import { active, findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import { SYSTEM_KINDS, type SystemKind } from '../../shared/plan'
import { addFlow, flowTray, moveOpening } from '../../shared/rules'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { Glyph } from '../art/Glyph'
import { Detail } from '../detail/Detail'
import { SYSTEM_GLYPHS } from '../plan/kinds'
import { RefMark } from '../plan/LinkChips'
import { usePlan } from '../plan/context'
import { Plus } from '../plan/parts'
import { Workspace } from '../plan/Workspace'
import { useCarry, type Carry } from '../ui/useCarry'
import { Group } from '../world/Tray'
import { Growth } from './Growth'
import { RuleBoard } from './RuleBoard'
import './rules.css'

const KIND_LINES: Record<SystemKind, string> = {
  fight: '맞서고 막는 일', resource: '모으고 쓰는 것', time: '흐르거나 모자라는 때', growth: '세지거나 할 수 있는 일이 느는 것',
  win: '어떻게 되면 이기나', lose: '어떻게 되면 지나', keep: '판이 끝나도 남는 것', relation: '사람과 가까워지고 멀어지는 것'
}

/** 규칙과 성장: 무엇이 들고 나고, 무엇이 언제 열리나. */
export function RulesScreen() {
  const { plan, edit, add } = usePlan()
  const pointer = useRef({ x: 0, y: 0 })
  const systems = active(plan.rules.systems)
  const carry = useCarry((id, { group, id: to }) => {
    if (group === 'board') {
      const kind = SYSTEM_KINDS.find((one) => `kind:${one}` === id)
      const field = document.querySelector('.rule-field')?.getBoundingClientRect()
      if (!kind || !field) return
      const at = (value: number, start: number, size: number): number => Math.max(10, Math.min(90, Math.round(((value - start) / size) * 100)))
      add('system', undefined, { kind, x: at(pointer.current.x, field.left, field.width), y: at(pointer.current.y, field.top, field.height) })
      return
    }
    if (group === 'column') return edit((before) => moveOpening(before, id, to === 'none' ? null : to), '얻는 때 옮기기')
    if (group === 'flow-out') return edit((before) => addFlow(before, to, id), '나가는 것 잇기')
    if (group === 'flow-in') return edit((before) => addFlow(before, id, to), '들어오는 것 잇기')
    edit((before) => addLink(before, to, id), '규칙에 잇기')
  })
  return (
    <Workspace className="rules-work">
      <div className="rules-body" onPointerMove={(event) => { pointer.current = { x: event.clientX, y: event.clientY } }}>
        <div className="rules-main">
          <header className="zone-head"><h2>들고 남</h2><AiButton target={{ do: 'add', kind: 'system' }} name="규칙" /><Plus label="규칙" onClick={() => add('system')} /><span className="spec">{systems.length > 1 ? '카드 가장자리의 점을 다른 카드로 끌면 화살표가 생깁니다. 화살표가 들어가면 늘고, 나가면 줄어듭니다' : ''}</span></header>
          <AiDock at="rules" />
          <RuleBoard systems={systems} carry={carry} />
          <Growth carry={carry} />
        </div>
        <RulesSide carry={carry} />
        {carry.ghost}
      </div>
    </Workspace>
  )
}

/** 고른 것의 자세한 칸, 판에 놓을 규칙의 종류, 규칙에 이을 것. */
function RulesSide({ carry }: { carry: Carry }) {
  const { plan, selected, connections, linking, press, edit, add } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  const target = ref?.kind === 'system' ? ref.piece : null
  const here = active(plan.rules.systems)
  const hasRules = here.some((system) => system.name)
  const isResource = target?.kind === 'resource'

  const chip = (one: PieceRef) => {
    const { id } = one.piece
    const name = pieceName(one)
    const isOn = target !== null && connections.get(target.id)?.has(id) === true
    const onClick = (): void => {
      if (!target || linking) press(id)
      else if (isOn) edit((before) => removeLink(before, target.id, id), `「${name}」 끊기`)
      else edit((before) => (isResource ? addFlow(before, id, target.id) : addLink(before, target.id, id)), `${quoted(name, '을', '를')} 규칙에 잇기`)
    }
    return (
      <button key={id} className={`tray-chip ${isOn ? 'on' : ''} ${carry.carried === id ? 'dragged' : ''}`} aria-pressed={target ? isOn : undefined} title={name} onPointerDown={(event) => carry.begin(event, id, name, ['flow-in', 'flow-out', 'rule'])} onClick={onClick}>
        <RefMark item={one} size={14} /><span>{name}</span>
      </button>
    )
  }
  return (
    <aside className="world-tray rules-side" aria-label="판에 놓을 것" onClick={(event) => event.stopPropagation()}>
      {(ref?.kind === 'system' || ref?.kind === 'step' || ref?.kind === 'action') && <Detail />}
      {!target && (
        <>
          <h2>이 게임에 있는 것만 놓기</h2>
          <div className="rule-kinds">
            {SYSTEM_KINDS.map((kind) => (
              <button key={kind} className={here.some((system) => system.kind === kind) ? 'has' : ''} onPointerDown={(event) => carry.begin(event, `kind:${kind}`, SYSTEM_KIND_LABELS[kind], ['board'])} onClick={() => add('system', undefined, { kind })}>
                <Glyph name={SYSTEM_GLYPHS[kind]} size={18} /><span><b>{SYSTEM_KIND_LABELS[kind]}</b>{KIND_LINES[kind]}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {hasRules && (
        <>
          <h2>규칙에 이을 것</h2>
          <p className="dim-text">{target ? `누르면 ${quoted(target.name || '이 규칙', isResource ? '으로' : '과', isResource ? '로' : '와')} ${isResource ? '들어옵니다.' : '이어집니다.'}` : '자원 카드의 「들어옴」이나 「나감」에 끌어다 놓습니다.'}</p>
          {flowTray(plan).map((group) => <Group key={group.key} name={group.name} refs={group.refs} chip={chip} />)}
        </>
      )}
    </aside>
  )
}
