import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { addPiece } from '../../shared/edit'
import { unitsInOrder } from '../../shared/grid'
import { musicPlaces, TEMPO, tempoAt, tempoPlace, tempoRows } from '../../shared/look'
import { musicUnits, setMusicAt } from '../../shared/music'
import { active, activePieces } from '../../shared/pieces'
import type { Music } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { Num } from '../amount/Num'
import { usePlan } from '../plan/context'
import { ConfDot, PieceBox, PieceText, Plus } from '../plan/parts'
import { beginDrag, dropIdAt } from '../ui/drag'
import { useSize } from '../ui/useSize'

const CARD = 190
const ROW = 66
/** 음악을 끌어 놓을 단위의 종류(`data-drop`). */
const UNIT = 'music-unit'
const MARKS = [{ tempo: 50, name: '아주 느림' }, { tempo: 75, name: '느림' }, { tempo: 105, name: '보통' }, { tempo: 135, name: '빠름' }, { tempo: 165, name: '아주 빠름' }]

/** 끌고 있는 음악: 놓으면 될 템포나, 놓으면 나올 단위. */
interface Held { id: string; tempo: number; dy: number; over: string | null }

/** 음악을 느린 데서 빠른 데로 놓는 줄. 왼쪽의 점이 그 빠르기로 뛴다. */
export function TempoLine() {
  const { plan, add, create, selected } = usePlan()
  const [box, size] = useSize()
  const [held, setHeld] = useState<Held | null>(null)
  const [tall, setTall] = useState(ROW)
  const line = useRef<HTMLDivElement>(null)
  const pieces = activePieces(plan)
  const list = active(plan.look.music).map((one) => (held?.id === one.id ? { ...one, tempo: held.tempo } : one))
  const room = Math.max(1, size.width - CARD)
  const rows = tempoRows(list, (CARD + 10) / room)
  // 고른 음악은 글이 다 보이게 길어지고, 그 아래 줄은 그만큼 내려간다.
  const pickedRow = selected ? rows.get(selected) : undefined
  const more = pickedRow === undefined ? 0 : Math.max(0, tall - 58)
  const count = Math.max(1, ...[...rows.values()].map((row) => row + 1))
  const write = (event: MouseEvent): void => {
    event.stopPropagation()
    const left = line.current?.getBoundingClientRect().left ?? 0
    create('music', (before) => addPiece(before, 'music', { tempo: tempoAt((event.clientX - left) / room) }), '음악 추가')
  }
  return (
    <section>
      <header className="zone-head"><h2>음악 템포</h2><AiButton target={{ do: 'add', kind: 'music' }} name="음악" /><Plus label="음악" onClick={() => add('music')} /><span className="spec">빈 곳을 누르면 그 템포의 음악을 추가합니다</span></header>
      <AiDock at="tempo" />
      <div className="tempo" ref={box}>
        <div className="tempo-line" ref={line} onClick={write}>{MARKS.map(({ tempo, name }) => <small key={tempo} style={{ left: tempoPlace(tempo) * room }}>{name}</small>)}</div>
        <div className="tempo-notes" style={{ height: count * ROW + more }}>
          {size.width > 0 && list.map((one) => <Note key={one.id} music={one} places={musicPlaces(one, pieces)} room={room} top={(rows.get(one.id) ?? 0) * ROW + ((rows.get(one.id) ?? 0) > (pickedRow ?? Infinity) ? more : 0)} dy={held?.id === one.id ? held.dy : 0} onHold={(next) => setHeld(next && { id: one.id, ...next })} onTall={setTall} />)}
        </div>
      </div>
      <MusicUnits over={held?.over ?? null} />
    </section>
  )
}

interface NoteProps { music: Music; places: string; room: number; top: number; dy: number; onHold: (held: Omit<Held, 'id'> | null) => void; onTall: (height: number) => void }

function Note({ music, places, room, top, dy, onHold, onTall }: NoteProps) {
  const { edit, set, selected } = usePlan()
  const isPicked = selected === music.id
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const note = box.current?.parentElement
    if (!isPicked || !note) return
    const measure = (): void => onTall(note.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(note)
    return () => observer.disconnect()
  }, [isPicked, onTall])
  const grab = (event: ReactPointerEvent): void => {
    const from = tempoPlace(music.tempo)
    beginDrag(event, {
      move: ({ dx, dy, x, y }) => {
        const over = dropIdAt(UNIT, x, y)
        onHold({ tempo: over ? music.tempo : tempoAt(from + dx / room), dy, over })
      },
      cancel: () => onHold(null),
      end: ({ dx, x, y }) => {
        onHold(null)
        const unit = dropIdAt(UNIT, x, y)
        if (unit) edit((before) => setMusicAt(before, music.id, unit, 'drop'), '음악이 나오는 곳 바꾸기')
        else set('music', music.id, { tempo: tempoAt(from + dx / room) })
      }
    })
  }
  const arrow = (event: KeyboardEvent): void => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (!by) return
    event.preventDefault()
    set('music', music.id, { tempo: Math.max(TEMPO.min, Math.min(TEMPO.max, music.tempo + by)) }, `tempo:${music.id}`)
  }
  return (
    <PieceBox id={music.id} className={`note ${dy ? 'held' : ''}`} style={{ left: tempoPlace(music.tempo) * room, top: top + dy, width: CARD }} onPointerDown={grab} onKeyDown={arrow}>
      <i className="beat" style={{ '--beat': `${60 / Math.max(TEMPO.min, music.tempo)}s` } as CSSProperties} aria-hidden="true" />
      <div ref={box}>
        {isPicked && <Num value={music.tempo} min={TEMPO.min} max={TEMPO.max} label="템포" onChange={(tempo) => set('music', music.id, { tempo }, `tempo:${music.id}`)} />}
        <b><ConfDot conf={music.conf} /><PieceText kind="music" piece={music} field="name" placeholder="음악" /></b>{!isPicked && <em>{music.tempo}</em>}
        <p title={[places, music.line].filter(Boolean).join('. ')}>{places ? `${places}. ` : ''}{isPicked ? <PieceText kind="music" piece={music} field="line" placeholder="어떤 느낌인가요?" /> : music.line}</p>
      </div>
    </PieceBox>
  )
}

/** 음악이 나오는 곳. 음악을 끌어 놓거나, 음악을 고른 뒤 누른다. */
function MusicUnits({ over }: { over: string | null }) {
  const { plan, edit, selected, press } = usePlan()
  const units = unitsInOrder(plan)
  const music = active(plan.look.music)
  const picked = music.find((one) => one.id === selected)
  if (!units.length || !music.length) return null
  const selectedUnits = new Set(picked ? musicUnits(picked) : [])
  const songs = new Map<string, string[]>()
  for (const one of music) {
    for (const id of musicUnits(one)) songs.set(id, [...songs.get(id) ?? [], one.name || '이름 없음'])
  }
  const choose = (id: string): void => {
    if (!picked) return press(id)
    edit((before) => setMusicAt(before, picked.id, id, selectedUnits.has(id) ? 'off' : 'on'), '음악이 나오는 곳 바꾸기')
  }
  return (
    <div className="music-units" role="group" aria-label="음악이 나오는 곳" onClick={(event) => event.stopPropagation()}>
      <small>{picked ? '나오는 곳을 누르세요' : '음악을 나오는 곳에 끌어다 놓으세요'}</small>
      {units.map(({ id, name }) => {
        const isOn = selectedUnits.has(id)
        const here = songs.get(id)
        return (
          <button key={id} className={`tray-chip ${isOn ? 'on' : ''} ${over === id ? 'drop-here' : ''}`} data-drop={UNIT} data-drop-id={id} aria-pressed={picked && isOn} onClick={() => choose(id)}>
            <span>{name || '이름 없음'}</span>{here && <em>♪ {here.join(', ')}</em>}
          </button>
        )
      })}
    </div>
  )
}
