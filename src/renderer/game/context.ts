import { createContext, useContext } from 'react'
import type { AixelRequest, GameLink, GameReading, KnownGame, WorkbenchRequest } from '../../shared/game'
import type { GameView, Made } from '../../shared/match'

/** 이 기획에 이은 게임과, 기획과 견준 것. */
export interface GameContextValue {
  /** Workbench의 게임 목록. 아직 읽는 중이면 null. */
  games: KnownGame[] | null
  link: GameLink | null
  /** 이은 게임에서 읽은 것. 읽는 중이거나 못 읽었으면 null. */
  game: GameReading | null
  /** 게임을 못 읽은 까닭. */
  failed: string | null
  view: GameView | null
  /** 다시 읽는다. */
  reload: () => void
  /** 여는 중인 앱. */
  opening: 'aixel' | 'workbench' | null
  /** 다른 앱을 열지 못한 까닭. 닫거나 다시 열 때까지 남는다. */
  problem: string | null
  setProblem: (reason: string | null) => void
  /** 넘겼으면 true. 못 넘긴 까닭은 `problem`에 남는다. */
  openAixel: (request: AixelRequest) => Promise<boolean>
  openWorkbench: (request: WorkbenchRequest) => Promise<boolean>
}

export const GameContext = createContext<GameContextValue | null>(null)

export function useGame(): GameContextValue {
  const value = useContext(GameContext)
  if (!value) throw new Error('GameContext 밖에서 불렀습니다')
  return value
}

/** 조각이 어디까지 만들어졌나. 이은 게임이 없거나 만드는 조각이 아니면 null. */
export const useMade = (id: string): Made | null => useGame().view?.made.get(id) ?? null
