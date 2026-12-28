import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { updatePiece } from '../../shared/pieces'
import type { Block, Unit } from '../../shared/plan'
import { blockBetween, drawnBlocks, moveBlock, OVERHEAD_SKETCH_USE, resizeBlock, SKETCH, starterBlocks, type Spot } from '../../shared/sketch'
import { usePlan } from '../plan/context'
import { beginDrag } from '../ui/drag'
import { Sheet } from '../ui/Sheet'

const VIEW_BOX = `0 0 ${SKETCH.width} ${SKETCH.height}`

/** 방 스케치의 작은 그림. 누르면 크게 열어 그린다. */
export function SketchField({ unit }: { unit: Unit }) {
  const [open, setOpen] = useState(false)
  const blocks = drawnBlocks(unit)
  return (
    <>
      <button className="sketch-open" onClick={() => setOpen(true)}>
        <svg viewBox={VIEW_BOX} aria-hidden="true">{blocks.map(([x, y, width, height], i) => <rect key={i} x={x} y={y} width={width} height={height} />)}</svg>
        <span>{blocks.length ? `도형 ${blocks.length}개 고치기` : '스케치 그리기'}</span>
      </button>
      {open && <SketchEditor unit={unit} onClose={() => setOpen(false)} />}
    </>
  )
}

/** 빈 곳을 끌면 네모가 생기고, 네모를 끌면 옮겨진다. 모서리를 끌면 크기가 바뀐다. */
function SketchEditor({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const { plan, edit } = usePlan()
  const board = useRef<SVGSVGElement>(null)
  const [picked, setPicked] = useState<number | null>(null)
  /** 끄는 동안만 보이는 모습. `at`이 목록의 끝이면 새로 그리는 것이다. */
  const [held, setHeld] = useState<{ at: number; block: Block } | null>(null)
  const side = plan.look.view === 'side'
  const starterLabel = side ? '기본 바닥과 발판 넣기' : '기본 배치 넣기'
  const saved = drawnBlocks(unit)
  const blocks = held ? saved.toSpliced(held.at, 1, held.block) : saved

  const put = (next: Block[], label: string, group?: string): void => edit((before) => updatePiece(before, 'unit', unit.id, { sketch: next }), label, group)
  const cell = (): number => (board.current?.getBoundingClientRect().width ?? SKETCH.width) / SKETCH.width
  const spotAt = (x: number, y: number): Spot => {
    const box = board.current?.getBoundingClientRect()
    const place = (from: number, max: number): number => Math.max(0, Math.min(max - 1, Math.floor(from / cell())))
    return { x: place(x - (box?.left ?? 0), SKETCH.width), y: place(y - (box?.top ?? 0), SKETCH.height) }
  }
  const drag = (event: ReactPointerEvent, at: number, label: string, blockAt: (move: { dx: number; dy: number; x: number; y: number }) => Block): void => beginDrag(event, {
    start: () => setPicked(at),
    move: (move) => setHeld({ at, block: blockAt(move) }),
    cancel: () => setHeld(null),
    end: (move) => {
      setHeld(null)
      put(saved.toSpliced(at, 1, blockAt(move)), label)
    }
  })
  const draw = (event: ReactPointerEvent): void => {
    const from = spotAt(event.clientX, event.clientY)
    setPicked(null)
    drag(event, saved.length, '스케치 도형 그리기', ({ x, y }) => blockBetween(from, spotAt(x, y)))
  }
  const reshape = (event: ReactPointerEvent, at: number, shape: typeof moveBlock, label: string): void => {
    setPicked(at)
    const size = cell()
    drag(event, at, label, ({ dx, dy }) => shape(saved[at], Math.round(dx / size), Math.round(dy / size)))
  }
  const erase = (at: number): void => {
    setPicked(null)
    put(saved.toSpliced(at, 1), '스케치 도형 지우기')
  }
  const onKeyDown = (event: KeyboardEvent, at: number): void => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      erase(at)
      return
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!step) return
    event.preventDefault()
    const shape = event.shiftKey ? resizeBlock : moveBlock
    put(saved.toSpliced(at, 1, shape(saved[at], step[0], step[1])), '스케치 도형 옮기기', `sketch:${unit.id}:${at}`)
  }
  const chosen = picked === null ? undefined : blocks[picked]
  return (
    <Sheet title={`${unit.name || plan.words.unit} 스케치`} className="sketch-sheet" onClose={onClose}>
      <p className="dim-text">{side
        ? '빈 곳을 드래그해 바닥과 발판을 그리세요. 화면 하나 크기입니다. 어느 도형이 발판이고 장식인지는 Workbench에서 정합니다.'
        : `빈 곳을 드래그해 도형을 그리세요. 화면 하나 크기입니다. Workbench에서 ${OVERHEAD_SKETCH_USE}.`}</p>
      <svg ref={board} className="sketch-board" viewBox={VIEW_BOX} role="group" aria-label="방 스케치" onPointerDown={draw}>
        <defs><pattern id="sketch-grid" width={4} height={4} patternUnits="userSpaceOnUse"><path d="M4 0H0V4" /></pattern></defs>
        <rect className="grid" width={SKETCH.width} height={SKETCH.height} fill="url(#sketch-grid)" />
        {blocks.map(([x, y, width, height], i) => (
          <rect key={i} className={`shape ${i === picked ? 'on' : ''}`} x={x} y={y} width={width} height={height} tabIndex={0} role="button" aria-label={`도형 ${i + 1}, 가로 ${width}칸 세로 ${height}칸`} aria-pressed={i === picked}
            onPointerDown={(event) => reshape(event, i, moveBlock, '스케치 도형 옮기기')} onFocus={() => setPicked(i)} onKeyDown={(event) => onKeyDown(event, i)} />
        ))}
        {picked !== null && chosen && <rect className="resize" aria-label="도형 크기" x={chosen[0] + chosen[2] - 1} y={chosen[1] + chosen[3] - 1} width={2} height={2} onPointerDown={(event) => reshape(event, picked, resizeBlock, '스케치 도형 크기')} />}
      </svg>
      <footer className="sheet-foot">
        {chosen && picked !== null ? <button className="btn sm" onClick={() => erase(picked)}>고른 도형 지우기</button> : <span className="spec">도형 {saved.length}개</span>}
        {!saved.length && <button className="btn sm" onClick={() => put(starterBlocks(0).map(([x, y, width, height]) => [x, y, width, height]), starterLabel)}>{starterLabel}</button>}
        <button className="btn sm pri" onClick={onClose}>완료</button>
      </footer>
    </Sheet>
  )
}
