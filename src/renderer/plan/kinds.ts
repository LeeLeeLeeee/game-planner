import type { PieceKind } from '../../shared/pieces'
import type { Plan, SystemKind } from '../../shared/plan'

const LABELS: Record<Exclude<PieceKind, 'unit' | 'item' | 'foe'>, string> = {
  loop: '재미', similar: '비슷한 게임', law: '세계의 규칙', place: '장소', side: '세력', past: '지난 일', scene: '이야기', seed: '심는 것',
  person: '인물', system: '규칙', step: '성장', day: '하루', action: '행동', hud: '늘 보이는 것', music: '음악', work: '만들 일'
}

/** 조각의 종류를 부르는 말. 단위, 아이템, 적은 게임마다 다르다. */
export function kindLabel(plan: Plan, kind: PieceKind): string {
  if (kind === 'unit' || kind === 'item' || kind === 'foe') return plan.words[kind]
  return LABELS[kind]
}

export const SYSTEM_GLYPHS: Record<SystemKind, string> = { fight: 'fight', resource: 'coin', time: 'clock', growth: 'up', win: 'flag', lose: 'skull', keep: 'heart', relation: 'hand' }
