import { removeDoor, setDoorNeed, setDoorOpens, turnDoor } from '../../shared/edit'
import { OPENS_LABELS } from '../../shared/goal'
import { josa, quoted } from '../../shared/korean'
import { activeDoors } from '../../shared/level'
import { active, activePieces, itemsOf, pieceName } from '../../shared/pieces'
import { DOOR_OPENS } from '../../shared/plan'
import { usePlan } from '../plan/context'

/** 고른 문의 조건. 여는 방법은 게임에 그대로 전달되고, 필요한 능력은 아직 메모로만 전달된다. */
export function DoorCard({ id, close }: { id: string; close: () => void }) {
  const { plan, edit } = usePlan()
  const door = activeDoors(plan).find((one) => one.id === id)
  if (!door) return null
  const pieces = activePieces(plan)
  const nameOf = (piece: string): string => { const ref = pieces.get(piece); return ref ? pieceName(ref) : '방' }
  const { opens, need } = door
  const abilities = active(plan.look.actions).filter((action) => action.ability)
  // 열쇠로는 아이템을, 조건을 안 정한 문에는 능력을 고른다.
  const known = opens === 'key' ? itemsOf(plan, 'item') : opens ? [] : abilities
  const other = need && !known.some((one) => one.id === need) ? pieces.get(need) : undefined
  const needs = [...known.map((one) => ({ id: one.id, name: one.name || '이름 없음' })), ...(other ? [{ id: other.piece.id, name: pieceName(other) }] : [])]
  const change = (make: Parameters<typeof edit>[0]): void => edit(make, '문 통과 조건')
  return (
    <div className="door-card" onClick={(event) => event.stopPropagation()}>
      <div>
        <b>{nameOf(door.a)} {opens ? '→' : '↔'} {nameOf(door.b)}</b>
        {opens && <><span className="dim-text">「{nameOf(door.a)}」에서 {quoted(nameOf(door.b), '으로', '로')} 갈 때 잠겨 있습니다</span><button className="text-button" onClick={() => change((before) => turnDoor(before, id))}>방향 바꾸기</button></>}
        <button className="text-button" onClick={() => { close(); edit((before) => removeDoor(before, id), '문 없애기') }}>문 없애기</button>
        <button className="cross" aria-label="닫기" onClick={close}>✕</button>
      </div>
      <div role="group" aria-label="통과 조건">
        <span>통과 조건</span>
        <button className={`chip ${opens || need ? '' : 'on'}`} aria-pressed={!opens && !need} onClick={() => change((before) => setDoorNeed(setDoorOpens(before, id, null), id, null))}>조건 없음</button>
        {DOOR_OPENS.map((one) => <button key={one} className={`chip ${opens === one ? 'on' : ''}`} aria-pressed={opens === one} onClick={() => change((before) => setDoorOpens(before, id, opens === one ? null : one))}>{OPENS_LABELS[one]}</button>)}
      </div>
      {needs.length > 0 && (
        <div role="group" aria-label="필요한 것">
          <span>필요한 것</span>
          {needs.map((one) => <button key={one.id} className={`chip ${need === one.id ? 'on' : ''}`} aria-pressed={need === one.id} onClick={() => change((before) => setDoorNeed(before, id, need === one.id ? null : one.id))}>{one.name}</button>)}
        </div>
      )}
      {need && !opens && <p className="dim-text">{josa(nameOf(need), '이', '가')} 필요하다는 조건은 Workbench에 메모로만 전달됩니다.</p>}
    </div>
  )
}
