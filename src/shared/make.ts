import { activeUnits } from './level'
import { active } from './pieces'
import type { Amount, Plan } from './plan'

// 만들 양을 개수와 짐작한 날수로 센다.

/** 이번에 만들 개수. 사람이 적은 것이 없으면 기획에 있는 것을 센다. */
export function countOf(plan: Plan, amount: Amount): number {
  if (amount.count !== null) return amount.count
  if (amount.counts === 'units') return activeUnits(plan).length
  // 인물이 없는 게임에도 움직이는 주인공은 하나 있다.
  if (amount.counts === 'people') return active(plan.story.people).length || 1
  return active(plan.sets.find((set) => set.id === amount.counts)?.items ?? []).length
}

/** 앞으로 일할 날수. */
export function daysLeft(plan: Plan): number {
  const things = plan.make.amounts.reduce((sum, amount) => sum + Math.max(0, countOf(plan, amount) - amount.done) * amount.daysEach, 0)
  const work = active(plan.make.work).filter((one) => one.when === 'now').reduce((sum, one) => sum + one.days, 0)
  return things + work
}

export function endDate(plan: Plan, today: Date): Date {
  const calendarDays = Math.ceil((daysLeft(plan) / plan.make.daysPerWeek) * 7)
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + calendarDays)
}

const SEASON_BY_MONTH = ['겨울', '겨울', '봄', '봄', '봄', '여름', '여름', '여름', '가을', '가을', '가을', '겨울']

/** 「2027년 봄쯤」. 날수가 짐작이라 날짜로 말하지 않는다. 12월은 이듬해 겨울로 센다. */
export function aboutWhen(date: Date): string {
  const year = date.getFullYear() + (date.getMonth() === 11 ? 1 : 0)
  return `${year}년 ${SEASON_BY_MONTH[date.getMonth()]}쯤`
}
