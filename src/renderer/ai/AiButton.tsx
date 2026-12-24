import { ideaFields, targetKey, type IdeaTarget } from '../../shared/ideas'
import { usePlan } from '../plan/context'
import { useAi } from './context'

interface Props {
  target: IdeaTarget
  /** 무엇의 후보인지 읽어 주는 말. */
  name: string
  label?: string
  className?: string
}

/** 후보를 부르는 단추. 그 자리에서 만드는 중이거나 받아 둔 후보가 있으면 그것을 보인다. */
export function AiButton({ target, name, label = '후보', className = 'ai-mini' }: Props) {
  const { plan, screen } = usePlan()
  const { view, press } = useAi()
  if (!ideaFields(plan, target).length) return null
  const key = targetKey(target)
  const ask = view.asks.get(key)
  const count = ask?.cards?.length ?? 0
  const isOpen = view.open === key && ask?.screen === screen
  const text = ask?.running ? '만드는 중' : count ? `후보 ${count}` : label
  return (
    <button className={`${className} ${isOpen ? 'on' : ''}`} aria-label={`${name} AI 후보`} aria-pressed={isOpen} title={`${name} AI 후보`} onClick={(event) => { event.stopPropagation(); press(target) }}>
      {text}
    </button>
  )
}
