import { useState } from 'react'
import { SYSTEM_KIND_LABELS } from '../../shared/genres'
import { removeLink } from '../../shared/links'
import { activePieces, pieceName, updatePiece, type PieceRef } from '../../shared/pieces'
import type { Link, System } from '../../shared/plan'
import { addFlow, changeLink, flowsOf, oneSided, turnFlow } from '../../shared/rules'
import { Glyph } from '../art/Glyph'
import { SystemKindPick } from '../detail/pickers'
import { usePlan } from '../plan/context'
import { SYSTEM_GLYPHS } from '../plan/kinds'
import { ConfDot, PieceText } from '../plan/parts'
import { EditableText } from '../ui/EditableText'
import { NodeCanvas } from '../ui/NodeCanvas'
import type { Carry } from '../ui/useCarry'
import { useSize } from '../ui/useSize'

const CARD = { width: 172, height: 88 }
const NOTE = { width: 120, height: 28 }
const HEIGHT = 440

/** 규칙의 카드와, 그 사이로 들고 나는 화살표. */
export function RuleBoard({ systems, carry }: { systems: System[]; carry: Carry }) {
  const { plan, edit, selected, linking } = usePlan()
  const [box, room] = useSize()
  const [made, setMade] = useState({ id: '', from: '', token: 0 })
  const pieces = activePieces(plan)
  const byId = new Map(systems.map((system) => [system.id, system]))
  const picked = selected && !linking ? byId.get(selected) : undefined
  const links = plan.links.filter((link) => byId.has(link.a) && byId.has(link.b))
  const field = { width: room.width, height: HEIGHT }
  const place = (percent: number, size: number, all: number): number => Math.max(0, Math.min(all - size, (percent / 100) * all - size / 2))
  const percent = (at: number, size: number, all: number): number => Math.round(((Math.max(0, Math.min(all - size, at)) + size / 2) / all) * 1000) / 10

  const join = (a: string, b: string): void => {
    let id = ''
    edit((before) => {
      const next = addFlow(before, a, b)
      id = next.links.find((link) => (link.a === a && link.b === b) || (link.a === b && link.b === a))?.id ?? ''
      return next
    }, '흐름 연결')
    setMade(({ token }) => ({ id, from: a, token: token + 1 }))
  }
  const wireClass = ({ a, b, flow }: Link): string => `${flow ? `flows ${flow}` : 'plain'} ${selected && byId.has(selected) ? (a === selected || b === selected ? 'near' : 'dim') : ''}`

  return (
    <div className={`rule-field ${carry.isOver('board', 'board') ? 'drop-here' : ''}`} ref={box} style={{ minHeight: HEIGHT }} data-drop="board" data-drop-id="board">
      <svg className="flow-heads" aria-hidden="true">
        <defs>
          {['', '-near'].map((tone) => <marker key={tone} id={`flow-head${tone}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="15" markerHeight="15" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" /></marker>)}
        </defs>
      </svg>
      {room.width > 0 && systems.length > 0 && (
        <NodeCanvas
          nodes={systems.map(({ id, x, y }) => ({ id, x: place(x, CARD.width, field.width), y: place(y, CARD.height, field.height) }))}
          wires={links.map((link) => ({ id: link.id, a: link.a, b: link.b, className: wireClass(link), twoRows: link.flow === 'both' }))}
          card={CARD}
          field={field}
          drop="rule"
          markSize={links.some((link) => link.flow === 'both') ? { ...NOTE, height: 48 } : NOTE}
          grown={picked ? { id: picked.id, content: <PickedRule key={picked.id} system={picked} flows={flowsOf(plan, picked.id, pieces)} side={oneSided(plan, picked)} carry={carry} /> } : null}
          nodeClass={(id) => (carry.isOver('rule', id) ? 'over' : '')}
          onMove={(id, x, y) => edit((before) => updatePiece(before, 'system', id, { x: percent(x, CARD.width, field.width), y: percent(y, CARD.height, field.height) }), '위치 옮기기')}
          onLink={join}
          wireMark={(id, angle) => {
            const link = links.find((one) => one.id === id)
            return link && <FlowNote link={link} from={byId.get(link.a)?.name ?? ''} to={byId.get(link.b)?.name ?? ''} angle={angle} focusFrom={made.from} focusToken={made.id === id ? made.token : 0} />
          }}
        >
          {(id) => {
            const system = byId.get(id)
            return system && <RuleCard system={system} flows={flowsOf(plan, id, pieces)} side={oneSided(plan, system)} carry={carry} />
          }}
        </NodeCanvas>
      )}
      {!systems.length && <p className="rule-empty">무엇이 늘고 줄어드는지 한눈에 볼 수 있습니다.<br />오른쪽에서 이 게임에 필요한 규칙을 끌어다 놓으세요.</p>}
    </div>
  )
}

/** 화살표 위의 글: 무엇이 얼마나. */
function FlowNote({ link, from, to, angle, focusFrom, focusToken }: { link: Link; from: string; to: string; angle: number; focusFrom: string; focusToken: number }) {
  const { edit } = usePlan()
  const name = `${from}, ${to}`
  const both = link.flow === 'both'
  const amount = (reverse: boolean) => {
    const field = reverse ? 'reverseNote' : 'note'
    const shared = both && !reverse && link.reverseNote === undefined
    const label = shared ? `${from} ↔ ${to}` : reverse ? `${to} → ${from}` : `${from} → ${to}`
    const focus = (reverse ? link.b : link.a) === focusFrom
    return (
      <span className="flow-amount" title={label}>
        {both && <span aria-hidden="true" style={{ transform: `rotate(${angle + (reverse ? Math.PI : 0)}rad)` }}>{shared ? '↔' : '→'}</span>}
        <EditableText value={link[field] ?? ''} placeholder="얼마나?" focusToken={focus ? focusToken : 0} onCommit={(note) => edit((before) => changeLink(before, link.id, { [field]: note }), '증감량 적기')} />
      </span>
    )
  }
  return (
    <span className={`flow-note ${link.note || link.reverseNote ? '' : 'blank'}`} onClick={(event) => event.stopPropagation()}>
      <span>{amount(false)}{both && amount(true)}</span>
      <span className="flow-tools">
        <button aria-label={`${name}: ${link.flow === 'to' ? '방향 뒤집기' : '한 방향으로 바꾸기'}`} title={link.flow === 'to' ? '방향 뒤집기' : '한 방향으로 바꾸기'} onClick={() => edit((before) => turnFlow(before, link.id), '화살표 방향 바꾸기')}>⇄</button>
        <button aria-label={`${name} 끊기`} title="끊기" onClick={() => edit((before) => removeLink(before, link.a, link.b), '흐름 끊기')}>✕</button>
      </span>
    </span>
  )
}

interface CardProps { system: System; flows: { in: PieceRef[]; out: PieceRef[] }; side: 'in' | 'out' | null; carry: Carry }

/** 자원 카드의 들고 나는 줄. 여기에 끌어 놓으면 이어진다. */
function Flows({ system: { id }, flows, side, carry }: CardProps) {
  const row = (way: 'in' | 'out', label: string, warn: boolean) => {
    const names = flows[way].map(pieceName).join(', ')
    return (
      <p className={`${carry.isOver(`flow-${way}`, id) ? 'drop-here' : ''} ${warn ? 'warn' : ''}`} data-drop={`flow-${way}`} data-drop-id={id} title={names}>
        <small>{label}</small><span>{names || (warn ? '없음' : '')}</span>
      </p>
    )
  }
  return <div className="rule-flows">{row('in', '획득', side === 'out')}{row('out', '소모', side === 'in')}</div>
}

function RuleCard(props: CardProps) {
  const { system } = props
  const { kind } = system
  return (
    <div className={`rule-card ${kind}`}>
      <header><Glyph name={SYSTEM_GLYPHS[kind]} size={17} /><b><PieceText kind="system" piece={system} field="name" placeholder={SYSTEM_KIND_LABELS[kind]} /></b><ConfDot conf={system.conf} /></header>
      {kind === 'resource'
        ? <Flows {...props} />
        : <p className="rule-line" title={system.line}><small>{SYSTEM_KIND_LABELS[kind]}</small> {system.line}</p>}
    </div>
  )
}

/** 고른 규칙을 크게 펼친 카드. 그림을 누르면 종류를 고른다. */
function PickedRule(props: CardProps) {
  const { system } = props
  const { kind } = system
  const { select } = usePlan()
  const [open, setOpen] = useState(false)
  return (
    <div className="unit-card rule-open">
      <header>
        <button className="face" aria-label={`종류: ${SYSTEM_KIND_LABELS[kind]}`} aria-expanded={open} title="누르면 종류를 고릅니다" onClick={(event) => { event.stopPropagation(); setOpen(!open) }}><Glyph name={SYSTEM_GLYPHS[kind]} size={20} /></button>
        <b><PieceText kind="system" piece={system} field="name" placeholder={SYSTEM_KIND_LABELS[kind]} /></b>
        <button className="cross" aria-label="카드 접기" title="카드 접기" onClick={(event) => { event.stopPropagation(); select(null) }}>✕</button>
      </header>
      <div className="unit-more" onClick={(event) => event.stopPropagation()}>
        {open && <SystemKindPick system={system} />}
        <p><PieceText kind="system" piece={system} field="line" placeholder="어떻게 작동하나요?" /></p>
        {kind === 'resource' && <Flows {...props} />}
      </div>
    </div>
  )
}
