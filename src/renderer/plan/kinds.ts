import type { PieceKind } from '../../shared/pieces'
import type { Plan, SystemKind } from '../../shared/plan'
import type { Screen } from '../../shared/screens'

const LABELS: Record<Exclude<PieceKind, 'unit' | 'item' | 'foe'>, string> = {
  loop: '재미', similar: '비슷한 게임', law: '세계의 규칙', place: '장소', side: '세력', past: '과거 사건', scene: '이야기', seed: '복선',
  person: '인물', system: '규칙', step: '성장', day: '하루', action: '행동', hud: 'HUD', music: '음악', work: '작업'
}

/** 조각의 종류를 부르는 말. 단위, 아이템, 적은 게임마다 다르다. */
export function kindLabel(plan: Plan, kind: PieceKind): string {
  if (kind === 'unit' || kind === 'item' || kind === 'foe') return plan.words[kind]
  return LABELS[kind]
}

/** 화면과 문서의 장을 부르는 말. 아이템과 적은 기획의 목록 이름으로 부른다. */
export function screenLabel(plan: Plan, screen: Screen): string {
  if (screen === 'items') return plan.sets.map((set) => set.name).filter(Boolean).join(', ') || `${plan.words.item}, ${plan.words.foe}`
  return {
    doc: '기획서', board: '기획 전체', intro: '소개와 재미', world: '세계관', story: '이야기와 인물', rules: '규칙과 성장',
    level: '레벨과 난이도', look: '화면과 조작', amount: '제작 분량', make: '만들기'
  }[screen]
}

export const SYSTEM_GLYPHS: Record<SystemKind, string> = { fight: 'fight', resource: 'coin', time: 'clock', growth: 'up', win: 'flag', lose: 'skull', keep: 'heart', relation: 'hand' }
