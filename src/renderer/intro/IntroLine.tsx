import type { LoopPart, Plan } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'

// 소개의 글 칸. 기획 전체와 「소개와 재미」가 함께 쓴다.

type Intro = Plan['intro']
export type IntroText = 'who' | 'does' | 'but' | 'pillar' | 'audience' | 'unknown' | 'test' | 'tested'

export const LOOP_ASKS: Record<LoopPart, string> = { act: '무엇을 하나요?', gain: '무엇을 얻나요?', change: '무엇이 달라지나요?' }

export function useIntro(): (values: Partial<Intro>, label: string, group?: string) => void {
  const { edit } = usePlan()
  return (values, label, group) => edit((plan) => ({ ...plan, intro: { ...plan.intro, ...values } }), label, group)
}

export function IntroLine({ field, placeholder, label, className }: { field: IntroText; placeholder: string; label: string; className?: string }) {
  const { plan, focus, nextKey, goNext } = usePlan()
  const put = useIntro()
  const isAsked = nextKey === `intro:${field}`
  return <EditableText className={`${className ?? ''} ${isAsked ? 'asked' : ''}`} value={plan.intro[field]} placeholder={placeholder} name={`intro:${field}`} focusToken={focus.key === `intro:${field}` ? focus.token : 0} onCommit={(text) => put({ [field]: text }, label)} onEnter={(typed) => { if (isAsked && typed) goNext() }} />
}
