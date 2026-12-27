import { useState } from 'react'
import { VIEW_LABELS } from '../../shared/genres'
import type { NewRoomsRequest } from '../../shared/game'
import { newRoomsRequest, resendRequest, type Built } from '../../shared/handoff'
import { roomsSummary } from '../../shared/handoffSummary'
import { quoted } from '../../shared/korean'
import { activeUnits } from '../../shared/level'
import { linkPiece, setNoArt, type GameView, type Made } from '../../shared/match'
import { active, findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import { useGame } from '../game/context'
import { usePlan } from '../plan/context'
import { Workspace } from '../plan/Workspace'
import { Popover } from '../ui/Popover'
import { useCarry, type Carry } from '../ui/useCarry'
import { Gaps } from './Gaps'
import { GamePick } from './GamePick'
import { Loose } from './Loose'
import { MakeCard } from './MakeCard'
import { MakeSide } from './MakeSide'
import { SendSheet } from './SendSheet'
import { StartGame } from './StartGame'
import './make.css'

/** 만들기: 기획한 것이 게임에 어디까지 있나. aixel과 Workbench에 넘기고, 기획과 게임이 다른 곳을 고른다. */
export function MakeScreen() {
  const { games, link, game, failed, view, reload, problem, setProblem } = useGame()
  const registered = games?.find((one) => one.link.folder === link?.folder)?.name
  return (
    <Workspace className="mk">
      {problem && <div className="notice bad" role="alert" onClick={(event) => event.stopPropagation()}><span>{problem}</span><button className="cross" aria-label="닫기" onClick={() => setProblem(null)}>✕</button></div>}
      {!link && games && <StartGame />}
      {!link && !games && <p className="mk-wait">게임 목록을 읽는 중</p>}
      {link && failed && (
        <div className="mk-start" onClick={(event) => event.stopPropagation()}>
          <h2>연결한 게임을 읽지 못했습니다</h2>
          <p>{registered || link.id}</p>
          <p className="bad-text">{failed}</p>
          <p className="dim-text">{link.folder}</p>
          <div className="mk-row"><button className="btn" onClick={reload}>다시 읽기</button><Popover className="mk-games" label="다른 게임 연결하기">{(close) => <GamePick close={close} />}</Popover></div>
        </div>
      )}
      {link && !failed && !view && <p className="mk-wait">게임을 읽는 중</p>}
      {game && view && <Linked view={view} name={registered || game.name} />}
    </Workspace>
  )
}

interface Group { key: string; name: string; refs: PieceRef[] }

/** 시간이나 하루로 나눈 단위는 방이 아니므로, 방에 이은 적이 있을 때만 만들 것으로 센다. */
function hasRooms(plan: Plan, view: GameView): boolean {
  if (plan.level.shapes.some((shape) => shape !== 'time' && shape !== 'days')) return true
  return activeUnits(plan).some((unit) => unit.room !== null || view.made.get(unit.id)?.room)
}

function groupsOf(plan: Plan): Group[] {
  const refs = (list: { id: string }[]): PieceRef[] => list.flatMap(({ id }) => findPiece(plan, id) ?? [])
  return [
    { key: 'people', name: '인물', refs: refs(active(plan.story.people)) },
    ...plan.sets.map((set) => ({ key: set.id, name: set.name || plan.words[set.role], refs: refs(active(set.items)) }))
  ].filter((group) => group.refs.length)
}

const ORDER: Record<Made['state'], number> = { inGame: 0, making: 1, none: 2, noArt: 3 }

function Linked({ view, name }: { view: GameView; name: string }) {
  const { plan, edit, say, select } = usePlan()
  const { game, link, opening, openWorkbench, setProblem } = useGame()
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  /** 보내기 전에 확인하는 중인 요청. */
  const [asked, setAsked] = useState<NewRoomsRequest | null>(null)
  const stateOf = (ref: PieceRef): Made['state'] => view.made.get(ref.piece.id)?.state ?? 'none'
  const sorted = (refs: PieceRef[]): PieceRef[] => [...refs].sort((a, b) => ORDER[stateOf(a)] - ORDER[stateOf(b)])
  const count = (refs: PieceRef[], state: Made['state']): number => refs.filter((ref) => stateOf(ref) === state).length

  const carry = useCarry((id, spot) => {
    const ref = findPiece(plan, spot.id)
    if (!ref) return
    edit((before) => linkPiece(before, spot.id, id), `「${pieceName(ref)}」 게임과 연결`)
    say(`${quoted(pieceName(ref), '을', '를')} 게임에 있는 항목과 연결했습니다`)
    // 이름이 같은 다른 조각에도 이을지 옆 칸에서 바로 묻는다.
    select(spot.id)
  })
  if (!game || !link) return null

  const groups = groupsOf(plan)
  const units: PieceRef[] = hasRooms(plan, view) ? activeUnits(plan).flatMap((unit) => findPiece(plan, unit.id) ?? []) : []
  const all = [...groups.flatMap((group) => group.refs), ...units]
  const free = units.filter((ref) => stateOf(ref) === 'none').map((ref) => ref.piece.id)
  const picked = free.filter((id) => chosen.has(id))
  const hasMade = units.some((ref) => view.made.get(ref.piece.id)?.room)

  const ask = (built: Built<NewRoomsRequest>): void => {
    setProblem(built.ok ? null : built.reason)
    setAsked(built.ok ? built.request : null)
  }
  const makeRooms = (ids: string[]): void => ask(newRoomsRequest(plan, game, view, ids))
  const send = async (request: NewRoomsRequest): Promise<void> => {
    setAsked(null)
    if (await openWorkbench(request)) setChosen(new Set())
  }
  const toggle = (id: string): void => setChosen((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  })

  return (
    <>
      <header className="mk-head" onClick={(event) => event.stopPropagation()}>
        <span className="dim-text">연결한 게임</span>
        <h2 title={name === game.name ? game.folder : `Godot · ${game.name}\n${game.folder}`}>{name}</h2>
        <span className="spec">{game.screen.width}×{game.screen.height}, {VIEW_LABELS[game.view.value]}</span>
        <span className="mk-counts">
          <span><i className="made-dot inGame" />게임에 있음 <b>{count(all, 'inGame')}</b></span>
          <span><i className="made-dot making" />만드는 중 <b>{count(all, 'making')}</b></span>
          <span><i className="made-dot none" />제작 전 <b>{count(all, 'none')}</b></span>
        </span>
        <button className="btn sm" disabled={opening !== null} onClick={() => void openWorkbench({ screen: 'game', folder: game.folder })}>{opening === 'workbench' ? 'Workbench 여는 중' : 'Workbench에서 열기'}</button>
        <Popover className="mk-games" buttonClass="btn sm" label="다른 게임 연결하기">{(close) => <GamePick close={close} />}</Popover>
      </header>
      <Troubles />
      <div className="mk-body">
        <div className="mk-main">
          <div className="mk-scroll">
            {!all.length && <p className="mk-wait">기획 전체에서 인물, {plan.words.foe}, {plan.words.item}, {plan.words.unit} 등을 추가하면 여기에 제작 목록이 나옵니다.</p>}
            {groups.map((group) => <AssetGroup key={group.key} name={group.name} refs={sorted(group.refs)} view={view} carry={carry} />)}
            {units.length > 0 && (
              <section className="mk-group" aria-label={plan.words.unit}>
                <header>
                  <h3>{plan.words.unit}</h3><span>{count(units, 'inGame')} / {units.length}</span>
                  {(hasMade || free.length > 0) && (
                    <div className="mk-row" onClick={(event) => event.stopPropagation()}>
                      {hasMade && <button className="btn sm" title="이미 만든 방의 목표, 문 조건, 스케치를 다시 보냅니다" disabled={opening !== null} onClick={() => ask(resendRequest(plan, game, view))}>기획 다시 보내기</button>}
                      {free.length > 0 && <><button className="text-button" onClick={() => setChosen(picked.length === free.length ? new Set() : new Set(free))}>{picked.length === free.length ? '선택 해제' : '제작 전인 항목 모두 고르기'}</button>
                      <button className="btn sm pri" disabled={!picked.length || opening !== null} onClick={() => makeRooms(picked)}>{picked.length ? `빈 방 ${picked.length}개 만들기` : '빈 방 만들기'}</button></>}
                    </div>
                  )}
                </header>
                <div className="mk-cards wide">
                  {sorted(units).map((ref) => <MakeCard key={ref.piece.id} item={ref} made={view.made.get(ref.piece.id)} over={carry.isOver('room', ref.piece.id)} check={stateOf(ref) === 'none' ? { on: chosen.has(ref.piece.id), toggle: () => toggle(ref.piece.id) } : undefined} />)}
                </div>
              </section>
            )}
          </div>
          <Loose loose={view.loose} carry={carry} />
        </div>
        <aside className="side mk-side" onClick={(event) => event.stopPropagation()}>
          <MakeSide view={view} onMakeRoom={(id) => makeRooms([id])} />
          <Gaps view={view} />
        </aside>
      </div>
      {asked && <SendSheet summary={roomsSummary(plan, view, asked)} onClose={() => setAsked(null)} onSend={() => void send(asked)} />}
      {carry.ghost}
    </>
  )
}

/** 인물이나 목록 하나. 그림 없이 쓰는 것은 셈에서 빼고 끝에 접어 둔다. */
function AssetGroup({ name, refs, view, carry }: { name: string; refs: PieceRef[]; view: GameView; carry: Carry }) {
  const { edit, selected } = usePlan()
  const [open, setOpen] = useState(false)
  const inState = (state: Made['state']): PieceRef[] => refs.filter((ref) => view.made.get(ref.piece.id)?.state === state)
  const [plain, none] = [inState('noArt'), inState('none')]
  const toMake = refs.filter((ref) => !plain.includes(ref))
  // 접힌 것을 고르고 왔으면 펴서 보인다.
  const isOpen = open || plain.some((ref) => ref.piece.id === selected)
  const put = (list: PieceRef[], noArt: boolean): void => edit((before) => setNoArt(before, list.map((ref) => ref.piece.id), noArt), noArt ? `「${name}」 그림 없이 쓰기` : `「${name}」 제작 목록에 다시 넣기`)
  const card = (ref: PieceRef) => <MakeCard key={ref.piece.id} item={ref} made={view.made.get(ref.piece.id)} over={carry.isOver('asset', ref.piece.id)} />
  return (
    <section className="mk-group" aria-label={name}>
      <header>
        <h3>{name}</h3>{toMake.length > 0 && <span>{inState('inGame').length} / {toMake.length}</span>}
        {none.length > 0 && <button className="text-button mk-plain-all" title="그림이 필요 없는 항목은 남은 작업에서 뺍니다" onClick={(event) => { event.stopPropagation(); put(none, true) }}>{none.length === refs.length ? '모두' : `제작 전인 ${none.length}개`} 그림 없이 쓰기</button>}
      </header>
      {toMake.length > 0 && <div className="mk-cards">{toMake.map(card)}</div>}
      {plain.length > 0 && (
        <div className="mk-plain" onClick={(event) => event.stopPropagation()}>
          <button className="text-button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>그림 없이 씀 {plain.length}</button>
          {isOpen && <button className="text-button" onClick={() => put(plain, false)}>모두 제작 목록에 다시 넣기</button>}
        </div>
      )}
      {isOpen && plain.length > 0 && <div className="mk-cards">{plain.map(card)}</div>}
    </section>
  )
}

/** 이은 게임에서 못 읽은 것과, aixel에 넘기려면 먼저 할 일. */
function Troubles() {
  const { edit } = usePlan()
  const { game, link, setProblem } = useGame()
  if (!game || !link) return null
  const pick = async (): Promise<void> => {
    const answer = await window.planner.pickLibrary()
    if (!answer) return
    if (!answer.ok) {
      setProblem(answer.reason)
      return
    }
    edit((before) => ({ ...before, game: { ...before.game, ...link, library: answer.picked } }), 'aixel 라이브러리 고르기')
  }
  return (
    <>
      {game.problems.map((text) => <p key={text} className="mk-trouble bad-text">{text}</p>)}
      {!game.library && <div className="mk-trouble" onClick={(event) => event.stopPropagation()}>aixel 라이브러리를 고르면 aixel에서 에셋을 만들고, 만드는 중인 그림도 볼 수 있습니다. 라이브러리가 없으면 aixel에서 「라이브러리 열기」로 빈 폴더를 고르고 「새 라이브러리로 만들기」를 누르세요. <button className="btn sm" onClick={() => void pick()}>라이브러리 고르기</button></div>}
      {game.library && !game.isInLibrary && <p className="mk-trouble">아직 이 게임이 aixel 라이브러리와 연결되지 않았습니다. Workbench에서 연결하면 새 에셋에 게임의 색과 크기가 자동으로 적용됩니다.</p>}
    </>
  )
}

