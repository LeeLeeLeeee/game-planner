import { useRef, type KeyboardEvent } from 'react'
import { activeUnits } from '../../shared/level'
import { amountDays, countOf, countSource, doneProgress, inGameCount, isSource, madeRecord, plannedCount, removeAmount, rowPieces, setCount, SOURCES, toggleDone, uncounted, updateAmount } from '../../shared/make'
import { pieceName, type PieceRef } from '../../shared/pieces'
import type { Amount, Plan } from '../../shared/plan'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { Mark } from '../plan/parts'
import { beginDrag } from '../ui/drag'
import type { Carry } from '../ui/useCarry'
import { DoneNum, Num } from './Num'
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
    <section className="amount-rows" aria-label="종류별 제작 개수" onClick={(event) => event.stopPropagation()}>
      <header className="zone-head"><h2>종류별 제작 개수</h2><span className="spec">막대 끝을 끌어 개수를 조절하고, 이번에 만들지 않을 항목은 오른쪽으로 옮기세요</span></header>
      {plan.make.amounts.map((amount) => <Row key={amount.id} amount={amount} shown={shown} most={most} onHold={onHold} carry={carry} />)}
      {more.length > 0 && (
        <p className="uncounted">
          <span>아직 분량에 넣지 않은 항목</span>
          {more.map(({ source, count }) => {
            const { name, unit } = SOURCES[source]
            return <button key={source} className="btn sm" onClick={() => edit((before) => countSource(before, source), `${name} 포함`)}>{source === 'words' ? `대사 약 ${count * 100}자` : `${name} ${count}${unit}`} 포함하기</button>
          })}
        </p>
      )}
    </section>
  )
}

function Row({ amount, shown, most, onHold, carry }: { amount: Amount; shown: Plan; most: number; onHold: (plan: Plan | null) => void; carry: Carry }) {
  const { plan, edit, selected } = usePlan()
  const { view } = useGame()
  const cells = useRef<HTMLDivElement>(null)
  const { id, name, daysEach } = amount
  const now = shown.make.amounts.find((one) => one.id === id) ?? amount
  const count = countOf(shown, now)
  const { done, unnamed } = doneProgress(shown, now)
  const pieces = rowPieces(shown, now, view)
  const marked = new Set(now.doneIds)
  const isDone = (i: number): boolean => now.doneIds ? i < pieces.length && marked.has(pieces[i].piece.id) : i < done
  const saved = countOf(plan, amount)
  const planned = plannedCount(plan, amount)
  const days = amountDays(shown, now)
  const record = madeRecord(plan, view, amount)
  const inGame = inGameCount(plan, view, amount)
  const picked = pieces.findIndex(({ piece }) => piece.id === selected)
  const toggle = (index: number): void => edit((before) => toggleDone(before, amount, pieces[index].piece.id, view), `${name} 완료 표시`)
  const matchGame = (): void => {
    const active = new Set(pieces.map(({ piece }) => piece.id))
    const kept = (amount.doneIds ?? []).filter((key) => !active.has(key))
    const ids = pieces.filter(({ piece }) => view?.made.get(piece.id)?.state === 'inGame').slice(0, count).map(({ piece }) => piece.id)
    edit((before) => updateAmount(before, id, { doneIds: [...kept, ...ids], doneUnnamed: undefined }), `${name} 완료 표시`)
  }

  const put = (values: Partial<Amount>, group: string): void => edit((before) => updateAmount(before, id, values, view), `${name} 고치기`, `amount:${id}:${group}`)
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
      <h3>{name}{isSource(amount.counts) && <button className="cross" aria-label={`${name} 분량에서 빼기`} title="분량에서 빼기" onClick={() => edit((before) => removeAmount(before, id), `${name} 분량에서 빼기`)}>✕</button>}</h3>
      <div className="amount-cells" ref={cells}>
        {Array.from({ length: count }, (_, i) => <Cell key={pieces[i]?.piece.id ?? i} item={pieces[i]} isDone={isDone(i)} carry={carry} />)}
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
        <b>{count}개</b><span><DoneNum value={done} max={count} label={`${name} 완료 개수`} onChange={(value) => put({ done: value }, 'done')} />개 완료</span>
        {picked >= 0 && picked < count && <button className="text-button" onClick={() => toggle(picked)}>{isDone(picked) ? '완료 취소' : '완료 표시'}</button>}
        {amount.counts !== null && count !== planned && <button className="text-button" onClick={() => edit((before) => updateAmount(before, id, { count: null }), `${name} 개수를 기획에 맞추기`)}>기획에는 {planned}개</button>}
        {inGame !== null && inGame !== done && <button className="text-button" title="누르면 완료 개수를 게임에 맞춥니다" onClick={matchGame}>게임에는 {inGame}개</button>}
      </div>
      <div className="amount-each">
        <span>개당 <Num value={daysEach} step={0.1} label={`${name} 개당 작업일`} onChange={(value) => put({ daysEach: value, recorded: false, said: true }, 'days')} />일 <em className={amount.recorded ? 'recorded' : amount.said ? '' : 'guess'}>{amount.recorded ? '제작 기록' : amount.said ? '직접 입력' : '예상'}</em></span>
        {record && record.daysEach !== daysEach && (
          <button className="text-button recorded" title={`${dateText(record.from)}부터 ${dateText(record.to)}까지 ${record.count}개를 게임에 넣었습니다. 누르면 이 속도로 계산합니다`} onClick={() => edit((before) => updateAmount(before, id, { daysEach: record.daysEach, recorded: true }), `${name} 제작 기록으로 계산`)}>게임 기록 기준 {record.daysEach}일</button>
        )}
      </div>
      <div className="amount-days" title={`남은 작업 ${Math.round(days * 10) / 10}일`}><i style={{ width: `${(days / most) * 100}%` }} /><span>{days ? `${Math.max(1, Math.round(days))}일` : count ? '완료' : ''}</span></div>
      {unnamed > 0 && (
        <div className="amount-unnamed">
          <span>{unnamed}개는 어느 것인지 안 정함</span>
          {pieces.slice(0, count).map((ref, i) => !isDone(i) && (
            <button className="text-button" key={ref.piece.id} aria-label={`${pieceName(ref)} 완료로 정하기`} onClick={() => toggle(i)}>{pieceName(ref)}</button>
          ))}
        </div>
      )}
      {amount.done > saved && <p className="bad-text" style={{ gridColumn: '2 / -1' }}>완료 기록은 {amount.done}개지만 이번 게임에 남은 {saved}개만 완료로 셉니다.</p>}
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
