import type { Cell } from '../../shared/grid'

/** 끌어 놓을 칸의 종류와 이름. 칸은 `기준=칸`을 이어 적는다. */
export const CELLS = 'item-cell'
export const NO_PLACE = 'none'
export const cellId = (cell: Cell): string => new URLSearchParams(cell).toString()
export const cellFrom = (id: string): Cell | null => (id === NO_PLACE ? null : Object.fromEntries(new URLSearchParams(id)))
