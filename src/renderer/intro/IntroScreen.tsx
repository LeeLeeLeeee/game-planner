import { useState } from 'react'
import { joinCell, SESSION_STOPS, swapCells, TOTAL_STOPS, type LoopCell } from '../../shared/intro'
import { minutesText, quoted } from '../../shared/korean'
import { levelMinutes, saidMinutes } from '../../shared/level'
import { active, findPiece, pieceName, updatePiece } from '../../shared/pieces'
import type { Similar, Work } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { ConfButton, PieceBox, PieceText, Plus } from '../plan/parts'
import { Workspace } from '../plan/Workspace'
import { useCarry, type Carry } from '../ui/useCarry'
import { cellOf, FunRings } from './FunRings'
import { IntroLine, useIntro } from './IntroLine'
import { LoopTray } from './LoopTray'
import { StopRuler } from './StopRuler'
import './intro.css'

const isWhen = (id: string): id is 'next' | 'never' => id === 'next' || id === 'never'

/** 소개와 재미: 한 줄, 되풀이되는 재미의 고리 셋, 걸리는 시간, 비슷한 게임, 안 만들 것. */
export function IntroScreen() {
  const { plan, edit, selected } = usePlan()
  const [cell, setCell] = useState<LoopCell | null>(null)
  const carry = useCarry((id, spot) => {
    if (spot.group === 'not-now') {
      if (isWhen(spot.id)) edit((before) => updatePiece(before, 'work', id, { when: spot.id as 'next' | 'never' }), '안 만들 것 옮기기')
      return
    }
    const to = cellOf(spot.id)
    if (!to) return
    const from = cellOf(id)
    if (from) {
      edit((before) => swapCells(before, from, to), '재미의 칸 바꾸기')
      return
    }
    const ref = findPiece(plan, id)
    if (ref) edit((before) => joinCell(before, to, id), `${quoted(pieceName(ref), '을', '를')} 재미에 잇기`)
  })
  const target = cell && cell.loop === selected ? cell : null
  return (
    <Workspace className="intro-work">
      <div className="intro-main">
        <Sentence />
        <AiDock at="intro" />
        <FunRings carry={carry} cell={target} onCell={setCell} />
        <Times />
        <SimilarGames />
        <NotNow carry={carry} />
      </div>
      <LoopTray cell={target} carry={carry} />
      {carry.ghost}
    </Workspace>
  )
}

function Sentence() {
  const { plan } = usePlan()
  const { does, but } = plan.intro
  return (
    <section className="sentence" onClick={(event) => event.stopPropagation()}>
      <p className="say">
        <IntroLine field="who" placeholder="누가" label="한 줄 소개" />{' '}
        <IntroLine field="does" placeholder="무엇을 하는데" label="한 줄 소개" />{does && but && ','}{' '}
        <IntroLine field="but" placeholder="무엇이 막는다" label="한 줄 소개" />
        <AiButton target={{ do: 'intro' }} name="한 줄 소개" label="후보" />
      </p>
      <p className="audience"><small>누가 하나</small><IntroLine field="audience" placeholder="어떤 때, 어떤 사람" label="누가 하는 게임인가" /><AiButton target={{ do: 'intro', fields: ['audience'] }} name="누가 하나" /></p>
    </section>
  )
}

function Times() {
  const { plan, focus, nextKey } = usePlan()
  const put = useIntro()
  const { sessionMinutes, totalMinutes } = plan.intro
  const made = levelMinutes(plan)
  // 한 판에 끝나는 게임은 한 번 하는 시간을, 나머지는 끝까지 하는 시간을 레벨과 견준다.
  const isRun = ['time', 'fork'].includes(plan.level.shapes[0])
  const mark = made ? { value: made, label: `레벨을 더하면 ${minutesText(made)}` } : null
  const times = sessionMinutes && totalMinutes ? Math.max(1, Math.round(totalMinutes / sessionMinutes)) : 0
  const said = saidMinutes(plan)
  const isOff = said > 0 && made > 0 && Math.abs(said - made) / said > 0.2
  return (
    <section className={`times ${isOff ? 'off' : ''}`} onClick={(event) => event.stopPropagation()}>
      <header className="zone-head"><h2>걸리는 시간</h2>{times > 0 && <span className="spec">{minutesText(sessionMinutes)}씩 {times}번이면 끝</span>}</header>
      <StopRuler name="한 번에" stops={SESSION_STOPS} value={sessionMinutes} text={minutesText(sessionMinutes)} mark={isRun ? mark : null} unit={{ name: '분', minutes: 1 }} onChange={(value) => put({ sessionMinutes: value }, '한 번 하는 시간', 'sessionMinutes')} />
      <StopRuler name="끝까지" stops={TOTAL_STOPS} value={totalMinutes} text={totalMinutes ? minutesText(totalMinutes) : '안 정함'} mark={isRun ? null : mark} unit={{ name: '시간', minutes: 60 }} asked={nextKey === 'intro:totalMinutes'} focusToken={focus.key === 'intro:totalMinutes' ? focus.token : 0} onChange={(value) => put({ totalMinutes: value }, '끝까지 하는 시간', 'totalMinutes')} />
    </section>
  )
}

function SimilarGames() {
  const { plan, add } = usePlan()
  const games = active(plan.intro.similar)
  return (
    <section>
      <header className="zone-head"><h2>비슷한 게임과 다른 점</h2><AiButton target={{ do: 'add', kind: 'similar' }} name="비슷한 게임" /><Plus label="비슷한 게임" onClick={() => add('similar')} /></header>
      {!games.length && <p className="dim-text">하나만 적어도, 이 게임이 무엇을 다르게 하는지 또렷해집니다.</p>}
      <div className="overlaps">{games.map((game) => <Overlap key={game.id} game={game} title={plan.title || '이 게임'} />)}</div>
    </section>
  )
}

/** 겹친 두 원: 겹친 곳이 닮은 점, 이 게임 쪽이 다른 점. */
function Overlap({ game, title }: { game: Similar; title: string }) {
  return (
    <PieceBox id={game.id} className="overlap">
      <svg viewBox="0 0 400 170" aria-hidden="true"><ellipse className="theirs" cx="140" cy="85" rx="137" ry="82" /><ellipse className="ours" cx="260" cy="85" rx="137" ry="82" /></svg>
      <b className="their-name"><PieceText kind="similar" piece={game} field="name" placeholder="게임 이름" /></b>
      <p className="same"><small>닮은 점</small><PieceText kind="similar" piece={game} field="same" placeholder="무엇이 닮았나" /></p>
      <p className="different"><small>{title}만</small><PieceText kind="similar" piece={game} field="different" placeholder="무엇이 다른가" /></p>
      <ConfButton kind="similar" piece={game} />
    </PieceBox>
  )
}

const BINS = [{ when: 'next', name: '다음 게임으로', empty: '아깝지만 이번에는 아닌 것' }, { when: 'never', name: '안 만듦', empty: '이 게임에는 넣지 않을 것' }] as const

function NotNow({ carry }: { carry: Carry }) {
  const { plan, add } = usePlan()
  const work = active(plan.make.work)
  return (
    <section>
      <header className="zone-head"><h2>안 만들 것</h2></header>
      <div className="bins">
        {BINS.map(({ when, name, empty }) => {
          const mine = work.filter((one) => one.when === when)
          return (
            <div key={when} className={`bin ${when === 'never' ? 'never' : ''} ${carry.isOver('not-now', when) ? 'drop-here' : ''}`} data-drop="not-now" data-drop-id={when}>
              <header><h3>{name}</h3><Plus label={name} onClick={() => add('work', undefined, { when })} /></header>
              {!mine.length && <p className="dim-text">{empty}</p>}
              <div className="bin-items">{mine.map((one) => <NotNowItem key={one.id} work={one} carry={carry} />)}</div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function NotNowItem({ work, carry }: { work: Work; carry: Carry }) {
  return (
    <PieceBox id={work.id} className={`bin-item ${carry.carried === work.id ? 'dragged' : ''}`} onPointerDown={(event) => carry.begin(event, work.id, work.name || '이름 없음', ['not-now'])}>
      <i className="grip" aria-hidden="true" /><PieceText kind="work" piece={work} field="name" placeholder="무엇을 안 만드나" />
    </PieceBox>
  )
}
