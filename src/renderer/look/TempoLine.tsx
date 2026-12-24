import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { addPiece } from '../../shared/edit'
import { TEMPO, tempoAt, tempoPlace, tempoRows } from '../../shared/look'
import { active, findPiece, pieceName } from '../../shared/pieces'
import type { Music } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { ConfDot, PieceBox, PieceText, Plus } from '../plan/parts'
import { beginDrag } from '../ui/drag'
import { useSize } from '../ui/useSize'

const CARD = 190
const ROW = 66
const MARKS = [{ tempo: 50, name: '숨 쉬듯' }, { tempo: 75, name: '걷는' }, { tempo: 105, name: '빠르게 걷는' }, { tempo: 135, name: '달리는' }, { tempo: 165, name: '쫓기는' }]

/** 음악을 느린 데서 빠른 데로 놓는 줄. 왼쪽의 점이 그 빠르기로 뛴다. */
export function TempoLine() {
  const { plan, add, create } = usePlan()
  const [box, size] = useSize()
  const [held, setHeld] = useState<{ id: string; tempo: number } | null>(null)
  const line = useRef<HTMLDivElement>(null)
  const list = active(plan.look.music).map((one) => (held?.id === one.id ? { ...one, tempo: held.tempo } : one))
  const room = Math.max(1, size.width - CARD)
  const rows = tempoRows(list, (CARD + 10) / room)
  const count = Math.max(1, ...[...rows.values()].map((row) => row + 1))
  const write = (event: MouseEvent): void => {
    event.stopPropagation()
    const left = line.current?.getBoundingClientRect().left ?? 0
    create('music', (before) => addPiece(before, 'music', { tempo: tempoAt((event.clientX - left) / room) }), '음악 더하기')
  }
  return (
    <section>
      <header className="zone-head"><h2>음악의 빠르기</h2><AiButton target={{ do: 'add', kind: 'music' }} name="음악" /><Plus label="음악" onClick={() => add('music')} /><span className="spec">줄의 빈 곳을 누르면 그 빠르기의 음악을 적습니다</span></header>
      <AiDock at="tempo" />
      <div className="tempo" ref={box}>
        <div className="tempo-line" ref={line} onClick={write}>{MARKS.map(({ tempo, name }) => <small key={tempo} style={{ left: tempoPlace(tempo) * room }}>{name}</small>)}</div>
        <div className="tempo-notes" style={{ height: count * ROW }}>
          {size.width > 0 && list.map((one) => <Note key={one.id} music={one} room={room} row={rows.get(one.id) ?? 0} onHold={(tempo) => setHeld(tempo === null ? null : { id: one.id, tempo })} />)}
        </div>
      </div>
    </section>
  )
}

function Note({ music, room, row, onHold }: { music: Music; room: number; row: number; onHold: (tempo: number | null) => void }) {
  const { plan, set } = usePlan()
  const unit = music.unit ? findPiece(plan, music.unit) : null
  const grab = (event: ReactPointerEvent): void => {
    const from = tempoPlace(music.tempo)
    beginDrag(event, {
      move: ({ dx }) => onHold(tempoAt(from + dx / room)),
      cancel: () => onHold(null),
      end: ({ dx }) => {
        onHold(null)
        set('music', music.id, { tempo: tempoAt(from + dx / room) })
      }
    })
  }
  return (
    <PieceBox id={music.id} className="note" style={{ left: tempoPlace(music.tempo) * room, top: row * ROW, width: CARD }} onPointerDown={grab}>
      <i className="beat" style={{ '--beat': `${60 / Math.max(TEMPO.min, music.tempo)}s` } as CSSProperties} aria-hidden="true" />
      <div>
        <b><ConfDot conf={music.conf} /><PieceText kind="music" piece={music} field="name" placeholder="음악" /></b><em>{music.tempo}</em>
        <p title={music.line}>{unit && !unit.piece.out ? `${pieceName(unit)}. ` : ''}{music.line}</p>
      </div>
    </PieceBox>
  )
}
