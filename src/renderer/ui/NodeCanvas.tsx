import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { growSpot, pushAway, type Rect } from '../level/growSpot'
import { fitView, gapLine, type Card, type Spot } from '../level/view'
import { PieceBox } from '../plan/parts'
import { beginDrag, dropIdAt } from './drag'
import { edgeScroll } from './edgeScroll'
import { caretIn, putCaret } from './EditableText'
import { useSize } from './useSize'

export interface CanvasNode extends Spot { id: string }
export interface CanvasWire { id: string; a: string; b: string; className?: string; twoRows?: boolean }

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
  wireMark?: (id: string, angle: number) => ReactNode
  /** 선 가운데의 것이 글이면 그 크기. 선이 엇갈리거나 카드가 선 위에 있어도 겹치지 않게 선을 따라 비켜 놓는다. */
  markSize?: Card
  /** 고른 카드 하나를 크게 펼친 모습. 이웃 카드를 가리지 않는다. */
  grown?: { id: string; content: ReactNode } | null
}

/** 펼친 카드의 너비(화면 px). 판을 줄여 보아도 글의 크기는 그대로다. */
const GROWN = 316
/** 카드 위아래로 나온 이름표와 손잡이의 자리(판의 좌표). */
const AROUND = 22
/** 펼친 카드와 판 끝 사이에 남길 틈(px). */
const EDGE = 8

/** 조각을 자리에 끌어 놓고 선으로 잇는 판. 레벨의 지도와 인물 관계 그림이 함께 쓴다. */
export function NodeCanvas({ nodes, wires, card, drop, className = '', field, path = [], nodeClass, onMove, onLink, children, wireMark, markSize, grown = null }: Props) {
  const [box, room] = useSize()
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null)
  const [wire, setWire] = useState<{ from: string; x: number; y: number; over: string | null } | null>(null)

  // 끄는 동안 판이 다시 맞춰지면 손에서 벗어나므로 저장된 자리로만 맞춘다.
  // 펼친 카드가 들어갈 빈 곳이 없으면 판의 한쪽을 카드에 내주고, 지도는 남은 자리에 맞춘다.
  const [strip, setStrip] = useState<'left' | 'right' | null>(null)
  if (strip && !grown) setStrip(null)
  const aside = strip && !field ? GROWN + 16 : 0
  const fit = fitView(nodes, card, { width: room.width - aside, height: room.height })
  const view = field ? { scale: 1, left: 0, top: 0 } : { ...fit, left: fit.left + (strip === 'left' ? aside : 0) }
  const grownNode = grown && nodes.find((node) => node.id === grown.id)
  const [tall, setTall] = useState(0)
  const [body, setBody] = useState<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    if (!body) return
    const measure = (): void => setTall(body.offsetHeight + 2)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(body)
    return () => observer.disconnect()
  }, [body])
  const board = field ?? room
  // 스크롤하는 판에서는 카드가 제자리에서 커지고, 덮이는 이웃이 닫을 때까지 비켜 있는다. 저장된 자리는 그대로다.
  const opened = ((): { at: Rect; rest: Map<string, Rect> } | null => {
    if (!field || !grownNode || !tall) return null
    const within = (at: number, size: number, all: number): number => Math.max(EDGE, Math.min(at, all - size - EDGE))
    const at = { left: within(grownNode.x + card.width / 2 - GROWN / 2, GROWN, field.width), top: within(grownNode.y, tall, field.height), width: GROWN, height: tall }
    return { at, rest: pushAway(at, nodes.filter((node) => node !== grownNode).map(({ id, x, y }) => ({ id, left: x, top: y, ...card })), field) }
  })()
  const sizeOf = (id: string): Card => (opened && id === grownNode?.id ? opened.at : card)
  const laid = nodes.map((node): CanvasNode => {
    const at = node === grownNode ? opened?.at : opened?.rest.get(node.id)
    return at ? { id: node.id, x: at.left, y: at.top } : node
  })
  const shown = new Map(laid.map(({ id, x, y }): [string, Spot] => [id, drag?.id === id ? { x: x + drag.dx / view.scale, y: y + drag.dy / view.scale } : { x, y }]))
  const between = (a: string, b: string) => {
    const from = shown.get(a)
    const to = shown.get(b)
    return from && to ? gapLine(from, to, sizeOf(a), sizeOf(b)) : null
  }

  const marks: { id: string; at: Spot; angle: number }[] = []
  for (const { id, a, b, twoRows } of wires) {
    const line = between(a, b)
    if (!line) continue
    const from = shown.get(a)
    const to = shown.get(b)
    const angle = from && to ? Math.atan2(to.y - from.y, to.x - from.x) : 0
    const spots = (markSize ? [0.5, 0.3, 0.7, 0.15, 0.85] : [0.5]).map((part) => ({ x: line.x1 + (line.x2 - line.x1) * part, y: line.y1 + (line.y2 - line.y1) * part }))
    const isFree = (spot: Spot): boolean => !markSize || marks.every(({ at }) => Math.abs(at.x - spot.x) > markSize.width || Math.abs(at.y - spot.y) > markSize.height)
    const isClear = (spot: Spot): boolean => !markSize || laid.every(({ id: node, x, y }) => {
      const size = sizeOf(node)
      return Math.abs(x + size.width / 2 - spot.x) > (size.width + markSize.width) / 2 || Math.abs(y + size.height / 2 - spot.y) > (size.height + markSize.height) / 2
    })
    const free = spots.find((spot) => isFree(spot) && isClear(spot))
    if (free || (!opened && !twoRows) || !markSize) {
      marks.push({ id, angle, at: free ?? spots.find(isFree) ?? spots[0] })
      continue
    }
    // 카드가 커지면서 선이 짧아졌으면 선에서 가장 가까운 빈 곳에 글을 놓는다.
    const taken = [...laid.map((node): Rect => ({ left: node.x, top: node.y, width: sizeOf(node.id).width, height: sizeOf(node.id).height })), ...marks.map(({ at }): Rect => ({ left: at.x - markSize.width / 2, top: at.y - markSize.height / 2, ...markSize }))]
    const { at } = growSpot({ left: spots[0].x - markSize.width / 2, top: spots[0].y - markSize.height / 2, ...markSize }, taken, { width: board.width, height: board.height }, markSize)
    marks.push({ id, angle, at: { x: at.left + markSize.width / 2, y: at.top + markSize.height / 2 } })
  }

  // 글을 적어 카드가 길어져도 있던 자리 가까이에 머문다. 카드를 옮기거나 다른 것을 고르면 다시 찾는다.
  const stay = useRef<{ key: string; at: Rect } | null>(null)
  const onScreen = ({ x, y }: Spot): Rect => ({ left: x * view.scale + view.left, top: y * view.scale + view.top, width: card.width * view.scale, height: card.height * view.scale })
  const spot = ((): { at: Rect; covered: number } | null => {
    if (field || !grownNode || !tall || !room.width) return null
    if (aside) {
      const own = onScreen(grownNode)
      const height = Math.min(tall, room.height - 16)
      return { at: { left: strip === 'left' ? 8 : room.width - GROWN - 8, top: Math.max(8, Math.min(own.top + own.height / 2 - height / 2, room.height - height - 8)), width: GROWN, height }, covered: 0 }
    }
    const key = `${grownNode.id} ${grownNode.x} ${grownNode.y} ${room.width} ${room.height}`
    // 끄는 동안에는 선 위의 글이 따라 움직여도 자리를 다시 찾지 않는다.
    if (drag && stay.current?.key === key) return { at: { ...stay.current.at, height: tall }, covered: 0 }
    const around = AROUND * view.scale
    const others = nodes.filter((node) => node !== grownNode).map((node) => {
      const at = onScreen(node)
      return { ...at, top: at.top - around / 2, height: at.height + around * 1.5 }
    })
    // 선 가운데의 문과 조건 단추도 눌러야 하므로 비켜 간다.
    for (const { at } of wireMark ? marks : []) {
      const middle = { x: at.x * view.scale + view.left, y: at.y * view.scale + view.top }
      others.push({ left: middle.x - 40, top: middle.y - 14, width: 80, height: 28 })
    }
    const found = growSpot(stay.current?.key === key ? stay.current.at : onScreen(grownNode), others, room, { width: GROWN, height: tall })
    stay.current = { key, at: found.at }
    return found
  })()
  const big = opened?.at ?? spot?.at
  // 원래 자리에서 벗어나 열렸으면 그 자리에 흐린 카드를 남긴다.
  const own = !field && grownNode && onScreen(grownNode)
  const isAway = Boolean(big && own && (big.left >= own.left + own.width || big.left + big.width <= own.left || big.top >= own.top + own.height || big.top + big.height <= own.top))
  const needsStrip = !field && !strip && spot !== null && spot.covered > 0
  useLayoutEffect(() => {
    if (needsStrip && big) setStrip(big.left + big.width / 2 < room.width / 2 ? 'left' : 'right')
  })

  // 스크롤하는 판에서는 펼친 카드가 화면 밖에 놓일 수 있다.
  const openId = field && big ? grown?.id : undefined
  useLayoutEffect(() => {
    if (openId) box.current?.querySelector('.grown')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [openId, box])

  // 작은 카드의 글을 누르면 카드가 커지면서 칸이 새로 그려진다. 누른 칸과 글자 자리로 커서를 되돌린다.
  const pressed = useRef<{ field: string; caret: number } | null>(null)
  const notePressed = (event: MouseEvent): void => {
    const field = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-field]') : null
    const selection = document.getSelection()
    pressed.current = field?.dataset.field && selection ? { field: field.dataset.field, caret: caretIn(field, selection) } : null
  }
  const grownId = grown?.id
  useLayoutEffect(() => {
    const at = pressed.current
    pressed.current = null
    if (!at || !grownId || !at.field.startsWith(`${grownId}:`)) return
    const field = box.current?.querySelector<HTMLElement>(`.grown-box [data-field="${CSS.escape(at.field)}"]`)
    if (field) putCaret(field, at.caret)
  }, [grownId])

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

  const wireFrom = wire && shown.get(wire.from)
  return (
    <div className={`canvas ${className}`} ref={box} onClickCapture={notePressed} style={field && { flex: 'none', width: field.width, height: Math.max(field.height, ...[...(opened?.rest.values() ?? []), ...(opened ? [opened.at] : [])].map((at) => at.top + at.height + EDGE)) }}>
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
            {wire && wireFrom && <line className="rubber" x1={wireFrom.x + sizeOf(wire.from).width / 2} y1={wireFrom.y + sizeOf(wire.from).height / 2} x2={wire.x} y2={wire.y} />}
          </svg>
          {(aside > 0 || isAway) && grownNode && (
            <div className="grown-from" title="끌어서 옮기기" style={{ left: shown.get(grownNode.id)?.x, top: shown.get(grownNode.id)?.y, width: card.width, height: card.height }} onPointerDown={move(grownNode)} onClick={(event) => event.stopPropagation()}><div inert>{children(grownNode.id)}</div></div>
          )}
          {laid.map((node) => {
            const at = shown.get(node.id) ?? node
            const isGrown = node.id === grownNode?.id
            const place = isGrown && spot && big
              ? { left: (big.left - view.left) / view.scale + (aside ? 0 : at.x - node.x), top: (big.top - view.top) / view.scale + (aside ? 0 : at.y - node.y), width: big.width / view.scale, height: big.height / view.scale }
              : { left: at.x, top: at.y, width: sizeOf(node.id).width, height: sizeOf(node.id).height }
            return (
              <PieceBox key={node.id} id={node.id} className={`canvas-unit ${isGrown ? 'grown' : ''} ${nodeClass?.(node.id) ?? ''} ${wire?.over === node.id ? 'over' : ''}`} style={place} onPointerDown={move(isGrown && opened ? { ...node, x: node.x + (GROWN - card.width) / 2 } : node)} data-drop={drop} data-drop-id={node.id}>
                {isGrown
                  ? <div className="grown-box" style={{ width: big?.width ?? GROWN, height: big?.height, transform: `scale(${1 / view.scale})` }}><div ref={setBody}>{grown?.content}</div></div>
                  : children(node.id)}
                {onLink && ['n', 'e', 's', 'w'].map((side) => <i key={side} className={`handle ${side}`} title="다른 항목까지 끌면 연결됩니다" onPointerDown={link(node.id)} />)}
              </PieceBox>
            )
          })}
          {wireMark && marks.map(({ id, at, angle }) => <div key={id} className="door-at" style={{ left: at.x, top: at.y }}>{wireMark(id, angle)}</div>)}
        </div>
      )}
    </div>
  )
}
