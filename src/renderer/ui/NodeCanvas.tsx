import { useState, type ReactNode } from 'react'
import { fitView, gapLine, type Card, type Spot } from '../level/view'
import { PieceBox } from '../plan/parts'
import { beginDrag, dropIdAt } from './drag'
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
  /** 판의 크기. 없으면 조각이 모두 보이게 맞춘다. */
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
  /** 선 가운데의 것이 글이면 그 크기. 선이 엇갈려도 겹치지 않게 선을 따라 비켜 놓는다. */
  markSize?: Card
}

/** 조각을 자리에 끌어 놓고 선으로 잇는 판. 레벨의 지도와 인물 관계 그림이 함께 쓴다. */
export function NodeCanvas({ nodes, wires, card, drop, className = '', field, path = [], nodeClass, onMove, onLink, children, wireMark, markSize }: Props) {
  const [box, room] = useSize()
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [wire, setWire] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null)

  // 끄는 동안 판이 다시 맞춰지면 손에서 벗어나므로 저장된 자리로만 맞춘다.
  const view = field ? { scale: Math.min(1, room.width / field.width, room.height / field.height), left: 0, top: 0 } : fitView(nodes, card, room)
  const shown = new Map(nodes.map(({ id, x, y }): [string, Spot] => [id, drag?.id === id ? { x: x + drag.dx / view.scale, y: y + drag.dy / view.scale } : { x, y }]))
  const between = (a: string, b: string) => {
    const from = shown.get(a)
    const to = shown.get(b)
    return from && to ? gapLine(from, to, card) : null
  }

  const move = ({ id, x, y }: CanvasNode) => (event: React.PointerEvent): void => beginDrag(event, {
    move: ({ dx, dy }) => setDrag({ id, dx, dy }),
    cancel: () => setDrag(null),
    end: ({ dx, dy }) => {
      setDrag(null)
      onMove(id, x + dx / view.scale, y + dy / view.scale)
    }
  })
  const link = (id: string) => (event: React.PointerEvent): void => {
    const read = (x: number, y: number) => {
      const at = box.current?.getBoundingClientRect()
      const over = dropIdAt(drop, x, y)
      return { from: id, x: (x - (at?.left ?? 0) - view.left) / view.scale, y: (y - (at?.top ?? 0) - view.top) / view.scale, over: over === id ? null : over }
    }
    beginDrag(event, {
      move: ({ x, y }) => setWire(read(x, y)),
      cancel: () => setWire(null),
      end: ({ x, y }) => {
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
    marks.push({ id, at: spots.find(isFree) ?? spots[0] })
  }
  const wireFrom = wire && shown.get(wire.from)
  return (
    <div className={`canvas ${className}`} ref={box}>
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
                {onLink && ['n', 'e', 's', 'w'].map((side) => <i key={side} className={`handle ${side}`} title="다른 곳까지 끌면 이어짐" onPointerDown={link(node.id)} />)}
              </PieceBox>
            )
          })}
          {wireMark && marks.map(({ id, at }) => <div key={id} className="door-at" style={{ left: at.x, top: at.y }}>{wireMark(id)}</div>)}
        </div>
      )}
    </div>
  )
}
