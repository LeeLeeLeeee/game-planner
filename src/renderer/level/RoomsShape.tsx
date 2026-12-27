import { useState } from 'react'
import { doorText } from '../../shared/goal'
import { firstGains, goodHomes, reachable, whyStuck } from '../../shared/level'
import { activePieces, pieceName } from '../../shared/pieces'
import type { Unit } from '../../shared/plan'
import { useMade } from '../game/context'
import { GameArt, MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { ConfDot, PieceText } from '../plan/parts'
import { Picture } from '../plan/Picture'
import { Canvas } from './Canvas'
import { DoorCard } from './DoorCard'
import { useGainDrag } from './gainDrag'

/** 이어진 방: 가장자리를 끌어 문을 잇고, 문에 얻는 것을 놓으면 잠긴 길이 된다. 못 가는 방은 까닭과 함께 보인다. */
export function RoomsShape({ lit }: { lit: ReadonlySet<string> | null }) {
  const { plan, selected } = usePlan()
  const { dragging, begin } = useGainDrag()
  const [openDoor, setOpenDoor] = useState<string | null>(null)
  const pieces = activePieces(plan)
  const gainsOf = firstGains(plan)
  const canGo = reachable(plan)
  const good = dragging ? goodHomes(plan, dragging) : null
  const reason = selected ? whyStuck(plan, selected) : null

  const stateOf = (unit: Unit): string => [canGo.has(unit.id) ? '' : 'stuck', lit ? (lit.has(unit.id) ? 'reached' : 'off') : '', good?.has(unit.id) ? 'fits' : ''].join(' ')

  return (
    <div className="rooms">
      <Canvas
        shape="rooms"
        card={{ width: 168, height: 94 }}
        linkable
        warning={reason}
        unitClass={stateOf}
        doorClass={(one) => (lit && !(lit.has(one.a) && lit.has(one.b)) ? 'dim' : '')}
        onDoorMade={setOpenDoor}
        doorMark={(one) => {
          const terms = doorText(one, pieces)
          return (
            <button className={`door ${terms ? 'lock' : ''} ${one.id === openDoor ? 'on' : ''}`} data-drop="door" data-drop-id={one.id} title={terms ? `통과 조건: ${terms}` : '조건 없이 통과'} aria-label={terms ? `문, ${terms} 필요` : '문'} onClick={(event) => { event.stopPropagation(); setOpenDoor(one.id === openDoor ? null : one.id) }}>
              {terms || <i />}
            </button>
          )
        }}
      >
        {(unit, isStart) => (
          <>
            <RoomPicture unit={unit} />
            {(isStart || unit.boss) && <i className="room-tag">{isStart ? '시작' : '보스'}</i>}
            <div className="room-gains">
              {gainsOf(unit).flatMap((id) => pieces.get(id) ?? []).map((ref) => <button key={ref.piece.id} title="끌어서 다른 방으로 옮기기" onPointerDown={(event) => begin(event, ref.piece.id)}>{pieceName(ref)}</button>)}
            </div>
            <span className="room-name"><ConfDot conf={unit.conf} /><PieceText kind="unit" piece={unit} field="name" placeholder={`${plan.words.unit} 이름`} /><MadeTag id={unit.id} /></span>
          </>
        )}
      </Canvas>
      {openDoor && <DoorCard key={openDoor} id={openDoor} close={() => setOpenDoor(null)} />}
    </div>
  )
}

function RoomPicture({ unit }: { unit: Unit }) {
  const picture = useMade(unit.id)?.picture
  if (picture) return <div className="room-picture"><GameArt picture={picture} /></div>
  if (unit.picture) return <div className="room-picture"><Picture path={unit.picture} /></div>
  return (
    <div className="room-picture">
      <svg viewBox="0 0 96 54" preserveAspectRatio="none" aria-hidden="true">
        {(unit.sketch ?? unit.byShape.rooms?.blocks ?? []).map(([x, y, width, height], index) => <rect key={index} x={x} y={y} width={width} height={height} />)}
      </svg>
    </div>
  )
}
