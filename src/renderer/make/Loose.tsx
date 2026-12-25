import { useState } from 'react'
import type { AssetKind, GameAsset, GamePicture } from '../../shared/game'
import type { GameView } from '../../shared/match'
import { GameArt } from '../game/GameArt'
import type { Carry } from '../ui/useCarry'

const KIND_LABELS: Record<AssetKind, string> = {
  character: '캐릭터', item: '아이템', prop: '소품', effect: '이펙트', material: '재질', tileset: '타일', wall: '벽', door: '문', background: '배경', other: '기타'
}
/** 늘어놓는 차례. */
const KINDS = Object.keys(KIND_LABELS)
const LINKABLE: readonly AssetKind[] = ['character', 'item', 'prop', 'effect']

/** 기획의 조각에 이을 수 있나. aixel에서 만든 것만 가리킬 이름이 있고, 재질과 타일은 기획에 짝이 없다. */
export const canLink = (asset: GameAsset): asset is GameAsset & { assetId: string } => asset.assetId !== null && LINKABLE.includes(asset.kind)

/** 게임에만 있는 것. 끌어서 위의 조각에 놓으면 이어진다. */
export function Loose({ loose, carry }: { loose: GameView['loose']; carry: Carry }) {
  const [open, setOpen] = useState(false)
  const inGame = loose.assets.filter((asset) => asset.where === 'game').sort((a, b) => Number(canLink(b)) - Number(canLink(a)) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
  const inAixel = loose.assets.filter((asset) => asset.where === 'library')
  const only = inGame.length + loose.rooms.length
  if (!only && !inAixel.length) return null
  return (
    <section className="mk-loose" aria-label="게임에만 있는 항목" onClick={(event) => event.stopPropagation()}>
      <header>
        <h3>게임에만 있는 항목</h3><span>{only}</span>
        <p className="dim-text">{only ? '기획에 같은 항목이 있으면 위의 카드로 끌어다 놓으세요' : '모두 기획과 연결했습니다'}</p>
        {inAixel.length > 0 && <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'aixel에서 만드는 중인 항목 접기' : `aixel에서 만드는 중인 항목 ${inAixel.length}개 보기`}</button>}
      </header>
      <div className="mk-loose-list">
        {inGame.map((asset) => <LooseAsset key={asset.id} asset={asset} carry={carry} />)}
        {loose.rooms.map((room) => <LooseCard key={room.folder} id={room.folder} group="room" name={room.name} kind="방" picture={room.picture} carry={carry} />)}
        {open && inAixel.map((asset) => <LooseAsset key={asset.id} asset={asset} carry={carry} />)}
      </div>
    </section>
  )
}

function LooseAsset({ asset, carry }: { asset: GameAsset; carry: Carry }) {
  return <LooseCard id={canLink(asset) ? asset.assetId : null} group="asset" name={asset.name} kind={KIND_LABELS[asset.kind] + (asset.where === 'library' ? ', aixel' : '')} picture={asset.picture} carry={carry} />
}

/** `id`가 null이면 이을 수 없어 끌리지 않는다. */
function LooseCard({ id, group, name, kind, picture, carry }: { id: string | null; group: 'asset' | 'room'; name: string; kind: string; picture: GamePicture | null; carry: Carry }) {
  return (
    <div
      className={`mk-loose-card ${id === null ? 'fixed' : ''} ${id !== null && carry.carried === id ? 'dragged' : ''}`}
      title={id === null ? `${name}. 기획 항목과 연결할 수 없음` : `${name}. 기획 항목에 끌어다 놓으세요`}
      onPointerDown={id === null ? undefined : (event) => carry.begin(event, id, name, [group])}
    >
      <div className="mk-art">{picture && <GameArt picture={picture} />}</div>
      <b>{name}</b><small>{kind}</small>
    </div>
  )
}
