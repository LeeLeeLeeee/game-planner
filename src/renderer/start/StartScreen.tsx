import { useEffect, useState, type FormEvent } from 'react'
import type { ExampleListing, OpenResult, PlanListing } from '../../shared/api'
import { FIRST_IDEA_INFO, GENRE_INFO, genreInfo, SHAPE_INFO } from '../../shared/genres'
import { FIRST_IDEAS, GENRES, type FirstIdea, type Genre } from '../../shared/plan'
import { Glyph } from '../art/Glyph'
import { SceneArt } from '../art/SceneArt'

const FIRST_GLYPHS: Record<FirstIdea, string> = { play: 'hand', story: 'book', world: 'dusk', person: 'person', picture: 'eye', similar: 'star' }

interface Props {
  /** 열지 못하면 까닭을 돌려준다. */
  onOpen: (result: OpenResult) => string | null
}

export function StartScreen({ onOpen }: Props) {
  const [plans, setPlans] = useState<PlanListing[] | null>(null)
  const [examples, setExamples] = useState<ExampleListing[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const load = (): void => {
      window.planner.list().then(setPlans, (reason: unknown) => {
        setPlans([])
        setError(`기획 목록을 불러오지 못했습니다. ${String(reason)}`)
      })
    }
    load()
    window.planner.examples().then(setExamples, (reason: unknown) => setError(`예시 게임을 불러오지 못했습니다. ${String(reason)}`))
    return window.planner.onChanged(load)
  }, [])

  const run = async (ask: () => Promise<OpenResult>): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      setError(onOpen(await ask()))
    } catch (reason) {
      setError(String(reason))
    } finally {
      setBusy(false)
    }
  }

  if (!plans) return <main className="start" aria-busy="true" />
  return (
    <main className="start">
      <h1>어떤 게임을 만들까요?</h1>
      {error && <p className="notice bad" role="alert">{error}</p>}
      {plans.length > 0 && (
        <div className="plans">
          {plans.map((plan) => (plan.ok
            ? <PlanCard key={plan.folder} plan={plan} onClick={() => void run(() => window.planner.open(plan.folder))} />
            : <div key={plan.folder} className="plan broken"><span className="cover">열 수 없음</span><b>{plan.folder}</b><p>{plan.reason}</p></div>))}
        </div>
      )}
      <NewPlanForm busy={busy} onCreate={(input) => void run(() => window.planner.create(input))} />
      {examples.length > 0 && (
        <section className="examples">
          <h2>예시 게임 둘러보기</h2>
          <p className="dim-text">예시 게임을 선택하면 내 기획에 사본이 저장됩니다. 자유롭게 수정해 보세요.</p>
          <div className="plans">
            {examples.map((example) => <PlanCard key={example.id} plan={example} onClick={() => void run(() => window.planner.createExample(example.id))} />)}
          </div>
        </section>
      )}
    </main>
  )
}

function PlanCard({ plan, onClick }: { plan: Pick<ExampleListing, 'title' | 'genres' | 'shape' | 'line' | 'colors' | 'art'>; onClick: () => void }) {
  return (
    <button className="plan" onClick={onClick}>
      <span className="cover">{plan.art ? <SceneArt name={plan.art} /> : <i>{plan.line || '한 줄 소개 없음'}</i>}</span>
      <b>{plan.title || '이름 없는 게임'}</b>
      <small><em style={{ color: plan.colors[0] }}>{plan.genres.map((genre) => GENRE_INFO[genre].label).join(' + ') || '장르 미정'}</em> {SHAPE_INFO[plan.shape].label}</small>
      {plan.art && <p>{plan.line}</p>}
    </button>
  )
}

function NewPlanForm({ busy, onCreate }: { busy: boolean; onCreate: (input: { first: FirstIdea; text: string; genres: Genre[] }) => void }) {
  const [first, setFirst] = useState<FirstIdea | null>(null)
  const [text, setText] = useState('')
  const [genres, setGenres] = useState<Genre[]>([])

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (first) onCreate({ first, text: text.trim(), genres })
  }
  const toggle = (genre: Genre): void => setGenres((before) => (before.includes(genre) ? before.filter((one) => one !== genre) : [...before, genre]))

  return (
    <section className="fresh">
      <h2>먼저 떠오른 아이디어를 골라 보세요</h2>
      <div className="firsts">
        {FIRST_IDEAS.map((kind) => (
          <button key={kind} className={first === kind ? 'on' : ''} aria-pressed={first === kind} onClick={() => setFirst(kind)}>
            <Glyph name={FIRST_GLYPHS[kind]} size={26} />
            <b>{FIRST_IDEA_INFO[kind].label}</b>
            <span>{FIRST_IDEA_INFO[kind].ask}</span>
          </button>
        ))}
      </div>
      {first && (
        <form onSubmit={submit}>
          <div className="begin">
            <input key={first} autoFocus value={text} onChange={(event) => setText(event.target.value)} aria-label={FIRST_IDEA_INFO[first].ask}
              aria-describedby={first === 'play' ? 'play-example' : undefined}
              placeholder={first === 'play' ? '플레이어가 하는 일' : `예: ${FIRST_IDEA_INFO[first].example}`} />
            <button className="btn pri" type="submit" disabled={busy}>기획 시작하기</button>
          </div>
          {first === 'play' && <p className="dim-text" id="play-example">‘{FIRST_IDEA_INFO[first].example}’처럼 행동만 짧게 적으세요. 한 줄 소개에 들어갑니다.</p>}
          <div className="gpick" role="group" aria-label="장르">
            <span>장르</span>
            {GENRES.map((genre) => (
              <button key={genre} type="button" className={`chip ${genres.includes(genre) ? 'on' : ''}`} aria-pressed={genres.includes(genre)} onClick={() => toggle(genre)}>{GENRE_INFO[genre].label}</button>
            ))}
          </div>
          <p className="dim-text">
            {genres.length
              ? `레벨은 「${SHAPE_INFO[genreInfo(genres[0]).shape].label}」 구조로 시작합니다. 언제든 바꿀 수 있습니다.`
              : '장르는 나중에 정해도 됩니다. 여러 개를 고르면 처음 고른 장르에 맞춰 레벨이 구성됩니다.'}
          </p>
        </form>
      )}
    </section>
  )
}
