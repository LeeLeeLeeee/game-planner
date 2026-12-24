import { plainName, type GameView } from './match'
import { activePieces, pieceName, type PieceRef } from './pieces'
import type { Plan } from './plan'

/** 에셋에 잇는 조각. */
const isMade = (ref: PieceRef): boolean => ref.kind === 'person' || ref.kind === 'foe' || ref.kind === 'item'

/** 이름이 같은 다른 조각. 인물이면서 적인 것처럼 한 에셋을 함께 쓸 수 있다. */
function sameName(plan: Plan, id: string): PieceRef[] {
  const pieces = activePieces(plan)
  const ref = pieces.get(id)
  if (!ref || !isMade(ref) || pieceName(ref) === '이름 없음') return []
  return [...pieces.values()].filter((other) => other !== ref && isMade(other) && plainName(pieceName(other)) === plainName(pieceName(ref)))
}

/** 이 조각의 에셋에 함께 이을지 물을 조각들. 아직 아무것도 안 이어진 것만. */
export function twinsToLink(plan: Plan, view: GameView, id: string): PieceRef[] {
  if (!view.made.get(id)?.asset?.assetId) return []
  return sameName(plan, id).filter((other) => view.made.get(other.piece.id)?.state === 'none')
}

/** 아직 안 만든 조각과 이름이 같은 조각이 이미 쓰는 에셋. 하나뿐일 때만 권한다. */
export function twinAsset(plan: Plan, view: GameView, id: string): { twin: PieceRef; assetId: string } | null {
  if (view.made.get(id)?.state !== 'none') return null
  const found = sameName(plan, id).flatMap((twin) => {
    const assetId = view.made.get(twin.piece.id)?.asset?.assetId
    return assetId ? [{ twin, assetId }] : []
  })
  return new Set(found.map((one) => one.assetId)).size === 1 ? found[0] : null
}
