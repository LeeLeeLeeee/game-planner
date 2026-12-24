import type { PieceKind } from './pieces'

/** 왼쪽 줄의 화면들. 기획 파일에는 적지 않는다. */
export const SCREENS = ['board', 'world', 'story', 'items', 'level', 'make'] as const
export type Screen = (typeof SCREENS)[number]

const HOMES: Partial<Record<PieceKind, Screen>> = {
  law: 'world', place: 'world', side: 'world', past: 'world',
  scene: 'story', seed: 'story', person: 'story',
  item: 'items', foe: 'items',
  unit: 'level', day: 'level'
}

/** 그 종류의 조각을 자세히 고치는 화면. 따로 없으면 기획 전체다. */
export const homeOf = (kind: PieceKind): Screen => HOMES[kind] ?? 'board'
