import { useState } from 'react'
import { quoted } from '../../shared/korean'
import { active, pieceName, type PieceKind, type PieceRef } from '../../shared/pieces'
import { trayGroups, type WorldTarget } from '../../shared/world'
import { usePlan } from '../plan/context'
import { RefMark } from '../plan/LinkChips'
import type { Carry } from '../ui/useCarry'

const LIMIT = 10

/** 끌어서 놓을 수 있는 곳. 규칙끼리는 잇지 않고, 장소에는 레벨의 단위만 놓는다. */
function dropsOf(kind: PieceKind): WorldTarget[] {
  if (kind === 'unit') return ['law', 'side', 'place']
  return kind === 'law' ? ['side'] : ['law', 'side']
}

interface Props {
  /** 고른 규칙, 세력, 장소. 누른 것이 여기에 이어진다. */
  target: { kind: WorldTarget; id: string; name: string } | null
  carry: Carry
  onJoin: (target: string, id: string) => void
  onCut: (target: string, id: string) => void
}

/** 이을 것의 목록. 아직 안 이어진 것만 먼저 보이고, 나머지는 접어 둔다. */
export function Tray({ target, carry, onJoin, onCut }: Props) {
  const { plan, connections, linking, press, add } = usePlan()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const kind = target?.kind ?? 'law'
  const word = query.trim().toLowerCase()
  const groups = trayGroups(plan, connections, kind)
  const count = groups.reduce((sum, group) => sum + group.used.length, 0)
  const found = groups.map((group) => ({ ...group, refs: [...group.loose, ...group.used].filter((ref) => pieceName(ref).toLowerCase().includes(word)) })).filter((group) => group.refs.length)
  const loose = groups.filter((group) => group.loose.length)
  const isOn = (ref: PieceRef): boolean => target !== null && connections.get(target.id)?.has(ref.piece.id) === true

  const chip = (ref: PieceRef) => {
    const { id } = ref.piece
    const name = pieceName(ref)
    const onClick = (): void => {
      if (!target || linking) press(id)
      else if (isOn(ref)) onCut(target.id, id)
      else onJoin(target.id, id)
    }
    return (
      <button key={id} className={`tray-chip ${isOn(ref) ? 'on' : ''} ${carry.carried === id ? 'dragged' : ''}`} aria-pressed={target ? isOn(ref) : undefined} title={name} onPointerDown={(event) => carry.begin(event, id, name, dropsOf(ref.kind))} onClick={onClick}>
        <RefMark item={ref} size={14} /><span>{name}</span>
      </button>
    )
  }

  return (
    <aside className="world-tray" aria-label="연결할 항목" onClick={(event) => event.stopPropagation()}>
      <h2>연결할 항목</h2>
      <p className="dim-text">{target ? `항목을 누르면 ${quoted(target.name, '과', '와')} 연결됩니다.` : '항목을 끌어다 놓으세요. 규칙을 먼저 고르면 누르기만 해도 연결됩니다.'}</p>
      <input className="text-input" type="search" placeholder="이름 검색" aria-label="연결할 항목 검색" value={query} onKeyDown={(event) => event.stopPropagation()} onChange={(event) => setQuery(event.target.value)} />
      {word && !found.length && <p className="dim-text">「{query.trim()}」 검색 결과가 없습니다.</p>}
      {word !== '' && found.map((group) => <Group key={group.key} name={group.name} refs={group.refs} chip={chip} />)}
      {word === '' && (
        <>
          {loose.map((group) => <Group key={`${kind}:${group.key}`} name={group.name} refs={group.loose} chip={chip} />)}
          {!loose.length && count > 0 && <p className="dim-text">모두 연결했습니다.</p>}
          {!loose.length && !count && <p className="dim-text">연결할 항목이 없습니다. 기획 전체에서 적이나 규칙을 추가하면 여기에 나옵니다.</p>}
          {count > 0 && <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '연결된 항목 접기' : `연결된 항목 ${count}개`}</button>}
          {open && groups.filter((group) => group.used.length).map((group) => <Group key={`used:${group.key}`} name={group.name} refs={group.used} chip={chip} />)}
        </>
      )}
      {kind === 'law' && active(plan.world.laws).length > 0 && <button className="text-button" onClick={() => add('past')}>과거 사건 추가</button>}
    </aside>
  )
}

export function Group({ name, refs, chip }: { name: string; refs: PieceRef[]; chip: (ref: PieceRef) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const all = open || refs.length <= LIMIT + 1
  return (
    <section>
      <h3>{name}</h3>
      <div className="tray-chips">
        {(all ? refs : refs.slice(0, LIMIT)).map(chip)}
        {refs.length > LIMIT + 1 && <button className="text-button" onClick={() => setOpen(!open)}>{all ? '접기' : `${refs.length - LIMIT}개 더`}</button>}
      </div>
    </section>
  )
}
