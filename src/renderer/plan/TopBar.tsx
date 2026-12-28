import { useState } from 'react'
import { planBrief } from '../../shared/brief'
import { findings, type Finding } from '../../shared/checks'
import { putBack, removeReview } from '../../shared/edit'
import { removeDeclined } from '../../shared/ideas'
import { amountFor, sortInto } from '../../shared/make'
import { drawer, pieceName } from '../../shared/pieces'
import { SCREENS } from '../../shared/screens'
import { useGame } from '../game/context'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'
import { kindLabel, screenLabel } from './kinds'
import { usePlan } from './context'
import type { SessionView } from './session'

interface Props {
  view: SessionView
  onHome: () => void
  onUndo: () => void
  onRedo: () => void
}

export function TopBar({ view, onHome, onUndo, onRedo }: Props) {
  const { plan, today, go, screen, selected } = usePlan()
  const found = findings(plan, today)
  const out = drawer(plan)
  return (
    <header className="top">
      <button className="brand" onClick={onHome} title="모든 기획"><i className="logo" /><span>게임 기획판</span></button>
      <span className="top-title">{screen === 'make' && '기획 · '}{plan.title || '이름 없는 게임'}</span>
      <span className="saved" role="status">{saveText(view)}</span>
      <div className="top-right">
        <Popover className="review-menu" label={<>검토할 항목 <b className={found.length ? 'gold' : ''}>{found.length}</b></>}>
          {(close) => <ReviewList found={found} close={close} />}
        </Popover>
        <Popover className="brief-menu" label="내보내기">{(close) => <BriefMenu close={close} />}</Popover>
        <Popover className="tool-menu" label="도구">{(close) => <ToolMenu close={close} />}</Popover>
        {out.length + plan.declined.length > 0 && (
          <Popover className="drawer-menu" label={<>보관함 <b>{out.length + plan.declined.length}</b></>}>{() => <DrawerList />}</Popover>
        )}
        <button className="btn icon" disabled={!view.undo} onClick={onUndo} aria-label="되돌리기" title={view.undo ? `되돌리기: ${view.undo}` : '되돌릴 작업이 없습니다'}><Icon name="undo" /></button>
        <button className="btn icon" disabled={!view.redo} onClick={onRedo} aria-label="다시 하기" title={view.redo ? `다시 하기: ${view.redo}` : '다시 할 작업이 없습니다'}><Icon name="redo" /></button>
        {screen === 'doc' && <button className="btn" onClick={() => go('make', selected)}>만들기</button>}
      </div>
    </header>
  )
}

const TOOL_HINTS: Record<(typeof SCREENS)[number], string> = {
  board: '재미 루프와 정한 내용을 한 그림으로', intro: '재미 루프와 플레이 시간', world: '세계의 규칙, 장소, 세력', story: '장면 순서와 인물 관계도',
  rules: '자원과 규칙의 흐름, 성장', items: '기준별 분류표', level: '레벨 구조와 난이도 곡선', look: '첫 장면, 버튼, HUD', amount: '일정과 작업 개수', make: '게임으로 넘기기'
}

function ToolMenu({ close }: { close: () => void }) {
  const { plan, go, selected } = usePlan()
  return SCREENS.filter((one) => one !== 'make').map((one) => (
    <button key={one} className="tool-row" onClick={() => { go(one, selected); close() }}><Icon name={one} /><b>{screenLabel(plan, one)}</b><span>{TOOL_HINTS[one]}</span></button>
  ))
}

/** 두 앱에 받을 자리가 없는 것까지 모두 글로 적는다. 게임에 저절로 들어가지 않는다. */
function BriefMenu({ close }: { close: () => void }) {
  const { plan, say } = usePlan()
  const { game, view } = useGame()
  const [problem, setProblem] = useState<string | null>(null)
  const text = (): string => planBrief(plan, game && view ? { game, view } : undefined)
  const run = (work: () => Promise<string | null>) => async (): Promise<void> => {
    try {
      const done = await work()
      if (!done) return
      say(done)
      close()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error))
    }
  }
  const copy = run(async () => {
    await window.planner.copyText(text())
    return '기획서를 복사했습니다'
  })
  const save = run(async () => {
    const answer = await window.planner.saveText(`${plan.title || '이름 없는 게임'} 기획.md`, text())
    if (!answer) return null
    if (!answer.ok) throw new Error(answer.reason)
    return `저장했습니다: ${answer.picked}`
  })
  return (
    <>
      <h3>기획서</h3>
      <p className="dim-text">세계관, 이야기, 성장, 난이도까지 기획 전체를 문서 하나로 정리합니다. AI에게 게임 제작을 맡길 때 전달하세요. 게임에 자동으로 반영되지는 않습니다.</p>
      {problem && <p className="bad-text" role="alert">{problem}</p>}
      <div className="brief-row"><button className="btn sm pri" onClick={() => void copy()}>복사</button><button className="btn sm" onClick={() => void save()}>파일로 저장</button></div>
    </>
  )
}

function saveText({ saving, error, conflict }: SessionView): string {
  if (error || conflict) return '저장 안 됨'
  return saving ? '저장 중' : '저장됨'
}

function ReviewList({ found, close }: { found: Finding[]; close: () => void }) {
  const { edit, go } = usePlan()
  const visit = (finding: Finding): void => {
    const { review } = finding
    if (review) edit((plan) => removeReview(plan, review), '검토할 항목 확인')
    // 고친 것 때문에 다시 읽을 글은 문서에서, 배치나 연결처럼 글로 고칠 수 없는 것은 그 도구에서 연다.
    go(review && finding.piece ? 'doc' : finding.screen, finding.piece, finding.field)
    close()
  }
  return (
    <>
      <h3>검토할 항목</h3>
      {!found.length && <p className="dim-text">지금은 없습니다. 기획을 고치다 서로 맞지 않는 내용이 생기면 여기에 표시합니다.</p>}
      {found.map((finding) => (
        <button key={finding.id} className={`review ${finding.severe ? 'bad' : ''}`} onClick={() => visit(finding)}>
          <b>{finding.what}</b>
          <span>{finding.why}</span>
        </button>
      ))}
    </>
  )
}

function DrawerList() {
  const { plan, edit } = usePlan()
  const out = drawer(plan)
  return (
    <>
      {out.length > 0 && <><h3>보관함</h3><p className="dim-text">뺀 항목은 여기에 보관합니다. 되살리면 연결도 함께 돌아옵니다.</p></>}
      {out.map((ref) => (
        <div key={ref.piece.id} className="drawer-row">
          <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>
          <span>{pieceName(ref)}</span>
          <button className="btn sm" onClick={() => edit((before) => amountFor(before, ref) ? sortInto(before, ref.piece.id, 'now') : putBack(before, ref.piece.id), `「${pieceName(ref)}」 되살리기`)}>되살리기</button>
        </div>
      ))}
      {plan.declined.length > 0 && (
        <section className="declined">
          <h3>제외한 AI 후보</h3>
          <p className="dim-text">다음 후보를 만들 때 제외한 후보와 이유를 참고해 비슷한 것을 피합니다. 여기서 지우면 다시 나올 수 있습니다.</p>
          {plan.declined.map((one) => (
            <div key={`${one.kind}:${one.text}`} className="drawer-row two">
              <span>{one.text}<small>{one.why}</small></span>
              <button className="btn sm" onClick={() => edit((before) => removeDeclined(before, one), '제외한 후보 지우기')}>지우기</button>
            </div>
          ))}
        </section>
      )}
    </>
  )
}
