import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import { targetKey, type IdeaTarget } from '../../shared/ideas'
import { addOption, cellName, removeOption, renameOption, stepFrom, type Cell, type Grid } from '../../shared/grid'
import { active } from '../../shared/pieces'
import type { Axis, ItemSet } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { useAi } from '../ai/context'
import { usePlan } from '../plan/context'
import { Plus } from '../plan/parts'
import { EditableText } from '../ui/EditableText'
import type { Carry } from '../ui/useCarry'
import { cellId, CELLS, NO_PLACE } from './cells'
import { ItemCard } from './ItemCard'
import { useNaming } from './useNaming'

/** 이보다 많이 든 칸은 이름만 보인다. 목록이 길면 한 화면에 더 들어오게 일찍 줄인다. */
const roomFor = (count: number): number => (count > 24 ? 1 : 3)

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

interface Props {
  set: ItemSet
  grid: Grid
  carry: Carry
  onMove: (id: string, cell: Cell | null, group: string) => void
}

export function ItemGrid({ set, grid, carry, onMove }: Props) {
  const { x, y, rows, unplaced } = grid
  const naming = useNaming()
  const box = useRef<HTMLDivElement>(null)
  const moved = useRef<string | null>(null)
  // 칸을 옮기면 카드가 새로 그려지므로, 이어서 옮길 수 있게 초점을 돌려준다.
  useLayoutEffect(() => {
    if (!moved.current) return
    const card = box.current?.querySelector<HTMLElement>(`[data-piece="${CSS.escape(moved.current)}"]`)
    moved.current = null
    card?.focus()
  }, [grid])
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = ARROWS[event.key]
    const id = event.target instanceof HTMLElement ? event.target.dataset.piece : undefined
    if (!step || !id) return
    event.preventDefault()
    const to = stepFrom(grid, id, ...step)
    if (to === undefined) return
    moved.current = id
    onMove(id, to, `place:${id}`)
  }
  const { edit, selected } = usePlan()
  // 고른 카드가 커져도 글이 들어가게 그 칸이 있는 줄을 넓힌다.
  const wide = active(set.items).find((item) => item.id === selected)?.at[x.id]
  const across = x.options.map((option) => (option.id === wide ? 'minmax(290px, 1.6fr)' : `minmax(${wide ? 122 : 150}px, 1fr)`)).join(' ')
  // CSSProperties에는 변수 이름이 없다.
  const size = { '--across': across, '--rows': rows.length } as CSSProperties
  const more = (axis: Axis): void => {
    let made = ''
    edit((before) => {
      const added = addOption(before, set.id, axis.id)
      made = added.id
      return added.plan
    }, `「${axis.name || '기준'}」에 칸 추가`)
    naming.start(made)
  }
  const { length } = active(set.items)
  const isEmpty = !length

  return (
    <div className="grid-side" ref={box} onKeyDown={onKeyDown}>
      {isEmpty && <FirstItem set={set} cell={rows[0]?.[0]?.cell} />}
      <div className="grid-scroll">
        <div className="item-grid" style={size}>
          <i className="grid-corner" />
          {x.options.map((option) => <OptionName key={option.id} set={set} axis={x} option={option} token={naming.tokenOf(option.id)} className="across" />)}
          <button className="grid-more" title={`「${x.name || '기준'}」에 칸 추가`} aria-label="가로 칸 추가" onClick={(event) => { event.stopPropagation(); more(x) }}>+</button>
          {rows.map((row, at) => {
            const down = y?.options[at]
            return (
              <div key={down?.id ?? 'only'} className="grid-row">
                {y && down ? <OptionName set={set} axis={y} option={down} token={naming.tokenOf(down.id)} className="down" /> : <i className="down" />}
                {row.map(({ cell, items }) => (
                  <GridCell key={cellId(cell)} set={set} cell={cell} count={items.length} isOver={carry.isOver(CELLS, cellId(cell))}>
                    {items.map((item) => <ItemCard key={item.id} set={set} item={item} isOver={carry.isOver('item', item.id)} short={items.length > roomFor(length)} carried={carry.carried === item.id} onPointerDown={(event) => carry.begin(event, item.id, item.name || '이름 없음', [CELLS])} />)}
                  </GridCell>
                ))}
              </div>
            )
          })}
          {y && <button className="grid-more under" title={`「${y.name || '기준'}」에 칸 추가`} aria-label="세로 칸 추가" onClick={(event) => { event.stopPropagation(); more(y) }}>+</button>}
        </div>
      </div>
      <section className={`unplaced ${carry.isOver(CELLS, NO_PLACE) ? 'drop-here' : ''}`} aria-label="미배치" data-drop={CELLS} data-drop-id={NO_PLACE}>
        <span>미배치{unplaced.length > 0 && <b> {unplaced.length}</b>}</span>
        {!unplaced.length && <small>여기로 끌면 배치가 해제됩니다</small>}
        <div>
          {unplaced.map((item) => <ItemCard key={item.id} set={set} item={item} isOver={carry.isOver('item', item.id)} short carried={carry.carried === item.id} onPointerDown={(event) => carry.begin(event, item.id, item.name || '이름 없음', [CELLS])} />)}
        </div>
      </section>
    </div>
  )
}

/** 빈 목록에서 처음 할 일. 어느 칸에 들어가는지 단추에 적는다. */
function FirstItem({ set, cell }: { set: ItemSet; cell: Cell | undefined }) {
  const { add, plan } = usePlan()
  if (!cell) return null
  return (
    <div className="grid-first">
      <p>칸을 눌러 떠오르는 아이디어를 적으세요. 모든 칸을 채우지 않아도 됩니다.</p>
      <button className="btn sm pri" onClick={(event) => { event.stopPropagation(); add(set.role, set.id, { at: cell }) }}>「{cellName(set, cell)}」 칸에 첫 {set.name || plan.words[set.role]} 적기</button>
    </div>
  )
}

function GridCell({ set, cell, count, isOver, children }: { set: ItemSet; cell: Cell; count: number; isOver: boolean; children: React.ReactNode }) {
  const { add } = usePlan()
  const { view } = useAi()
  const name = cellName(set, cell)
  const target: IdeaTarget = { do: 'add', kind: set.role, setId: set.id, at: cell }
  const key = targetKey(target)
  const put = (): void => add(set.role, set.id, { at: cell })
  const state = [count ? '' : 'empty', isOver ? 'drop-here' : '', view.open === key ? 'asked-cell' : '', view.asks.has(key) ? 'has-ideas' : ''].join(' ')
  return (
    <div className={`grid-cell ${state}`} data-drop={CELLS} data-drop-id={cellId(cell)} role="group" aria-label={name}>
      {children}
      {count
        ? <Plus label={`${name} 칸에`} onClick={put} />
        : <><button className="cell-add" aria-label={`${name} 칸에 추가`} onClick={(event) => { event.stopPropagation(); put() }}>+</button><AiButton target={target} name={`${name} 칸`} /></>}
    </div>
  )
}

/** 격자의 가장자리에 적힌 칸 이름. 눌러서 고치고 X로 뺀다. */
function OptionName({ set, axis, option, token, className }: { set: ItemSet; axis: Axis; option: Axis['options'][number]; token: number; className: string }) {
  const { edit, say } = usePlan()
  const name = option.name || '이름 없는 칸'
  const remove = (): void => {
    const count = set.items.filter((item) => !item.out && item.at[axis.id] === option.id).length
    edit((before) => removeOption(before, set.id, axis.id, option.id), `칸 「${name}」 빼기`)
    if (count) say(`「${name}」에 있던 ${count}개를 「미배치」로 옮겼습니다`)
  }
  return (
    <span className={`option-name ${className}`} onClick={(event) => event.stopPropagation()}>
      <EditableText value={option.name} placeholder="칸 이름" focusToken={token} onCommit={(next) => edit((before) => renameOption(before, set.id, axis.id, option.id, next), '칸 이름 고치기')} />
      {axis.options.length > 1 && <button className="cross" aria-label={`칸 「${name}」 빼기`} title="칸을 빼도 항목은 「미배치」에 남습니다" onClick={remove}>✕</button>}
    </span>
  )
}
