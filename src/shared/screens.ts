import type { PieceKind } from './pieces'

/** 왼쪽 줄의 화면들. 기획 파일에는 적지 않는다. */
export const SCREENS = ['board', 'intro', 'world', 'story', 'rules', 'items', 'level', 'look', 'amount', 'make'] as const
export type Screen = (typeof SCREENS)[number]

const HOMES: Partial<Record<PieceKind, Screen>> = {
  loop: 'intro', similar: 'intro',
  law: 'world', place: 'world', side: 'world', past: 'world',
  scene: 'story', seed: 'story', person: 'story',
  system: 'rules', step: 'rules',
  item: 'items', foe: 'items',
  unit: 'level', day: 'level',
  action: 'look', hud: 'look', music: 'look',
  work: 'amount'
}

/** 그 종류의 조각을 자세히 고치는 화면. 따로 없으면 기획 전체다. */
export const homeOf = (kind: PieceKind): Screen => HOMES[kind] ?? 'board'
