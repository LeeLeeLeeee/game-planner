import { useState, type ReactNode } from 'react'
import type { GameAsset, GamePicture } from '../../shared/game'
import type { GameView } from '../../shared/match'
import { findPiece, pieceName, type PieceRef } from '../../shared/pieces'
import type { Plan, Unit } from '../../shared/plan'
import { drawnBlocks } from '../../shared/sketch'
import { hasScene, SceneArt } from '../art/SceneArt'
import { PlaceArt } from '../art/Glyph'
import { useGame } from '../game/context'
import { GameArt, MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { Picture } from '../plan/Picture'
import { UnitPicture } from '../plan/UnitPicture'
import { Sheet } from '../ui/Sheet'
import type { Chapter } from './chapters'

/** 문서에 놓는 그림. 누르면 크게 본다. */
function DocArt({ name, className = '', children, note }: { name: string; className?: string; children: ReactNode; note?: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <figure className={`doc-art ${className}`}>
      <button aria-label={`${name} 그림 크게 보기`} title="크게 보기" onClick={() => setIsOpen(true)}>{children}</button>
      {note && <figcaption>{note}</figcaption>}
      {isOpen && <Sheet title={name} className="art-sheet" onClose={() => setIsOpen(false)}>{children}</Sheet>}
    </figure>
  )
}

/** 조각에 딸린 그림. 앱이 고른 아이콘만 있으면 보이지 않는다. */
export function PieceArt({ id }: { id: string }) {
  const { plan } = usePlan()
  const { view } = useGame()
  const ref = findPiece(plan, id)
  const art = ref && artOf(plan, view, ref)
  if (!ref || !art) return null
  const isAsset = ref.kind === 'person' || ref.kind === 'item' || ref.kind === 'foe'
  return <DocArt name={pieceName(ref)} className={isAsset ? 'asset' : 'wide'} note={isAsset || ref.kind === 'unit' ? <MadeTag id={id} /> : null}>{art}</DocArt>
}

function artOf(plan: Plan, view: GameView | null, { kind, piece }: PieceRef): ReactNode {
  const real = (unit: Unit): boolean => Boolean(view?.made.get(unit.id)?.picture || unit.picture)
  if (kind === 'person' || kind === 'item' || kind === 'foe') {
    const planned = piece.picture ? <Picture path={piece.picture} /> : null
    const made = view?.made.get(piece.id)?.picture
    return made ? <GameArt picture={made} fallback={planned} /> : planned
  }
  if (kind === 'unit') return real(piece) || isDrawn(plan, piece) ? <UnitPicture unit={piece} /> : null
  if (kind === 'scene') {
    const unit = plan.level.units.find((one) => one.id === piece.unit && !one.out)
    return unit && (real(unit) || isDrawn(plan, unit)) ? <UnitPicture unit={unit} /> : null
  }
  if (kind !== 'place') return null
  const unit = plan.level.units.find((one) => one.place === piece.id && !one.out && real(one))
  if (unit) return <UnitPicture unit={unit} />
  return piece.art ? <PlaceArt name={piece.art} palette={plan.look.palette} /> : null
}

const isDrawn = (plan: Plan, unit: Unit): boolean =>
  drawnBlocks(unit).length > 0 || Boolean(unit.byShape.regions?.art || plan.world.places.find((place) => place.id === unit.place)?.art)

/** 첫 장면. 게임에 방이 있으면 그 방이고, 없으면 기획에서 고른 그림이다. */
export function FirstScene() {
  const { plan: { look } } = usePlan()
  const { game } = useGame()
  const room = game?.rooms.find((one) => one.inGame && one.picture)
  const picked = look.candidates.find((one) => one.id === look.picked)
  const planned = picked?.picture ? <Picture path={picked.picture} /> : hasScene(look.art) ? <SceneArt name={look.art} /> : null
  const art = room?.picture ? <GameArt picture={room.picture} fallback={planned} /> : planned
  if (!art) return null
  return <DocArt name="첫 장면" className="full" note={room && `게임의 방 「${room.name}」`}>{art}</DocArt>
}

const SHOWN = 12
interface Loose { id: string; name: string; picture: GamePicture; isMaking: boolean }

/** 게임에는 있는데 기획의 어느 조각과도 이어지지 않은 그림. 배경과 타일은 이을 조각이 없어 늘 여기에 나온다. */
export function LooseArt({ chapter }: { chapter: Chapter }) {
  const { view } = useGame()
  const [isAll, setIsAll] = useState(false)
  const found = view ? looseOf(view.loose, chapter) : []
  if (!found.length) return null
  return (
    <>
      <h3>{chapter === 'level' ? '기획과 연결하지 않은 방' : '기획과 연결하지 않은 게임 그림'}</h3>
      <div className={`doc-gallery ${chapter === 'level' ? 'room-gallery' : ''}`}>
        {(isAll ? found : found.slice(0, SHOWN)).map(({ id, name, picture, isMaking }) => (
          <DocArt key={id} name={name} note={<>{name}{isMaking && <small className="made-tag making">만드는 중</small>}</>}><GameArt picture={picture} /></DocArt>
        ))}
      </div>
      {found.length > SHOWN && <div className="doc-adds"><button aria-expanded={isAll} onClick={() => setIsAll(!isAll)}>{isAll ? '접기' : `${found.length - SHOWN}개 더 보기`}</button></div>}
    </>
  )
}

function looseOf({ assets, rooms }: GameView['loose'], chapter: Chapter): Loose[] {
  if (chapter === 'level') return rooms.flatMap(({ folder, name, picture, inGame }) => (picture ? [{ id: folder, name, picture, isMaking: !inGame }] : []))
  return assets.filter((asset) => chapterOf(asset) === chapter).flatMap(({ id, name, picture, where }) => (picture ? [{ id, name, picture, isMaking: where === 'library' }] : []))
}

/** 이어지지 않은 에셋을 보일 장. */
function chapterOf({ kind, role }: GameAsset): Chapter {
  if (kind === 'character') return role === 'enemy' || role === 'boss' ? 'items' : 'story'
  return kind === 'item' || kind === 'prop' || kind === 'effect' ? 'items' : 'world'
}
