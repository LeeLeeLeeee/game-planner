import { createContext, useContext, type RefObject } from 'react'
import type { NextStep } from '../../shared/checks'
import type { When } from '../../shared/make'
import type { Connections } from '../../shared/links'
import type { PieceKind, PieceTypes } from '../../shared/pieces'
import type { Added } from '../../shared/edit'
import type { Plan, Shape } from '../../shared/plan'
import type { Screen } from '../../shared/screens'

export type Nearness = '' | 'sel' | 'lit' | 'dim'

/** 문서에서 보던 곳. 도구에 다녀오면 여기로 돌아온다. */
export interface DocSpot {
  top: number
  chapter: string
  piece: string | null
  /** 커서가 있던 칸(`조각:칸`)과 그 안의 자리. */
  field: string | null
  caret: number
}

/** 연 기획과, 파일에 넣지 않는 화면 상태. */
export interface PlanContextValue {
  folder: string
  plan: Plan
  today: Date
  edit: (change: (plan: Plan) => Plan, label: string, group?: string) => void
  /** 조각의 칸 하나를 고친다. */
  set: <K extends PieceKind>(kind: K, id: string, values: Partial<PieceTypes[K]>, group?: string) => void
  /** 조각을 더하고 이름을 바로 적게 한다. */
  add: <K extends PieceKind>(kind: K, setId?: string, values?: Partial<PieceTypes[K]>) => void
  /** 더하면서 다른 것도 함께 고칠 때. `keep`이면 고른 것을 그대로 두고 새 조각의 이름만 적게 한다. */
  create: (kind: PieceKind, make: (plan: Plan) => Added, label: string, keep?: boolean) => void
  addUnit: (after: string | null) => void
  move: (id: string, when: When) => void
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
  /** 다음에 정할 것. 판에서 그 자리 하나만 빛난다. */
  next: NextStep | null
  /** 다음에 적을 글 칸의 이름(`조각:칸`) */
  nextKey: string
  /** 빛나는 칸을 Enter로 끝냈을 때, 그다음에 적을 칸으로 커서를 옮긴다. */
  goNext: () => void
  /** 막 만들어 아직 이름이 없는 조각. */
  fresh: string | null
  /** 막 만든 조각에 이름을 적지 않고 그만둠. */
  giveUpFresh: () => void
  shape: Shape
  shapeAt: number
  setShapeAt: (at: number) => void
  /** 아이템과 적 화면에서 보고 있는 목록. 다른 화면에 다녀와도 남는다. 고른 조각이 든 목록이 먼저다. */
  openSet: string | null
  setOpenSet: (id: string) => void
  /** 잠깐 떴다 사라지는 알림. 빈 글이면 떠 있는 것을 지운다. */
  say: (text: string) => void
  screen: Screen
  docSpot: RefObject<DocSpot | null>
  /** 조각이나 칸을 주지 않고 문서로 가면 보던 곳으로 돌아간다. */
  go: (screen: Screen, piece?: string | null, field?: string | null) => void
}

export const PlanContext = createContext<PlanContextValue | null>(null)

export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext)
  if (!value) throw new Error('PlanContext 밖에서 불렀습니다')
  return value
}
