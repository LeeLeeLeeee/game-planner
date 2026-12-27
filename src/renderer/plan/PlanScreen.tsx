import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { NameChanges } from './NameChanges'
import { nextStep } from '../../shared/checks'
import { addPiece, addUnit, discard, takeOut, type Added } from '../../shared/edit'
import { applyIdea, declineIdea, isTooEmpty, targetKey } from '../../shared/ideas'
import { quoted } from '../../shared/korean'
import { amountFor, sortInto, whenOf, type When } from '../../shared/make'
import { addLink, connections, litBy, removeLink } from '../../shared/links'
import { findPiece, pieceName, updatePiece, type PieceKind } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import { SCREENS, type Screen } from '../../shared/screens'
import { AmountScreen } from '../amount/AmountScreen'
import { Asks } from '../ai/asks'
import { AiContext, type AiContextValue } from '../ai/context'
import { BoardScreen } from '../board/BoardScreen'
import { DocScreen } from '../doc/DocScreen'
import { GameContext } from '../game/context'
import { useGameState } from '../game/useGameState'
import { IntroScreen } from '../intro/IntroScreen'
import { ItemsScreen } from '../items/ItemsScreen'
import { LevelScreen } from '../level/LevelScreen'
import { LookScreen } from '../look/LookScreen'
import { MakeScreen } from '../make/MakeScreen'
import { RulesScreen } from '../rules/RulesScreen'
import { StoryScreen } from '../story/StoryScreen'
import { Sheet } from '../ui/Sheet'
import { commitTyping } from '../ui/EditableText'
import { Icon } from '../ui/Icon'
import { WorldScreen } from '../world/WorldScreen'
import { sameAs } from '../../shared/rules'
import { PlanContext, type DocSpot, type Nearness, type PlanContextValue } from './context'
import { screenLabel } from './kinds'
import type { PlanSession } from './session'
import { SaveNotice } from './SaveNotice'
import { TopBar } from './TopBar'

/** 기획이 Claude에 보내진다는 것을 알렸다는 표시. 이 컴퓨터에만 남는다. */
const TOLD_KEY = 'ai-told'

/** 새 조각의 이름이 든 칸. */
const NAME_FIELD: Partial<Record<PieceKind, string>> = { law: 'text', scene: 'title', loop: 'act', seed: 'text' }

const VIEWS: Record<Screen, () => ReactNode> = {
  doc: DocScreen, board: BoardScreen, intro: IntroScreen, world: WorldScreen, story: StoryScreen, rules: RulesScreen,
  items: ItemsScreen, level: LevelScreen, look: LookScreen, amount: AmountScreen, make: MakeScreen
}

const MOVED: Record<When, string> = { now: '이번 게임에 넣었습니다', next: '다음 게임으로 미뤘습니다', never: '제작에서 제외했습니다' }

export function PlanScreen({ session, onHome }: { session: PlanSession; onHome: () => void }) {
  const view = useSyncExternalStore(session.subscribe, session.getView)
  const { plan } = view
  const [screen, setScreen] = useState<Screen>('doc')
  const docSpot = useRef<DocSpot | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const [focus, setFocus] = useState({ key: '', token: 0 })
  const [fresh, setFresh] = useState<string | null>(null)
  const [shapeIndex, setShapeAt] = useState(0)
  const [openSet, setOpenSet] = useState<string | null>(null)
  const [question, ask] = useState<{ id: string; name: string; when?: When } | null>(null)
  const [rename, setRename] = useState<{ id: string; from: string; to: string } | null>(null)
  const [toast, setToast] = useState<{ text: string } | null>(null)
  const [told, setTold] = useState(() => localStorage.getItem(TOLD_KEY) !== null)
  const [asks] = useState(() => new Asks(window.planner, () => session.getView().plan))
  const askView = useSyncExternalStore(asks.subscribe, asks.getView)
  const [today] = useState(() => new Date())

  // 되돌리거나 밖에서 바뀌어 사라진 조각은 고른 것으로 치지 않는다.
  const selectedRef = picked ? findPiece(plan, picked) : null
  const selected = selectedRef && !selectedRef.piece.out ? picked : null
  const shapeAt = Math.min(shapeIndex, plan.level.shapes.length - 1)
  const shape = plan.level.shapes[shapeAt]

  const next = useMemo(() => nextStep(plan, today), [plan, today])
  const joined = useMemo(() => connections(plan), [plan])
  const lit = useMemo(() => (selected ? litBy(plan, selected, joined) : null), [plan, selected, joined])

  useEffect(() => window.planner.onChanged((change) => session.receive(change)), [session])
  useLeaveSaved(session)
  useEffect(() => () => asks.stopAll(), [asks])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  const edit = useCallback((change: (before: Plan) => Plan, label: string, group?: string) => session.edit(change, label, group), [session])
  const focusOn = useCallback((key: string) => setFocus((before) => ({ key, token: before.token + 1 })), [])
  const say = useCallback((text: string) => setToast(text ? { text } : null), [])
  const game = useGameState(plan, say)
  const select = useCallback((id: string | null) => {
    setPicked(id)
    setLinking(false)
    setFresh(null)
    setFocus((before) => ({ ...before, key: '' }))
  }, [])

  const move = (id: string, when?: When, finished?: boolean): void => {
    ask(null)
    // 완료 수 입력 직후 끌기 시작하면 포인터를 누른 뒤에야 입력이 확정된다.
    const current = session.getView().plan
    const ref = findPiece(current, id)
    if (!ref || whenOf(ref) === when) return
    const name = pieceName(ref)
    const amount = amountFor(current, ref)
    if (finished === undefined && whenOf(ref) === 'now' && amount && amount.done > 0 && !amount.doneIds) {
      ask({ id, name, when })
      return
    }
    edit(before => when || amount ? sortInto(before, id, when ?? 'never', finished, game.view) : takeOut(before, id),
      `「${name}」 ${when ? '옮기기' : '빼기'}`)
    if (!when) select(null)
    const message = when ? MOVED[when] + (ref.kind !== 'work' && when !== 'now' ? '. 보관함에 있습니다' : '') : '보관함에 넣었습니다'
    say(`${quoted(name, '을', '를')} ${message}`)
  }

  const value: PlanContextValue = {
    folder: session.folder, plan, today, edit, selected, select, connections: joined, linking, setLinking, focus, next, nextKey: next?.field ? `${next.piece ?? 'intro'}:${next.field}` : '', fresh, shape, shapeAt, setShapeAt, openSet, setOpenSet, say, screen, docSpot, create,
    set: (kind, id, values, group) => {
      const ref = findPiece(plan, id)
      // 같은 것으로 이은 성장과 아이템은 한쪽 이름만 바꾸면 갈라지므로 함께 바꾼다.
      const twin = 'name' in values ? sameAs(plan, id) : null
      const name = 'name' in values ? String(values.name) : ''
      if (ref?.kind === 'person' && ref.piece.name && name && name !== ref.piece.name) {
        setRename({ id, from: ref.piece.name, to: name })
      }
      edit((before) => {
        const next = updatePiece(before, kind, id, values)
        return twin ? updatePiece(next, twin.kind, twin.piece.id, { name }) : next
      }, ref ? `「${pieceName(ref)}」 고치기` : '고치기', group ?? (id === fresh ? `new:${id}` : undefined))
    },
    add: (kind, setId, values) => create(kind, (before) => addPiece(before, kind, values, setId), '추가'),
    addUnit: (after) => create('unit', (before) => addUnit(before, shape, after), `${plan.words.unit} 추가`),
    move, remove: (id) => move(id),
    goNext: () => {
      const after = nextStep(session.getView().plan, today)
      if (!after?.field || after.screen !== 'board') return
      select(null)
      focusOn(`${after.piece ?? 'intro'}:${after.field}`)
    },
    giveUpFresh: () => {
      if (!fresh) return
      setFresh(null)
      if (selected === fresh) select(null)
      edit((before) => discard(before, fresh), '빈 항목 지우기', `new:${fresh}`)
    },
    press: (id) => {
      if (!linking || !selected) {
        select(id === selected ? null : id)
        return
      }
      if (id === selected) return
      const link = joined.get(selected)?.get(id)
      if (link === null) {
        say('레벨이나 이야기에 적은 내용에 따라 자동으로 연결된 항목입니다. 그 내용을 고치면 연결이 끊깁니다')
        return
      }
      if (link) edit((before) => removeLink(before, selected, id), '연결 끊기')
      else edit((before) => addLink(before, selected, id), '연결하기')
    },
    near: (id): Nearness => {
      if (!lit) return ''
      if (id === selected) return 'sel'
      return lit.has(id) ? 'lit' : 'dim'
    },
    go: (to, piece = null, field = null) => {
      if (to === 'doc' && (piece || field)) docSpot.current = null
      const back = to === 'doc' && docSpot.current?.piece ? findPiece(session.getView().plan, docSpot.current.piece) : null
      setScreen(to)
      select(back && !back.piece.out ? back.piece.id : piece)
      if (field) focusOn(`${piece ?? 'intro'}:${field}`)
    }
  }

  const startAsk = (key: string): void => {
    commitTyping()
    if (told && !isTooEmpty(session.getView().plan)) void asks.start(key)
  }
  const ai: AiContextValue = {
    view: askView, told, start: startAsk, stop: (key) => asks.stop(key), close: asks.close,
    press: (target) => {
      const key = targetKey(target)
      // 다른 화면에서 열어 둔 것이면 닫지 않고 여기로 옮겨 온다.
      if (askView.open === key && askView.asks.get(key)?.screen === screen) {
        asks.close()
        return
      }
      const ask = asks.open(target, screen)
      if (!ask.cards && !ask.running) startAsk(ask.key)
    },
    agree: (key) => {
      localStorage.setItem(TOLD_KEY, new Date().toISOString())
      setTold(true)
      void asks.start(key)
    },
    pick: (ask, idea) => {
      const put = applyIdea(session.getView().plan, ask.target, idea)
      if (!put.ok) {
        say(put.reason)
        return
      }
      edit(() => put.plan, put.label)
      // 더하기는 남은 후보도 쓸 수 있다. 채우기는 바탕이 된 글이 바뀌어 남은 것이 맞지 않는다.
      if (ask.target.do === 'add') asks.take(ask.key, idea.id)
      else asks.forget(ask.key)
      asks.close()
      select(put.id)
      say(put.notice ?? (idea.way ? '다시 썼습니다. 되돌리기를 누르면 이전 글로 돌아갑니다' : '「구상 중」으로 넣었습니다. 되돌리기를 누르면 취소됩니다'))
    },
    decline: (ask, idea, why) => {
      edit((before) => declineIdea(before, ask.target, idea, why), 'AI 후보 거절')
      asks.take(ask.key, idea.id)
    }
  }

  function create(kind: PieceKind, make: (before: Plan) => Added, label: string, keep = false): void {
    let id = ''
    edit((before) => {
      const result = make(before)
      id = result.id
      return result.plan
    }, label)
    if (!keep) select(id)
    setFresh(id)
    focusOn(`${id}:${NAME_FIELD[kind] ?? 'name'}`)
  }

  const step = (kind: 'undo' | 'redo'): void => {
    commitTyping()
    void session[kind]()
  }
  const goHome = async (): Promise<void> => {
    commitTyping()
    await session.flush()
    const { error, conflict } = session.getView()
    if (!error && !conflict) onHome()
  }

  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined)
  keys.current = (event) => {
    const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      step(event.shiftKey ? 'redo' : 'undo')
      return
    }
    if (event.key === 'Escape') {
      if (linking) setLinking(false)
      else select(null)
      return
    }
    // 긴장은 곡선이 보이는 화면에서만 바꾼다.
    if (screen !== 'board' && screen !== 'level') return
    if (typing || !selectedRef || selectedRef.kind !== 'unit' || !selected) return
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const tension = Math.max(1, Math.min(5, selectedRef.piece.tension + (event.key === 'ArrowUp' ? 1 : -1)))
    if (tension !== selectedRef.piece.tension) value.set('unit', selected, { tension }, `tension:${selected}`)
  }
  useEffect(() => {
    const listen = (event: KeyboardEvent): void => keys.current(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const View = VIEWS[screen]
  const [g1, g2] = plan.look.colors
  const [p0, p1] = plan.look.palette
  // 게임 색은 기획마다 다르므로 CSS 변수로 넘긴다. CSSProperties에는 변수 이름이 없다.
  const colors = { '--g1': g1, '--g2': g2, '--p0': p0, '--p1': p1 } as CSSProperties

  return (
    <PlanContext.Provider value={value}><GameContext.Provider value={game}><AiContext.Provider value={ai}>
      <div className="app" style={colors}>
        <TopBar view={view} onHome={() => void goHome()} onUndo={() => step('undo')} onRedo={() => step('redo')} />
        <SaveNotice session={session} view={view} />
        <div className="body">
          {screen !== 'doc' && <div className="rail-side">
            <button className="to-doc" onClick={() => value.go('doc')}><Icon name="story" />문서로 돌아가기</button>
            <nav className="rail" aria-label="도구">
              {SCREENS.map((one) => {
                const label = screenLabel(plan, one)
                return <button key={one} className={screen === one ? 'on' : ''} aria-current={screen === one ? 'page' : undefined} title={label} onClick={() => value.go(one, selected)}><Icon name={one} /><span>{label}</span></button>
              })}
            </nav>
          </div>}
          <View />
        </div>
        {question && (
          <Sheet title="이 도구는 다 만들었나요?" onClose={() => ask(null)}>
            <p>{quoted(question.name, '을', '를')} 옮기기 전에 확인해 주세요. 이 줄에는 완료 개수만 적혀 있어요. 남은 완료 표시는 앞에서부터 붙입니다.</p>
            <footer className="sheet-foot">
              <button className="btn" onClick={() => ask(null)}>취소</button>
              <button className="btn" onClick={() => move(question.id, question.when, false)}>아직이에요</button>
              <button className="btn pri" onClick={() => move(question.id, question.when, true)}>다 만들었어요</button>
            </footer>
          </Sheet>
        )}
        {rename && plan.story.people.some((one) => one.id === rename.id && !one.out && one.name === rename.to) &&
          <NameChanges key={JSON.stringify(rename)} from={rename.from} to={rename.to} close={() => setRename(null)} />}
        {toast && <div className="toast" role="status">{toast.text}</div>}
      </div>
    </AiContext.Provider></GameContext.Provider></PlanContext.Provider>
  )
}

/** 저장이 남았으면 창 닫기를 멈추고, 다 쓴 뒤에 닫는다. */
function useLeaveSaved(session: PlanSession): void {
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent): void => {
      commitTyping()
      const { saving, conflict, error } = session.getView()
      if (!saving || conflict || error) return
      event.preventDefault()
      void session.flush().then(() => {
        const after = session.getView()
        // 저장하지 못했으면 창을 남겨 알림에서 고르게 한다.
        if (!after.conflict && !after.error) window.close()
      })
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [session])
}
