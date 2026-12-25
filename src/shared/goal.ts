import { activePieces, pieceName, type PieceRef } from './pieces'
import { goalSchema, type Door, type DoorOpens, type Goal, type Plan, type Unit } from './plan'

// 방의 목표와 문을 여는 방법: 화면과 기획서가 함께 쓰는 말과 셈.

export const OPENS_LABELS: Record<DoorOpens, string> = { 'enemy-clear': '적 모두 물리치기', key: '열쇠', switch: '스위치' }

export const newGoal = (values: Partial<Goal> = {}): Goal => goalSchema.parse(values)

/** 모을 아이템. 안 골랐거나 서랍에 들었으면 null. */
export function goalItem(goal: Goal | undefined, pieces: Map<string, PieceRef>): Extract<PieceRef, { kind: 'item' }> | null {
  const ref = goal?.kind === 'collect' && goal.item ? pieces.get(goal.item) : undefined
  return ref?.kind === 'item' ? ref : null
}

/** 목표를 한 줄로. 정한 것이 없으면 빈 글. */
export function goalText(plan: Plan, { goal }: Unit): string {
  if (!goal) return ''
  if (goal.kind === 'note') return goal.note
  const item = goalItem(goal, activePieces(plan))
  return [`${item ? pieceName(item) : '아직 정하지 않은 것'} ${goal.count}개 이상 모으기`, goal.destination && `도착할 곳: ${goal.destination}`, goal.action && `성공하면: ${goal.action}`].filter(Boolean).join('. ')
}

/** 문의 조건을 짧게: 「열쇠: 황동 열쇠」. 없으면 빈 글. */
export function doorText({ need, opens }: Door, pieces: Map<string, PieceRef>): string {
  const ref = need ? pieces.get(need) : undefined
  return [opens && OPENS_LABELS[opens], ref && pieceName(ref)].filter(Boolean).join(': ')
}
