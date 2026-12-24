import { useRef, type KeyboardEvent } from 'react'
import { josa } from '../../shared/korean'
import { activeUnits } from '../../shared/level'
import { amountDays, countOf, countSource, inGameCount, isSource, madeRecord, piecesOf, plannedCount, removeAmount, setCount, SOURCES, uncounted, updateAmount } from '../../shared/make'
import { pieceName, type PieceRef } from '../../shared/pieces'
import type { Amount, Plan } from '../../shared/plan'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { Mark } from '../plan/parts'
import { beginDrag } from '../ui/drag'
import type { Carry } from '../ui/useCarry'
import { Num } from './Num'
import { SORT } from './WhenColumns'

/** 칸 하나의 너비와 높이(사이까지, px). amount.css의 .cell과 같다. */
const CELL = { width: 28, height: 32 }

/** 종류마다 한 줄. 칸 하나가 만들 것 하나이고, 끝을 끌면 개수가 바뀐다. */
export function AmountRows({ shown, onHold, carry }: { shown: Plan; onHold: (plan: Plan | null) => void; carry: Carry }) {
  const { plan, edit } = usePlan()
  const most = Math.max(1, ...shown.make.amounts.map((amount) => amountDays(shown, amount)))
  // 빈 기획에서는 맨 위의 「다음에 정할 것」 하나만 권한다.
  const more = activeUnits(plan).length ? uncounted(plan) : []
  return (
    <section className="amount-rows" aria-label="종류마다 만들 개수" onClick={(event) => event.stopPropagation()}>
      <header className="zone-head"><h2>무엇을 몇 개</h2><span className="spec">끝을 끌면 개수가, 칸을 오른쪽으로 끌면 이번에 만들 것이 바뀜</span></header>
      {plan.make.amounts.map((amount) => <Row key={amount.id} amount={amount} shown={shown} most={most} onHold={onHold} carry={carry} />)}
      {more.length > 0 && (
        <p className="uncounted">
          <span>기획에 있는데 안 센 것</span>
          {more.map(({ source, count }) => {
            const { name, unit } = SOURCES[source]
            return <button key={source} className="btn sm" onClick={() => edit((before) => countSource(before, source), `${name} 세기`)}>{source === 'words' ? `대사 ${count * 100}자쯤` : `${name} ${count}${unit}`} 세기</button>
          })}
        </p>
      )}
    </section>
  )
}

function Row({ amount, shown, most, onHold, carry }: { amount: Amount; shown: Plan; most: number; onHold: (plan: Plan | null) => void; carry: Carry }) {
  const { plan, edit } = usePlan()
  const { view } = useGame()
  const cells = useRef<HTMLDivElement>(null)
  const { id, name, done, daysEach } = amount
  const isMade = (ref: PieceRef): boolean => view?.made.get(ref.piece.id)?.state === 'inGame'
  const pieces = piecesOf(plan, amount).sort((a, b) => Number(isMade(b)) - Number(isMade(a)))
  const now = shown.make.amounts.find((one) => one.id === id) ?? amount
  const count = countOf(shown, now)
  const saved = countOf(plan, amount)
  const planned = plannedCount(plan, amount)
  const days = amountDays(shown, now)
  const record = madeRecord(plan, view, amount)
  const inGame = inGameCount(plan, view, amount)

  const put = (values: Partial<Amount>, group: string): void => edit((before) => updateAmount(before, id, values), `${name} 고치기`, `amount:${id}:${group}`)
  const clamp = (value: number): number => Math.max(done, Math.min(999, value))
  const countAt = (dx: number, dy: number): number => {
    const perLine = Math.max(1, Math.floor((cells.current?.clientWidth ?? CELL.width) / CELL.width))
    return clamp(saved + Math.round(dx / CELL.width) + Math.round(dy / CELL.height) * perLine)
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (!step) return
    event.preventDefault()
    edit((before) => setCount(before, amount, clamp(saved + step)), `${name} 개수`, `amount:${id}:count`)
  }
  return (
    <div className="amount-row" role="group" aria-label={name}>
      <h3>{name}{isSource(amount.counts) && <button className="cross" aria-label={`${name} 그만 세기`} title="그만 세기" onClick={() => edit((before) => removeAmount(before, id), `${name} 그만 세기`)}>✕</button>}</h3>
      <div className="amount-cells" ref={cells}>
        {Array.from({ length: count }, (_, i) => <Cell key={pieces[i]?.piece.id ?? i} item={pieces[i]} isDone={i < done} carry={carry} />)}
        <button className="count-grip" role="slider" aria-label={`${name} 개수`} aria-valuenow={count} aria-valuemin={done} aria-valuemax={999} title="끌어서 개수 바꾸기" onKeyDown={onKeyDown} onPointerDown={(event) => beginDrag(event, {
          move: ({ dx, dy }) => onHold(setCount(plan, amount, countAt(dx, dy))),
          cancel: () => onHold(null),
          end: ({ dx, dy }) => {
            onHold(null)
            const next = countAt(dx, dy)
            if (next !== saved) edit((before) => setCount(before, amount, next), `${name} 개수`)
          }
        })} />
      </div>
      <div className="amount-count">
        <b>{count}개</b><span><Num value={done} max={count} label={`${name} 만든 것`} onChange={(value) => put({ done: value }, 'done')} />개 만듦</span>
        {amount.counts !== null && count !== planned && <button className="text-button" onClick={() => edit((before) => updateAmount(before, id, { count: null }), `${name} 개수를 기획에 맞추기`)}>기획에는 {planned}개</button>}
        {inGame !== null && inGame !== done && <button className="text-button" title="누르면 만든 것의 수를 게임에 맞춥니다" onClick={() => edit((before) => updateAmount(before, id, { done: inGame }), `${name} 만든 것을 게임에 맞추기`)}>게임에는 {inGame}개</button>}
      </div>
      <div className="amount-each">
        <span>하나에 <Num value={daysEach} step={0.1} label={`${name} 하나에 며칠`} onChange={(value) => put({ daysEach: value, recorded: false, said: true }, 'days')} />일 <em className={amount.recorded ? 'recorded' : amount.said ? '' : 'guess'}>{amount.recorded ? '만든 기록' : amount.said ? '내가 적음' : '짐작'}</em></span>
        {record && record.daysEach !== daysEach && (
          <button className="text-button recorded" title={`${dateText(record.from)}부터 ${dateText(record.to)}까지 ${record.count}개를 게임에 넣음. 누르면 이 속도로 셉니다`} onClick={() => edit((before) => updateAmount(before, id, { daysEach: record.daysEach, recorded: true }), `${josa(name, '을', '를')} 만든 기록으로 세기`)}>게임 기록으로는 {record.daysEach}일</button>
        )}
      </div>
      <div className="amount-days" title={`남은 일 ${Math.round(days * 10) / 10}일`}><i style={{ width: `${(days / most) * 100}%` }} /><span>{days ? `${Math.max(1, Math.round(days))}일` : count ? '다 됨' : ''}</span></div>
    </div>
  )
}

const dateText = (date: Date): string => `${date.getMonth() + 1}월 ${date.getDate()}일`

/** 만들 것 하나. 기획에 적은 것은 그림이 보이고 끌 수 있다. */
function Cell({ item, isDone, carry }: { item: PieceRef | undefined; isDone: boolean; carry: Carry }) {
  const { press, near } = usePlan()
  if (!item) return <i className={`cell ${isDone ? 'done' : ''}`} />
  const { id } = item.piece
  const name = pieceName(item)
  const hasMark = item.kind === 'person' || item.kind === 'item' || item.kind === 'foe'
  return (
    <button className={`cell named ${isDone ? 'done' : ''} ${carry.carried === id ? 'dragged' : ''} ${near(id)}`} data-piece={id} title={name} aria-label={name} onClick={() => press(id)} onPointerDown={(event) => carry.begin(event, id, name, [SORT])}>
      {hasMark ? <Mark piece={item.piece} size={16} /> : <span>{name.slice(0, 1)}</span>}
    </button>
  )
}
