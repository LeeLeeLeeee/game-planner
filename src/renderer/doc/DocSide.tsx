import type { AddableKind, IdeaTarget } from '../../shared/ideas'
import { findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import type { Plan, Shape } from '../../shared/plan'
import { homeOf } from '../../shared/screens'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { kindLabel, screenLabel } from '../plan/kinds'
import { RefMark } from '../plan/LinkChips'
import { ConfButton } from '../plan/parts'
import type { Chapter } from './chapters'

const TOOLS: Record<Chapter, string> = {
  intro: '재미 루프 열기', world: '세계관 구성 열기', story: '장면 순서와 인물 관계도 열기', rules: '규칙 관계도 열기',
  items: '분류표 열기', level: '레벨 구조 열기', look: '첫 장면과 조작 열기', amount: '제작 일정 열기'
}
function toolName(chapter: Chapter, ref: PieceRef | null): string {
  if (ref?.kind === 'person') return '인물 관계도 열기'
  return ref?.kind === 'scene' ? '장면 순서 열기' : TOOLS[chapter]
}

const ADDS: Record<Chapter, Exclude<AddableKind, 'item' | 'foe' | 'unit'>[]> = {
  intro: ['similar'], world: ['law', 'place', 'side', 'past'], story: ['scene', 'person'], rules: ['system', 'step'], items: [], level: [], look: ['action', 'hud', 'music'], amount: ['work']
}
/** 그 장에서 부를 수 있는 AI 후보. */
function ideasOf(plan: Plan, chapter: Chapter, shape: Shape): { name: string; target: IdeaTarget }[] {
  const adds = ADDS[chapter].filter((kind) => kind !== 'scene' || !plan.folded.includes('story')).map((kind) => ({ name: kindLabel(plan, kind), target: { do: 'add', kind } as const }))
  if (chapter === 'intro') return [{ name: '한 줄 소개', target: { do: 'intro' } }, { name: '기획 원칙', target: { do: 'pillar' } }, ...adds]
  if (chapter === 'items') return plan.sets.map((set) => ({ name: set.name || plan.words[set.role], target: { do: 'add', kind: set.role, setId: set.id } }))
  if (chapter === 'level') return [{ name: plan.words.unit, target: { do: 'add', kind: 'unit', after: null, shape } }]
  return adds
}

/** 지금 쓰는 대목의 도구와 이어진 것, 부를 때만 나오는 AI 후보. */
export function DocSide({ chapter, onOpen, onClose }: { chapter: Chapter; onOpen: (id: string) => void; onClose: () => void }) {
  const { plan, selected, connections, go, remove, next, shape } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  const home = ref ? homeOf(ref.kind) : chapter
  const tool = home === 'doc' || home === 'board' || home === 'make' ? chapter : home
  const joined = ref ? [...(connections.get(ref.piece.id)?.keys() ?? [])].flatMap((id) => findPiece(plan, id) ?? []) : []
  return (
    <aside className="doc-side" aria-label="관련 도구">
      <header>
        <div>{ref && <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>}<h2>{ref ? pieceName(ref) : screenLabel(plan, chapter)}</h2></div>
        <button className="cross" aria-label="관련 도구 접기" title="접기" onClick={onClose}>✕</button>
      </header>
      <button className="btn pri" onClick={() => go(tool, selected)}>{toolName(tool, ref)}</button>
      {ref && (
        <section>
          <h3>연결된 항목</h3>
          {!joined.length && <p className="dim-text">아직 없습니다. 도구에서 연결할 수 있습니다.</p>}
          {joined.map((other) => <button key={other.piece.id} className="side-link" onClick={() => onOpen(other.piece.id)}><RefMark item={other} size={14} /><span>{pieceName(other)}</span><small>{other.set?.name || kindLabel(plan, other.kind)}</small></button>)}
        </section>
      )}
      {!ref && next && (
        <section>
          <h3>다음에 정할 것</h3>
          <button className="next" onClick={() => go(next.field ? 'doc' : next.screen, next.piece, next.field)}>{next.title}</button>
          <p className="dim-text">{next.why}</p>
        </section>
      )}
      <section>
        <h3>AI 후보</h3>
        <div className="side-ideas">
          {ref
            ? <AiButton target={{ do: 'fill', piece: ref.piece.id }} name={pieceName(ref)} label="후보 보기" className="btn sm ai" />
            : ideasOf(plan, chapter, shape).map(({ name, target }) => <span key={name}>{name}<AiButton target={target} name={name} /></span>)}
        </div>
        <AiDock at="doc" />
      </section>
      {ref && <footer><ConfButton kind={ref.kind} piece={ref.piece} />{ref.kind !== 'loop' && <button className="text-button" onClick={() => remove(ref.piece.id)}>빼기</button>}</footer>}
    </aside>
  )
}
