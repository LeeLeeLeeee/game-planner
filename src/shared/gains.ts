import { activePieces, itemsOf, pieceName, type PieceRef } from './pieces'
import type { ItemSet, Plan } from './plan'

export const inDeckGenre = (plan: Plan, role: ItemSet['role']): boolean =>
  role === 'item' && plan.genres.includes('deckbuilder')

// 시작 카드는 어느 길로 가도 있다. 방에서 더 받는 보상은 별도로 남긴다.
export function startingDeck(plan: Plan): Map<string, number> {
  const deck = new Map<string, number>()
  if (!inDeckGenre(plan, 'item')) return deck
  for (const item of itemsOf(plan, 'item')) {
    if (item.startCopies) deck.set(item.id, item.startCopies)
  }
  return deck
}

export function gainVerb(plan: Plan, id?: string): string {
  const deck = startingDeck(plan)
  return (id ? deck.has(id) : deck.size > 0) ? '얻는' : '처음 얻는'
}

const plainName = (ref: PieceRef): string => pieceName(ref).replaceAll(/\s/g, '')

/** 이 성장과 이름이 같은 아이템이나 행동. 이어져 있으면 같은 것이고, 아니면 사람에게 물어볼 것이다. */
export function namesakes(plan: Plan, pieces: Map<string, PieceRef>, step: PieceRef): { same: PieceRef | null; maybe: PieceRef | null } {
  const found = [...pieces.values()].filter((ref) => (ref.kind === 'item' || ref.kind === 'action') && step.piece.id !== ref.piece.id && ref.piece.name && plainName(ref) === plainName(step))
  const linked = new Set(plan.links.flatMap(({ a, b }) => a === step.piece.id ? [b] : b === step.piece.id ? [a] : []))
  const same = found.find((ref) => linked.has(ref.piece.id)) ?? null
  return { same, maybe: same ? null : found[0] ?? null }
}

/** 이름과 이음이 모두 같은 짝은 아이템이나 행동의 id로 비교한다. 원본은 옮길 때만 정리한다. */
export function gainPairs(plan: Plan, pieces = activePieces(plan)) {
  const twins = new Map<string, PieceRef>()
  for (const step of pieces.values()) {
    const same = step.kind === 'step' ? namesakes(plan, pieces, step).same : null
    if (!same || twins.has(same.piece.id)) continue
    twins.set(step.piece.id, same)
    twins.set(same.piece.id, step)
  }
  const idOf = (id: string): string => {
    const other = twins.get(id)
    return other && other.kind !== 'step' ? other.piece.id : id
  }
  return { twins, idOf }
}
