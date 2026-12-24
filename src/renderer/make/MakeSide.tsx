import { useState } from 'react'
import type { GameReading } from '../../shared/game'
import { newAssetRequest, type NewAssetKind } from '../../shared/handoff'
import { linkPiece, setNoArt, type GameView, type Made } from '../../shared/match'
import { findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import { twinAsset, twinsToLink } from '../../shared/twins'
import { SelectField } from '../detail/fields'
import { useGame } from '../game/context'
import { GameArt, madeLabel } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { canLink } from './Loose'
import { Sketch } from './MakeCard'

/** 고른 조각을 만들거나, 열거나, 이미 있는 것과 잇는다. */
export function MakeSide({ view, onMakeRoom }: { view: GameView; onMakeRoom: (id: string) => void }) {
  const { plan, selected } = usePlan()
  const { game } = useGame()
  const ref = selected ? findPiece(plan, selected) : null
  const made = selected ? view.made.get(selected) : undefined
  if (!ref || !made || !game) return null
  return <Picked key={ref.piece.id} item={ref} made={made} view={view} game={game} onMakeRoom={onMakeRoom} />
}

const KINDS: { value: NewAssetKind; label: string }[] = [
  { value: 'character', label: '캐릭터' }, { value: 'item', label: '아이템' }, { value: 'prop', label: '소품' }, { value: 'effect', label: '이펙트' }
]

function Picked({ item, made, view, game, onMakeRoom }: { item: PieceRef; made: Made; view: GameView; game: GameReading; onMakeRoom: (id: string) => void }) {
  const { plan, edit } = usePlan()
  const { opening, openAixel, openWorkbench, setProblem } = useGame()
  const [kind, setKind] = useState<NewAssetKind>(item.kind === 'item' ? 'item' : 'character')
  const { id } = item.piece
  const name = pieceName(item)
  const isRoom = item.kind === 'unit'
  const { asset, room } = made
  const sketch = <Sketch item={item} size={56} />
  const busy = opening !== null
  const used = made.suggest ? null : twinAsset(plan, view, id)
  const twins = twinsToLink(plan, view, id)

  const link = (target: string | null): void => edit((before) => linkPiece(before, id, target), target === null ? `「${name}」 이음 끊기` : `「${name}」 게임과 잇기`)
  const make = (): void => {
    const built = newAssetRequest(plan, game, id, kind)
    if (built.ok) void openAixel(built.request)
    else setProblem(built.reason)
  }
  return (
    <section className="mk-picked" aria-label={`고른 것: ${name}`}>
      <div className={`mk-art ${made.state} ${isRoom ? 'room' : ''}`}>{made.picture ? <GameArt picture={made.picture} fallback={sketch} /> : sketch}</div>
      <h3>{name}</h3>
      <p className="mk-state"><i className={`made-dot ${made.state}`} />{madeLabel(made)}</p>

      {made.lost && <p className="bad-text">직접 이었던 것이 이제 없습니다. <button className="text-button" onClick={() => link(null)}>이음 끊기</button></p>}
      {made.suggest && <div className="mk-suggest"><p>이름이 같은 「{made.suggest.name}」 하나가 이미 있습니다. 같은 것이면 이으세요.</p><button className="btn sm" onClick={() => link(made.suggest?.id ?? null)}>잇기</button></div>}

      {used && <div className="mk-suggest"><p>이름이 같은 {kindLabel(plan, used.twin.kind)}의 그림이 이미 있습니다. 같은 것이면 함께 쓰세요.</p><button className="btn sm" onClick={() => link(used.assetId)}>함께 쓰기</button></div>}
      {twins.map((twin) => (
        <div key={twin.piece.id} className="mk-suggest"><p>이름이 같은 {kindLabel(plan, twin.kind)}도 있습니다. 같은 것이면 이 그림을 함께 쓰세요.</p><button className="btn sm" onClick={() => edit((before) => linkPiece(before, twin.piece.id, asset?.assetId ?? null), `「${name}」 그림 함께 쓰기`)}>{kindLabel(plan, twin.kind)}에도 잇기</button></div>
      ))}

      {made.state === 'none' && isRoom && <button className="btn pri" disabled={busy} onClick={() => onMakeRoom(id)}>{opening === 'workbench' ? 'Workbench 여는 중' : '빈 방 만들기'}</button>}
      {made.state === 'none' && !isRoom && (
        <>
          <SelectField label="무엇으로 만드나" value={kind} options={KINDS} onChange={setKind} />
          <button className="btn pri" disabled={busy || !game.library} onClick={make}>{opening === 'aixel' ? 'aixel 여는 중' : 'aixel에서 만들기'}</button>
          <p className="dim-text">{game.library ? 'aixel에 이름과 설명이 채워진 채 열립니다. 만드는 것은 거기서 누릅니다.' : '위에서 aixel 라이브러리를 먼저 고르세요.'}</p>
        </>
      )}
      {made.state === 'none' && !isRoom && <button className="text-button" onClick={() => edit((before) => setNoArt(before, [id], true), `「${name}」 그림 없이 쓰기`)}>그림 없이 쓰기</button>}
      {made.state === 'noArt' && (
        <>
          <p className="dim-text">만들 것으로 세지 않습니다.</p>
          <button className="btn" onClick={() => edit((before) => setNoArt(before, [id], false), `「${name}」 다시 만들 것에 넣기`)}>다시 만들 것에 넣기</button>
        </>
      )}
      {asset?.assetId && game.library && <button className="btn" disabled={busy} onClick={() => void openAixel({ library: game.library ?? '', screen: 'asset', assetId: asset.assetId ?? '' })}>{opening === 'aixel' ? 'aixel 여는 중' : 'aixel에서 열기'}</button>}
      {room && <button className="btn" disabled={busy} onClick={() => void openWorkbench({ screen: 'game', folder: game.folder, room: room.folder })}>{opening === 'workbench' ? 'Workbench 여는 중' : 'Workbench에서 방 열기'}</button>}

      <LinkSelect isRoom={isRoom} now={asset?.assetId ?? room?.folder ?? null} view={view} game={game} onPick={link} />
      {made.by === 'hand' && <button className="text-button" onClick={() => link(null)}>직접 이은 것 끊기</button>}
    </section>
  )
}

/** 끌지 않고 고르는 길. 다른 조각에 이미 이은 것도 함께 쓸 수 있게 뒤에 보인다. */
function LinkSelect({ isRoom, now, view, game, onPick }: { isRoom: boolean; now: string | null; view: GameView; game: GameReading; onPick: (id: string) => void }) {
  const loose = new Set([...view.loose.assets.map((asset) => asset.assetId), ...view.loose.rooms.map((room) => room.folder)])
  const all = isRoom ? game.rooms.map((room) => ({ id: room.folder, name: room.name })) : game.assets.filter(canLink).map((asset) => ({ id: asset.assetId, name: asset.name }))
  const options = all.filter((one) => one.id !== now)
  if (!options.length) return null
  const used = new Set([...view.made.values()].map((one) => one.asset?.assetId ?? one.room?.folder))
  // 라이브러리에는 다른 게임의 에셋도 들어 있어 맨 뒤에 따로 둔다.
  const groups = [
    { label: '아직 안 이은 것', list: options.filter((one) => loose.has(one.id)) },
    { label: '다른 조각에 이은 것', list: options.filter((one) => used.has(one.id)) },
    { label: 'aixel 라이브러리의 다른 것', list: options.filter((one) => !loose.has(one.id) && !used.has(one.id)) }
  ].filter((group) => group.list.length)
  return (
    <select className="mk-link" aria-label="이미 있는 것과 잇기" value="" onChange={(event) => onPick(event.target.value)}>
      <option value="" disabled>이미 있는 것과 잇기</option>
      {groups.map((group) => <optgroup key={group.label} label={group.label}>{group.list.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</optgroup>)}
    </select>
  )
}
