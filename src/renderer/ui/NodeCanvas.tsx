import { useRef, useState, type ReactNode } from 'react'
import { fitView, gapLine, type Card, type Spot } from '../level/view'
import { PieceBox } from '../plan/parts'
import { beginDrag, dropIdAt } from './drag'
import { edgeScroll } from './edgeScroll'
import { useSize } from './useSize'

export interface CanvasNode extends Spot { id: string }
export interface CanvasWire { id: string; a: string; b: string; className?: string }

interface Props {
  nodes: CanvasNode[]
  wires: CanvasWire[]
  card: Card
  /** 놓을 자리의 종류(`data-drop`). */
  drop: string
  className?: string
  /** 판의 크기. 줄이지 않고 그대로 그리므로 바깥이 스크롤한다. 없으면 조각이 모두 보이게 맞춘다. */
  field?: Card
  /** 차례대로 잇는 점선. */
  path?: string[]
  nodeClass?: (id: string) => string
  onMove: (id: string, x: number, y: number) => void
  /** 가장자리의 점을 끌어 다른 조각에 놓았을 때. 없으면 점이 없다. */
  onLink?: (a: string, b: string) => void
  children: (id: string) => ReactNode
  /** 선 가운데에 놓는 것 */
  wireMark?: (id: string) => ReactNode
  /** 선 가운데의 것이 글이면 그 크기. 선이 엇갈리거나 카드가 선 위에 있어도 겹치지 않게 선을 따라 비켜 놓는다. */
  markSize?: Card
}

/** 조각을 자리에 끌어 놓고 선으로 잇는 판. 레벨의 지도와 인물 관계 그림이 함께 쓴다. */
export function NodeCanvas({ nodes, wires, card, drop, className = '', field, path = [], nodeClass, onMove, onLink, children, wireMark, markSize }: Props) {
  const [box, room] = useSize()
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [wire, setWire] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null)

  // 끄는 동안 판이 다시 맞춰지면 손에서 벗어나므로 저장된 자리로만 맞춘다.
  const view = field ? { scale: 1, left: 0, top: 0 } : fitView(nodes, card, room)
  const shown = new Map(nodes.map(({ id, x, y }): [string, Spot] => [id, drag?.id === id ? { x: x + drag.dx / view.scale, y: y + drag.dy / view.scale } : { x, y }]))
  const between = (a: string, b: string) => {
    const from = shown.get(a)
    const to = shown.get(b)
    return from && to ? gapLine(from, to, card) : null
  }

  // 스크롤하는 판에서는 끄는 동안 가장자리에서 판이 굴러가고, 굴러간 만큼도 움직인 거리에 넣는다.
  const scroll = useRef<ReturnType<typeof edgeScroll> | null>(null)
  const startScroll = (onScroll: () => void): void => {
    if (field) scroll.current = edgeScroll(onScroll)
  }
  const stopScroll = (): void => {
    scroll.current?.stop()
    scroll.current = null
  }
  const corner = (): Spot => {
    const at = box.current?.getBoundingClientRect()
    return { x: at?.left ?? 0, y: at?.top ?? 0 }
  }

  const move = ({ id, x, y }: CanvasNode) => (event: React.PointerEvent): void => {
    const from = corner()
    let last = { dx: 0, dy: 0 }
    const moved = (): { dx: number; dy: number } => {
      const now = corner()
      return { dx: last.dx + from.x - now.x, dy: last.dy + from.y - now.y }
    }
    const show = (): void => setDrag({ id, ...moved() })
    beginDrag(event, {
      start: () => startScroll(show),
      move: ({ dx, dy, x: left, y: top }) => {
        last = { dx, dy }
        scroll.current?.at(left, top)
        show()
      },
      cancel: () => {
        stopScroll()
        setDrag(null)
      },
      end: ({ dx, dy }) => {
        stopScroll()
        last = { dx, dy }
        const by = moved()
        setDrag(null)
        onMove(id, x + by.dx / view.scale, y + by.dy / view.scale)
      }
    })
  }
  const link = (id: string) => (event: React.PointerEvent): void => {
    const read = (x: number, y: number) => {
      const at = corner()
      const over = dropIdAt(drop, x, y)
      return { from: id, x: (x - at.x - view.left) / view.scale, y: (y - at.y - view.top) / view.scale, over: over === id ? null : over }
    }
    let last = { x: event.clientX, y: event.clientY }
    const show = (): void => setWire(read(last.x, last.y))
    beginDrag(event, {
      start: () => startScroll(show),
      move: ({ x, y }) => {
        last = { x, y }
        scroll.current?.at(x, y)
        show()
      },
      cancel: () => {
        stopScroll()
        setWire(null)
      },
      end: ({ x, y }) => {
        stopScroll()
        const { over } = read(x, y)
        setWire(null)
        if (over) onLink?.(id, over)
      }
    })
  }

  const marks: { id: string; at: Spot }[] = []
  for (const { id, a, b } of wires) {
    const line = between(a, b)
    if (!line) continue
    const spots = (markSize ? [0.5, 0.3, 0.7, 0.15, 0.85] : [0.5]).map((part) => ({ x: line.x1 + (line.x2 - line.x1) * part, y: line.y1 + (line.y2 - line.y1) * part }))
    const isFree = (spot: Spot): boolean => !markSize || marks.every(({ at }) => Math.abs(at.x - spot.x) > markSize.width || Math.abs(at.y - spot.y) > markSize.height)
    const isClear = (spot: Spot): boolean => !markSize || nodes.every(({ x, y }) => Math.abs(x + card.width / 2 - spot.x) > (card.width + markSize.width) / 2 || Math.abs(y + card.height / 2 - spot.y) > (card.height + markSize.height) / 2)
    marks.push({ id, at: spots.find((spot) => isFree(spot) && isClear(spot)) ?? spots.find(isFree) ?? spots[0] })
  }
  const wireFrom = wire && shown.get(wire.from)
  return (
    <div className={`canvas ${className}`} ref={box} style={field && { flex: 'none', width: field.width, height: field.height }}>
      {room.width > 0 && (
        <div className="canvas-world" style={{ transform: `translate(${view.left}px, ${view.top}px) scale(${view.scale})` }}>
          <svg className="wires" aria-hidden="true">
            {path.slice(0, -1).map((id, index) => {
              const line = between(id, path[index + 1])
              return line && <line key={id} className="path" x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
            })}
            {wires.map((one) => {
              const line = between(one.a, one.b)
              return line && <line key={one.id} className={one.className} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} />
            })}
            {wire && wireFrom && <line className="rubber" x1={wireFrom.x + card.width / 2} y1={wireFrom.y + card.height / 2} x2={wire.x} y2={wire.y} />}
          </svg>
          {nodes.map((node) => {
            const at = shown.get(node.id) ?? node
            return (
              <PieceBox key={node.id} id={node.id} className={`canvas-unit ${nodeClass?.(node.id) ?? ''} ${wire?.over === node.id ? 'over' : ''}`} style={{ left: at.x, top: at.y, width: card.width, height: card.height }} onPointerDown={move(node)} data-drop={drop} data-drop-id={node.id}>
                {children(node.id)}
                {onLink && ['n', 'e', 's', 'w'].map((side) => <i key={side} className={`handle ${side}`} title="다른 항목까지 끌면 연결됩니다" onPointerDown={link(node.id)} />)}
              </PieceBox>
            )
          })}
          {wireMark && marks.map(({ id, at }) => <div key={id} className="door-at" style={{ left: at.x, top: at.y }}>{wireMark(id)}</div>)}
        </div>
      )}
    </div>
  )
}
