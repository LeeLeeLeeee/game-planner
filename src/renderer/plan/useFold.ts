import type { Area } from '../../shared/plan'
import { usePlan } from './context'

/** 장르에 없는 영역을 접고 편다. */
export function useFold(area: Area): [boolean, () => void] {
  const { plan, edit } = usePlan()
  const folded = plan.folded.includes(area)
  const toggle = (): void => edit((before) => ({ ...before, folded: folded ? before.folded.filter((one) => one !== area) : [...before.folded, area] }), folded ? '영역 펴기' : '영역 접기')
  return [folded, toggle]
}
