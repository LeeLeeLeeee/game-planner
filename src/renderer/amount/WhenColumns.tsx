import { amountFor, whenOf, type When } from '../../shared/make'
import { active, drawer, findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import type { Plan, Work } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { Mark, PieceBox, PieceText, Plus } from '../plan/parts'
import type { Carry } from '../ui/useCarry'
import { Num } from './Num'

/** 세 칸에 놓는 끌기의 이름. */
export const SORT = 'when'

const COLUMNS: { when: When; name: string; empty: string }[] = [
  { when: 'now', name: '이번 게임', empty: '화면이나 기능처럼 왼쪽 목록에 없는 작업을 추가하세요' },
  { when: 'next', name: '다음 게임', empty: '다음으로 미룰 항목을 끌어다 놓으세요' },
  { when: 'never', name: '만들지 않음', empty: '만들지 않을 항목을 끌어다 놓으세요' }
]

/** 왼쪽 줄에서 세는 것 가운데, 서랍에 든 것. */
const parked = (plan: Plan): PieceRef[] => drawer(plan).filter((ref) => ref.kind !== 'work' && pieceName(ref) !== '이름 없음' && amountFor(plan, ref))
function daysOf(plan: Plan, ref: PieceRef): number {
  if (ref.kind === 'work') return ref.piece.days
  const amount = amountFor(plan, ref)
  return amount?.doneIds?.includes(ref.piece.id) ? 0 : amount?.daysEach ?? 0
}

/** 이번, 다음 게임, 버림. 할 일과 왼쪽에서 끌어 온 것을 나눈다. */
export function WhenColumns({ carry, onMove }: { carry: Carry; onMove: (id: string, when: When) => void }) {
  const { plan, add, selected } = usePlan()
  const refs = [...active(plan.make.work).map((work): PieceRef => ({ kind: 'work', piece: work, set: null })), ...parked(plan)]
  const chosen = selected ? findPiece(plan, selected) : null
  const canMove = chosen !== null && (chosen.kind === 'work' || amountFor(plan, chosen) !== undefined)
  return (
    <div className="when-columns">
      {COLUMNS.map(({ when, name, empty }) => {
        const mine = refs.filter((ref) => whenOf(ref) === when)
        const days = Math.round(mine.reduce((sum, ref) => sum + daysOf(plan, ref), 0) * 10) / 10
        return (
          <section key={when} className={`when is-${when} ${carry.isOver(SORT, when) ? 'drop-here' : ''}`} data-drop={SORT} data-drop-id={when} aria-label={name}>
            <header className="zone-head"><h2>{name}</h2>{days > 0 && <span className="spec">{days}일</span>}{when === 'now' && <AiButton target={{ do: 'add', kind: 'work' }} name="작업" />}<Plus label={name} onClick={() => add('work', undefined, { when })} /></header>
            {canMove && whenOf(chosen) !== when && <button className="btn sm move-here" onClick={(event) => { event.stopPropagation(); onMove(chosen.piece.id, when) }}>여기로 옮기기</button>}
            {!mine.length && <p className="dim-text">{empty}</p>}
            {mine.map((ref) => <Card key={ref.piece.id} item={ref} days={daysOf(plan, ref)} carry={carry} />)}
          </section>
        )
      })}
    </div>
  )
}

function Card({ item, days, carry }: { item: PieceRef; days: number; carry: Carry }) {
  const { plan } = usePlan()
  const { id } = item.piece
  const done = amountFor(plan, item)?.doneIds?.includes(id)
  const hasMark = item.kind === 'person' || item.kind === 'item' || item.kind === 'foe'
  return (
    <PieceBox id={id} className={`when-card ${item.kind === 'work' && item.piece.clash && item.piece.when === 'now' ? 'clash' : ''} ${carry.carried === id ? 'dragged' : ''}`} onPointerDown={(event) => carry.begin(event, id, pieceName(item), [SORT])}>
      <i className="grip" aria-hidden="true" />
      {hasMark && <Mark piece={item.piece} size={18} />}
      <div>
        {item.kind === 'work' ? <WorkText work={item.piece} /> : <><b>{pieceName(item)}</b><small>{item.set?.name || kindLabel(plan, item.kind)}, {done ? '완료' : `${days}일`}</small></>}
      </div>
    </PieceBox>
  )
}

function WorkText({ work }: { work: Work }) {
  const { set, selected } = usePlan()
  return (
    <>
      <b><PieceText kind="work" piece={work} field="name" placeholder="무엇을 만드나요?" /></b>
      <small><Num value={work.days} step={0.5} label={`${work.name || '작업'} 작업일`} onChange={(days) => set('work', work.id, { days }, `days:${work.id}`)} />일{(work.clash || selected === work.id) && <button className={`clash-mark ${work.clash ? 'on' : ''}`} aria-pressed={work.clash} onClick={(event) => { event.stopPropagation(); set('work', work.id, { clash: !work.clash }) }}>기획 원칙과 충돌</button>}</small>
    </>
  )
}
