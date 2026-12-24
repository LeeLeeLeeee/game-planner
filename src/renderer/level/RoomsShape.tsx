import { useState } from 'react'
import { setDoorNeed } from '../../shared/edit'
import { goodHomes, reachable, whyStuck } from '../../shared/level'
import { active, activePieces, pieceName } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { useMade } from '../game/context'
import { GameArt, MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, PieceText } from '../plan/parts'
import { Picture } from '../plan/Picture'
import { Canvas } from './Canvas'
import { useGainDrag } from './gainDrag'

/** 이어진 방: 가장자리를 끌어 문을 잇고, 문에 얻는 것을 놓으면 잠긴 길이 된다. 못 가는 방은 까닭과 함께 보인다. */
export function RoomsShape({ lit }: { lit: ReadonlySet<string> | null }) {
  const { plan, edit, selected } = usePlan()
  const { dragging, begin } = useGainDrag()
  const [openDoor, setOpenDoor] = useState<string | null>(null)
  const pieces = activePieces(plan)
  const canGo = reachable(plan)
  const good = dragging ? goodHomes(plan, dragging) : null
  const abilities = active(plan.look.actions).filter((action) => action.ability)
  const door = plan.level.doors.find((one) => one.id === openDoor)
  const reason = selected ? whyStuck(plan, selected) : null

  const stateOf = (unit: Unit): string => [canGo.has(unit.id) ? '' : 'stuck', lit ? (lit.has(unit.id) ? 'reached' : 'off') : '', good?.has(unit.id) ? 'fits' : ''].join(' ')

  return (
    <div className="rooms">
      <Canvas
        shape="rooms"
        card={{ width: 168, height: 94 }}
        linkable
        unitClass={stateOf}
        doorClass={(one) => (lit && !(lit.has(one.a) && lit.has(one.b)) ? 'dim' : '')}
        onDoorMade={setOpenDoor}
        doorMark={(one) => {
          const need = one.need ? pieces.get(one.need) : null
          return (
            <button className={`door ${need ? 'lock' : ''} ${one.id === openDoor ? 'on' : ''}`} data-drop="door" data-drop-id={one.id} title={need ? `${pieceName(need)} 있어야 지나감` : '그냥 지나감'} aria-label={need ? `문, ${pieceName(need)} 필요` : '문'} onClick={(event) => { event.stopPropagation(); setOpenDoor(one.id === openDoor ? null : one.id) }}>
              {need ? pieceName(need) : <i />}
            </button>
          )
        }}
      >
        {(unit, isStart) => (
          <>
            <RoomPicture unit={unit} />
            {(isStart || unit.boss) && <i className="room-tag">{isStart ? '시작' : '보스'}</i>}
            <div className="room-gains">
              {unit.gains.flatMap((id) => pieces.get(id) ?? []).map((ref) => <button key={ref.piece.id} title="끌어서 다른 방으로 옮김" onPointerDown={(event) => begin(event, ref.piece.id)}>{pieceName(ref)}</button>)}
            </div>
            <span className="room-name"><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} /><MadeTag id={unit.id} /></span>
          </>
        )}
      </Canvas>
      {reason && <p className="stuck-reason">{reason}</p>}
      {door && (
        <div className="door-card" onClick={(event) => event.stopPropagation()}>
          <b>{nameOf(pieces, door.a)} ↔ {nameOf(pieces, door.b)}</b>
          <span>지나가려면</span>
          <button className={`chip ${door.need ? '' : 'on'}`} onClick={() => edit((before) => setDoorNeed(before, door.id, null), '문의 조건')}>그냥 지나감</button>
          {abilities.map((ability) => <button key={ability.id} className={`chip ${door.need === ability.id ? 'on' : ''}`} onClick={() => edit((before) => setDoorNeed(before, door.id, ability.id), '문의 조건')}>{ability.name || '이름 없음'}</button>)}
          <button className="text-button" onClick={() => { setOpenDoor(null); edit((before) => ({ ...before, level: { ...before.level, doors: before.level.doors.filter((one) => one.id !== door.id) } }), '문 없애기') }}>문 없애기</button>
          <button className="cross" aria-label="닫기" onClick={() => setOpenDoor(null)}>✕</button>
        </div>
      )}
    </div>
  )
}

const nameOf = (pieces: ReturnType<typeof activePieces>, id: string): string => {
  const ref = pieces.get(id)
  return ref ? pieceName(ref) : '방'
}

function RoomPicture({ unit }: { unit: Unit }) {
  const picture = useMade(unit.id)?.picture
  if (picture) return <div className="room-picture"><GameArt picture={picture} /></div>
  if (unit.picture) return <div className="room-picture"><Picture path={unit.picture} /></div>
  return (
    <div className="room-picture">
      <svg viewBox="0 0 96 54" preserveAspectRatio="none" aria-hidden="true">
        {unit.byShape.rooms?.blocks.map(([x, y, width, height], index) => <rect key={index} x={x} y={y} width={width} height={height} />)}
      </svg>
    </div>
  )
}
