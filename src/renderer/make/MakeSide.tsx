import { useState } from 'react'
import type { GameReading } from '../../shared/game'
import { newAssetRequest, type NewAssetKind } from '../../shared/handoff'
import { linkPiece, setNoArt, type GameView, type Made } from '../../shared/match'
import { findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import { twinAsset, twinsToLink } from '../../shared/twins'
import { ChoiceChips } from '../detail/pickers'
import { useGame } from '../game/context'
import { GameArt, madeLabel } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { canLink } from './Loose'
import { AssetName, Sketch } from './MakeCard'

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
  const linked = 'asset' in item.piece ? item.piece.asset : item.kind === 'unit' ? item.piece.room : null
  const sketch = <Sketch item={item} size={56} />
  const busy = opening !== null
  const used = made.suggest ? null : twinAsset(plan, view, id)
  const twins = twinsToLink(plan, view, id)

  const link = (target: string | null): void => edit((before) => linkPiece(before, id, target), target === null ? `「${name}」 연결 끊기` : `「${name}」 게임과 연결`)
  const make = (): void => {
    const built = newAssetRequest(plan, game, id, kind)
    if (built.ok) void openAixel(built.request)
    else setProblem(built.reason)
  }
  return (
    <section className="mk-picked" aria-label={`고른 항목: ${name}`}>
      <div className={`mk-art ${made.state} ${isRoom ? 'room' : ''}`}>{made.picture ? <GameArt picture={made.picture} fallback={sketch} /> : sketch}</div>
      <h3>{name}</h3>
      {asset && <AssetName asset={asset} />}
      {asset?.aixelName && asset.aixelName !== asset.name && <span className="mk-source">게임 · {asset.name}</span>}
      <p className="mk-state"><i className={`made-dot ${made.state}`} />{madeLabel(made)}</p>

      {made.lost && <p className="bad-text">직접 연결한 항목이 없어졌습니다. <span className="mk-source">{linked}</span> <button className="text-button" onClick={() => link(null)}>연결 끊기</button></p>}
      {made.suggest && <div className="mk-suggest"><p>이름이 같은 「{made.suggest.name}」 항목이 이미 있습니다. 같은 대상이면 연결하세요.</p><button className="btn sm" onClick={() => link(made.suggest?.id ?? null)}>연결하기</button></div>}

      {used && <div className="mk-suggest"><p>이름이 같은 {kindLabel(plan, used.twin.kind)}의 그림이 이미 있습니다. 같은 대상이면 함께 쓰세요.</p><button className="btn sm" onClick={() => link(used.assetId)}>함께 쓰기</button></div>}
      {twins.map((twin) => (
        <div key={twin.piece.id} className="mk-suggest"><p>이름이 같은 {kindLabel(plan, twin.kind)}도 있습니다. 같은 대상이면 이 그림을 함께 쓰세요.</p><button className="btn sm" onClick={() => edit((before) => linkPiece(before, twin.piece.id, asset?.assetId ?? null), `「${name}」 그림 함께 쓰기`)}>{kindLabel(plan, twin.kind)}에도 연결하기</button></div>
      ))}

      {made.state === 'none' && isRoom && <button className="btn pri" disabled={busy} onClick={() => onMakeRoom(id)}>{opening === 'workbench' ? 'Workbench 여는 중' : '빈 방 만들기'}</button>}
      {made.state === 'none' && !isRoom && (
        <>
          <ChoiceChips label="에셋 종류" value={kind} options={KINDS} onPick={setKind} />
          <button className="btn pri" disabled={busy || !game.library} onClick={make}>{opening === 'aixel' ? 'aixel 여는 중' : 'aixel에서 만들기'}</button>
          <p className="dim-text">{game.library ? 'aixel에서 이름과 설명을 확인한 뒤 제작을 시작하세요.' : '위에서 aixel 라이브러리를 먼저 고르세요.'}</p>
        </>
      )}
      {made.state === 'none' && !isRoom && <button className="text-button" onClick={() => edit((before) => setNoArt(before, [id], true), `「${name}」 그림 없이 쓰기`)}>그림 없이 쓰기</button>}
      {made.state === 'noArt' && (
        <>
          <p className="dim-text">제작 목록에서 뺀 항목입니다.</p>
          <button className="btn" onClick={() => edit((before) => setNoArt(before, [id], false), `「${name}」 제작 목록에 다시 넣기`)}>제작 목록에 다시 넣기</button>
        </>
      )}
      {asset?.assetId && game.library && <button className="btn" disabled={busy} onClick={() => void openAixel({ library: game.library ?? '', screen: 'asset', assetId: asset.assetId ?? '' })}>{opening === 'aixel' ? 'aixel 여는 중' : 'aixel에서 열기'}</button>}
      {room && <button className="btn" disabled={busy} onClick={() => void openWorkbench({ screen: 'game', folder: game.folder, room: room.folder })}>{opening === 'workbench' ? 'Workbench 여는 중' : 'Workbench에서 방 열기'}</button>}

      <LinkPick isRoom={isRoom} now={asset?.assetId ?? room?.folder ?? null} view={view} game={game} onPick={link} />
      {made.by === 'hand' && <button className="text-button" onClick={() => link(null)}>직접 연결한 항목 끊기</button>}
    </section>
  )
}

/** 끌지 않고 그림을 눌러 고르는 길. 다른 조각에 이미 이은 것도 함께 쓸 수 있게 뒤에 보인다. */
function LinkPick({ isRoom, now, view, game, onPick }: { isRoom: boolean; now: string | null; view: GameView; game: GameReading; onPick: (id: string) => void }) {
  const [open, setOpen] = useState('')
  const loose = new Set([...view.loose.assets.map((asset) => asset.assetId), ...view.loose.rooms.map((room) => room.folder)])
  const all = isRoom ? game.rooms.map((room) => ({ id: room.folder, name: room.name, picture: room.picture })) : game.assets.filter(canLink).map((asset) => ({ id: asset.assetId, name: asset.name, picture: asset.picture }))
  const options = all.filter((one) => one.id !== now)
  if (!options.length) return null
  const used = new Set([...view.made.values()].map((one) => one.asset?.assetId ?? one.room?.folder))
  // 라이브러리에는 다른 게임의 에셋도 들어 있어 맨 뒤에 따로 둔다.
  const groups = [
    { label: '아직 연결하지 않은 항목', list: options.filter((one) => loose.has(one.id)) },
    { label: '다른 항목에 연결한 것', list: options.filter((one) => used.has(one.id)) },
    { label: 'aixel 라이브러리의 다른 항목', list: options.filter((one) => !loose.has(one.id) && !used.has(one.id)) }
  ].filter((group) => group.list.length)
  return (
    <div className="mk-link" role="group" aria-label="기존 항목과 연결하기">
      <p className="dim-text">기존 항목과 연결하려면 아래 목록에서 카드로 끌거나, 여기서 고르세요.</p>
      {groups.map(({ label, list }) => (
        <div key={label}>
          <button className="text-button" aria-expanded={open === label} onClick={() => setOpen(open === label ? '' : label)}>{label} {list.length}개</button>
          {open === label && <div className="mk-link-list">{list.map((one) => <button key={one.id} title={one.name} onClick={() => onPick(one.id)}><span className="mk-art">{one.picture && <GameArt picture={one.picture} />}</span><b>{one.name}</b></button>)}</div>}
        </div>
      ))}
    </div>
  )
}
