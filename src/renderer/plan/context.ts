import { createContext, useContext } from 'react'
import type { NextStep } from '../../shared/checks'
import type { Connections } from '../../shared/links'
import type { PieceKind, PieceTypes } from '../../shared/pieces'
import type { Plan, Shape } from '../../shared/plan'

export type Screen = 'board' | 'level'
export type Nearness = '' | 'sel' | 'lit' | 'dim'

/** 연 기획과, 파일에 넣지 않는 화면 상태. */
export interface PlanContextValue {
  folder: string
  plan: Plan
  today: Date
  edit: (change: (plan: Plan) => Plan, label: string, group?: string) => void
  /** 조각의 칸 하나를 고친다. */
  set: <K extends PieceKind>(kind: K, id: string, values: Partial<PieceTypes[K]>, group?: string) => void
  /** 조각을 더하고 이름을 바로 적게 한다. */
  add: (kind: PieceKind, setId?: string) => void
  addUnit: (after: string | null) => void
  remove: (id: string) => void
  selected: string | null
  /** 누른 조각. 잇는 중이면 고른 것과 잇거나 끊는다. */
  press: (id: string) => void
  select: (id: string | null) => void
  near: (id: string) => Nearness
  connections: Connections
  linking: boolean
  setLinking: (on: boolean) => void
  /** 커서를 둘 글. `조각 id:칸` 또는 `intro:칸`. */
  focus: { key: string; token: number }
  /** 막 만들어 아직 이름이 없는 조각. */
  /** 다음에 정할 것. 판에서 그 자리 하나만 빛난다. */
  next: NextStep | null
  /** 다음에 적을 글 칸의 이름(`조각:칸`) */
  nextKey: string
  /** 빛나는 칸을 Enter로 끝냈을 때, 그다음에 적을 칸으로 커서를 옮긴다. */
  goNext: () => void
  fresh: string | null
  /** 막 만든 조각에 이름을 적지 않고 그만둠. */
  giveUpFresh: () => void
  shape: Shape
  shapeAt: number
  setShapeAt: (at: number) => void
  say: (text: string) => void
  go: (screen: Screen, piece?: string | null, field?: string | null) => void
}

export const PlanContext = createContext<PlanContextValue | null>(null)

export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext)
  if (!value) throw new Error('PlanContext 밖에서 불렀습니다')
  return value
}
