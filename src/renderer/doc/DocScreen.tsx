import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { activePieces, findPiece, pieceName } from '../../shared/pieces'
import { homeOf } from '../../shared/screens'
import { GenreMenu } from '../board/GenreMenu'
import { Minutes } from '../board/Center'
import { IntroLine } from '../intro/IntroLine'
import { usePlan } from '../plan/context'
import { screenLabel } from '../plan/kinds'
import { EditableText } from '../ui/EditableText'
import { CHAPTERS, chapterPieces, type Chapter } from './chapters'
import { ChapterBody } from './ChapterBody'
import { DocSide } from './DocSide'
import './doc.css'

const WIDE = '(min-width: 1180px)'
const fieldOf = (target: EventTarget | null): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>('[data-field]') : null)
const isChapter = (id: string): id is Chapter => CHAPTERS.some((one) => one === id)

/** 기획을 열면 먼저 보이는 문서. 왼쪽에서 쓸 곳을 찾고, 가운데에서 바로 쓰고, 오른쪽에서 그 대목의 도구를 연다. */
export function DocScreen() {
  const { plan, edit, selected, select, docSpot, focus, go, nextKey, focusOnNext } = useDoc()
  const box = useRef<HTMLDivElement>(null)
  // 조각이 아닌 글(소개, 배경, 첫 장면) 가운데 커서가 있는 칸.
  const [here, setHere] = useState<string | null>(docSpot.current?.field ?? null)
  const [chapter, setChapter] = useState<Chapter>('intro')
  const [jump, setJump] = useState({ to: '', token: 0 })
  const [side, setSide] = useState<boolean | null>(null)
  const isWide = useWide(() => setSide(null))
  const isSideOpen = side ?? isWide

  const find = (part: string): HTMLElement | null => box.current?.querySelector<HTMLElement>(`[data-part="${CSS.escape(part)}"]`) ?? null

  // 도구에서 돌아오면 보던 자리와 커서를 되살린다. 쓰던 조각이 없어졌으면 그 장의 제목으로 간다.
  useLayoutEffect(() => {
    const spot = docSpot.current
    const doc = box.current
    if (!spot || !doc) return
    if (spot.piece && !activePieces(plan).has(spot.piece)) {
      find(`chapter:${spot.chapter}`)?.scrollIntoView({ block: 'start' })
      return
    }
    doc.scrollTop = spot.top
    const field = spot.field ? doc.querySelector<HTMLElement>(`[data-field="${CSS.escape(spot.field)}"]`) : null
    if (field) putCaret(field, spot.caret)
    // 화면을 처음 그릴 때 한 번만 되살린다.
  }, [])

  // 한 줄 소개를 다 쓰지 않은 기획은 다음에 쓸 칸에서 시작한다.
  useEffect(() => {
    if (!docSpot.current?.field && !selected && /^intro:(who|does|but)$/.test(nextKey)) go('doc', null, nextKey.slice('intro:'.length))
  }, [])

  // 다른 곳에서 고른 조각이 보이게 한다. 그 안에서 쓰는 중이면 움직이지 않는다.
  const isFirst = useRef(true)
  useLayoutEffect(() => {
    const isBack = isFirst.current && docSpot.current !== null
    isFirst.current = false
    const part = selected && !isBack ? find(selected) : null
    if (part && !part.contains(document.activeElement)) part.scrollIntoView({ block: 'nearest' })
  }, [selected, docSpot])
  useLayoutEffect(() => {
    if (jump.token) find(jump.to)?.scrollIntoView({ block: 'start' })
  }, [jump])

  const remember = (values: Partial<NonNullable<typeof docSpot.current>>): void => {
    docSpot.current = { top: box.current?.scrollTop ?? 0, chapter, piece: selected, field: null, caret: 0, ...docSpot.current, ...values }
  }
  const latest = useRef(remember)
  latest.current = remember
  useEffect(() => {
    const onMove = (): void => {
      const selection = document.getSelection()
      const field = fieldOf(selection?.focusNode?.parentElement ?? null) ?? fieldOf(selection?.focusNode ?? null)
      if (!selection || !field || !box.current?.contains(field) || document.activeElement !== field) return
      latest.current({ field: field.dataset.field ?? null, caret: caretIn(field, selection) })
    }
    document.addEventListener('selectionchange', onMove)
    return () => document.removeEventListener('selectionchange', onMove)
  }, [])
  useEffect(() => {
    const isElsewhere = selected && !docSpot.current?.field?.startsWith(`${selected}:`)
    latest.current({ piece: selected, ...(selected ? { chapter: chapterOf(selected) } : {}), ...(isElsewhere ? { field: null, caret: 0 } : {}) })
  }, [selected])

  const chapterOf = (id: string): Chapter => {
    const ref = findPiece(plan, id)
    const home = ref ? homeOf(ref.kind) : ''
    return isChapter(home) ? home : chapter
  }

  const onScroll = (): void => {
    const doc = box.current
    if (!doc) return
    const top = doc.getBoundingClientRect().top + 120
    const passed = CHAPTERS.filter((one) => (find(`chapter:${one}`)?.getBoundingClientRect().top ?? Infinity) <= top)
    const now = passed.at(-1) ?? 'intro'
    setChapter(now)
    remember({ top: doc.scrollTop, ...(selected ? {} : { chapter: now }) })
  }
  const onFocus = (event: FocusEvent): void => {
    const key = fieldOf(event.target)?.dataset.field
    if (!key) return
    const id = key.slice(0, key.indexOf(':'))
    if (findPiece(plan, id)) {
      if (selected !== id) select(id)
      setHere(null)
      return
    }
    if (selected) select(null)
    setHere(key)
  }
  const onClick = (event: MouseEvent): void => {
    const part = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-piece-part]')?.dataset.part : undefined
    if (part && part !== selected) select(part)
    if (part || fieldOf(event.target)) return
    select(null)
    setHere(null)
    remember({ piece: null, field: null, caret: 0 })
  }

  const open = (part: string, isPiece: boolean): void => {
    select(isPiece ? part : null)
    setJump((before) => ({ to: part, token: before.token + 1 }))
    // 다른 대목으로 옮겼으니 앞에서 쓰던 칸으로 커서를 되돌리지 않는다.
    setHere(null)
    remember({ field: null, caret: 0 })
  }
  const refs = chapterPieces(plan, chapter)

  return (
    <>
      <nav className="toc" aria-label="목차">
        <h2>목차</h2>
        {CHAPTERS.map((one) => (
          <div key={one}>
            <button className={one === chapter ? 'on' : ''} aria-current={one === chapter ? 'location' : undefined} onClick={() => open(`chapter:${one}`, false)}>{screenLabel(plan, one)}</button>
            {one === chapter && refs.map((ref) => (
              <button key={ref.piece.id} className={`toc-piece ${ref.piece.id === selected ? 'sel' : ''}`} title={pieceName(ref)} onClick={() => open(ref.piece.id, true)}>{pieceName(ref)}</button>
            ))}
          </div>
        ))}
      </nav>
      <main className="doc" ref={box} onScroll={onScroll} onFocusCapture={onFocus} onClick={onClick} onKeyDownCapture={focusOnNext}>
        <article className="doc-page">
          <h1><EditableText value={plan.title} placeholder="이름 없는 게임" name="title:title" onCommit={(title) => edit((before) => ({ ...before, title }), '게임 이름')} /></h1>
          <p className="doc-say">
            <IntroLine field="who" placeholder="누가" label="한 줄 소개" />{' '}
            <IntroLine field="does" placeholder="무엇을 하려는데" label="한 줄 소개" />{plan.intro.does && plan.intro.but && ','}{' '}
            <IntroLine field="but" placeholder="어떤 문제가 생기나요?" label="한 줄 소개" />
          </p>
          <div className="meta">
            <GenreMenu />
            <Minutes label="1회 플레이" unit="분" field="sessionMinutes" scale={1} step={5} />
            <Minutes label="총 플레이" unit="시간" field="totalMinutes" scale={60} step={0.5} />
          </div>
          {CHAPTERS.map((one, at) => (
            <section key={one} className="doc-chapter" data-part={`chapter:${one}`} aria-label={screenLabel(plan, one)}>
              <h2><small>{String(at + 1).padStart(2, '0')}</small>{screenLabel(plan, one)}</h2>
              <ChapterBody chapter={one} isOpen={(key) => here === key || focus.key === key} />
            </section>
          ))}
        </article>
      </main>
      {isSideOpen
        ? <DocSide chapter={chapter} onOpen={(id) => open(id, true)} onClose={() => setSide(false)} />
        : <button className="side-open" onClick={() => setSide(true)}>관련 도구</button>}
    </>
  )
}

/** 문서가 쓰는 기획 값과, Enter를 누르면 다음 글로 넘어가는 일. */
function useDoc() {
  const value = usePlan()
  const focusOnNext = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    const field = fieldOf(event.target)
    if (!field) return
    const { currentTarget } = event
    // 칸이 스스로 커서를 옮겼거나(새 조각, 다음에 정할 것) 사라졌으면 그대로 둔다.
    setTimeout(() => {
      if (!field.isConnected || document.activeElement !== document.body) return
      const fields = [...currentTarget.querySelectorAll<HTMLElement>('[data-field]')]
      const next = fields[fields.indexOf(field) + 1]
      if (next) putCaret(next, Infinity)
      next?.scrollIntoView({ block: 'nearest' })
    })
  }
  return { ...value, focusOnNext }
}

function useWide(onChange: () => void): boolean {
  const [isWide, setIsWide] = useState(() => window.matchMedia(WIDE).matches)
  const changed = useRef(onChange)
  changed.current = onChange
  useEffect(() => {
    const query = window.matchMedia(WIDE)
    const listen = (): void => {
      setIsWide(query.matches)
      changed.current()
    }
    query.addEventListener('change', listen)
    return () => query.removeEventListener('change', listen)
  }, [])
  return isWide
}

function caretIn(field: HTMLElement, selection: Selection): number {
  if (!selection.focusNode) return 0
  const range = document.createRange()
  range.selectNodeContents(field)
  range.setEnd(selection.focusNode, selection.focusOffset)
  return range.toString().length
}

function putCaret(field: HTMLElement, at: number): void {
  field.focus({ preventScroll: true })
  const text = field.firstChild
  if (text) document.getSelection()?.collapse(text, Math.min(at, text.textContent?.length ?? 0))
}
