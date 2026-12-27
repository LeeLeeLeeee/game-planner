import type { GameAsset } from '../../shared/game'
import type { Made } from '../../shared/match'
import { pieceName, type PieceRef } from '../../shared/pieces'
import { GameArt, madeLabel } from '../game/GameArt'
import { PieceBox, PlanMark } from '../plan/parts'
import { UnitSketch } from '../plan/UnitPicture'

/** 기획에 적힌 그림. 아직 게임에 없을 때 쓴다. */
export function Sketch({ item, size }: { item: PieceRef; size: number }) {
  if (item.kind === 'unit') return <UnitSketch unit={item.piece} />
  if (item.kind === 'person') return <PlanMark piece={{ ...item.piece, icon: item.piece.icon || 'person' }} size={size} />
  return item.kind === 'item' || item.kind === 'foe' ? <PlanMark piece={item.piece} size={size} /> : null
}

export function AssetName({ asset }: { asset: GameAsset }) {
  const original = asset.where === 'library' ? asset.name || asset.id : asset.aixelName
  const label = original ? `aixel · ${original}` : `게임 · ${asset.name || asset.id}`
  return <span className="mk-source" title={label}>{label}</span>
}

interface Props {
  item: PieceRef
  made: Made | undefined
  /** 게임에만 있던 것을 이 위로 끌고 있음. */
  over: boolean
  /** 빈 방으로 만들 것에 넣고 빼기. */
  check?: { on: boolean; toggle: () => void }
}

/** 만들 것 하나. 게임에 있으면 진짜 그림, 아직이면 기획의 그림을 흐리게 보인다. */
export function MakeCard({ item, made, over, check }: Props) {
  const name = pieceName(item)
  const sketch = <Sketch item={item} size={44} />
  return (
    <PieceBox id={item.piece.id} className={`mk-card ${made?.state ?? 'none'} ${over ? 'drop-here' : ''}`} data-drop={item.kind === 'unit' ? 'room' : 'asset'} data-drop-id={item.piece.id} title={name}>
      <div className="mk-art">{made?.picture ? <GameArt picture={made.picture} fallback={sketch} /> : sketch}</div>
      <b>{name}</b>
      {made?.asset && <AssetName asset={made.asset} />}
      {made && <small>{madeLabel(made)}</small>}
      {made?.suggest && <small className="gold">이름이 같은 항목 있음</small>}
      {made?.lost && <small className="bad-text">연결한 항목이 없어짐</small>}
      {check && <label className="mk-check" title="빈 방으로 만들 목록에 넣기" onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={check.on} aria-label={`${name} 고르기`} onChange={check.toggle} /></label>}
    </PieceBox>
  )
}
