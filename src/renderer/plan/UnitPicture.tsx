import type { Unit } from '../../shared/plan'
import { PlaceArt } from '../art/Glyph'
import { useMade } from '../game/context'
import { GameArt } from '../game/GameArt'
import { usePlan } from './context'
import { Picture } from './Picture'

/** 레벨의 단위를 알아볼 작은 그림. 게임에 만든 방이 있으면 그 그림이다. */
export function UnitPicture({ unit }: { unit: Unit }) {
  const picture = useMade(unit.id)?.picture
  const sketch = <UnitSketch unit={unit} />
  return picture ? <span className="unit-picture"><GameArt picture={picture} fallback={sketch} /></span> : sketch
}

/** 기획에서 온 그림: 기획의 그림, 방의 모양, 지역이나 장소의 그림 차례로 있는 것. */
export function UnitSketch({ unit }: { unit: Unit }) {
  const { plan } = usePlan()
  const blocks = unit.sketch ?? (plan.level.shapes.includes('rooms') ? unit.byShape.rooms?.blocks ?? [] : [])
  const art = unit.byShape.regions?.art || plan.world.places.find((place) => place.id === unit.place)?.art || '_'
  if (unit.picture) return <span className="unit-picture"><Picture path={unit.picture} /></span>
  if (!blocks.length) return <span className="unit-picture"><PlaceArt name={art} palette={plan.look.palette} /></span>
  return (
    <span className="unit-picture">
      <svg viewBox="0 0 96 54" preserveAspectRatio="none" aria-hidden="true">
        {blocks.map(([x, y, width, height], index) => <rect key={index} x={x} y={y} width={width} height={height} />)}
      </svg>
    </span>
  )
}
