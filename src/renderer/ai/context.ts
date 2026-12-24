import { createContext, useContext } from 'react'
import type { Ask, AsksView, AskTarget, Candidate } from './asks'
import type { CardText } from './CandidateCard'

export interface AiContextValue {
  view: AsksView
  /** 띠를 열고, 받은 것이 없으면 부른다. 열린 자리를 다시 누르면 띠만 닫는다. */
  press: (target: AskTarget) => void
  /** 물을 것과 알릴 것이 남지 않았으면 부른다. */
  start: (key: string) => void
  stop: (key: string) => void
  close: () => void
  pick: (ask: Ask, card: Candidate, texts: CardText[]) => void
  decline: (ask: Ask, card: Candidate, why: string) => void
  /** 기획이 Claude에 보내진다는 것을 알렸는가. */
  told: boolean
  agree: (key: string) => void
}

export const AiContext = createContext<AiContextValue | null>(null)

export function useAi(): AiContextValue {
  const value = useContext(AiContext)
  if (!value) throw new Error('AiContext 밖에서 불렀습니다')
  return value
}
