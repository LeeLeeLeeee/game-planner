import { useState } from 'react'
import { joinCell, loopTray, type LoopCell } from '../../shared/intro'
import { quoted } from '../../shared/korean'
import { joins, removeLink } from '../../shared/links'
import { findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import { usePlan } from '../plan/context'
import { RefMark } from '../plan/LinkChips'
import type { Carry } from '../ui/useCarry'
import { Group } from '../world/Tray'
import { LOOP_ASKS } from './IntroLine'

/** 고리의 칸에 이을 것. 끌어다 놓거나, 칸을 고르고 누른다. */
export function LoopTray({ cell, carry }: { cell: LoopCell | null; carry: Carry }) {
  const { plan, connections, linking, press, edit } = usePlan()
  const [open, setOpen] = useState(false)
  const groups = loopTray(plan, connections)
  const used = groups.reduce((sum, group) => sum + group.used.length, 0)
  const ref = cell ? findPiece(plan, cell.loop) : null
  const target = cell && ref?.kind === 'loop' ? { cell, name: ref.piece[cell.part] || LOOP_ASKS[cell.part] } : null
  const isOn = (id: string): boolean => target !== null && plan.links.some((link) => joins(link, target.cell.loop, id) && link.part === target.cell.part)

  const chip = (one: PieceRef) => {
    const { id } = one.piece
    const name = pieceName(one)
    const onClick = (): void => {
      if (!target || linking) press(id)
      else if (isOn(id)) edit((before) => removeLink(before, target.cell.loop, id), `「${name}」 끊기`)
      else edit((before) => joinCell(before, target.cell, id), `${quoted(name, '을', '를')} 재미에 잇기`)
    }
    return (
      <button key={id} className={`tray-chip ${isOn(id) ? 'on' : ''} ${carry.carried === id ? 'dragged' : ''}`} aria-pressed={target ? isOn(id) : undefined} title={name} onPointerDown={(event) => carry.begin(event, id, name, ['loop-cell'])} onClick={onClick}>
        <RefMark item={one} size={14} /><span>{name}</span>
      </button>
    )
  }
  if (!groups.length) return null
  const loose = groups.filter((group) => group.loose.length)
  return (
    <aside className="world-tray" aria-label="이을 것" onClick={(event) => event.stopPropagation()}>
      <h2>끌어다 이을 것</h2>
      <p className="dim-text">{target ? `누르기만 해도 ${quoted(target.name, '과', '와')} 이어집니다.` : '고리의 칸에 끌어다 놓으면, 무엇이 그 재미를 만드는지 보입니다.'}</p>
      {loose.map((group) => <Group key={group.key} name={group.name} refs={group.loose} chip={chip} />)}
      {!loose.length && <p className="dim-text">모두 이어졌습니다.</p>}
      {used > 0 && <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '이미 이어진 것 접기' : `이미 이어진 것 ${used}개`}</button>}
      {open && groups.filter((group) => group.used.length).map((group) => <Group key={`used:${group.key}`} name={group.name} refs={group.used} chip={chip} />)}
    </aside>
  )
}
