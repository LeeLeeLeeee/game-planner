// 긴장 곡선의 자리. 가로는 레벨의 단위, 세로는 긴장 1~5.

export interface CurveBox {
  left: number
  right: number
  top: number
  bottom: number
}
export interface Column {
  id: string
  x: number
  width: number
}

/** 단위마다의 칸. `weights`가 있으면 그 비율로(한 판의 시간), 없으면 고르게 나눈다. */
export function columnsOf(ids: string[], box: CurveBox, weights?: number[]): Column[] {
  const total = weights ? weights.reduce((sum, weight) => sum + weight, 0) : ids.length
  let x = box.left
  return ids.map((id, index) => {
    const width = ((weights ? weights[index] : 1) / total) * (box.right - box.left)
    const column = { id, x, width }
    x += width
    return column
  })
}

export const tensionY = (tension: number, box: CurveBox): number => box.bottom - ((tension - 1) * (box.bottom - box.top)) / 4

export function tensionAt(y: number, box: CurveBox): number {
  const step = (box.bottom - box.top) / 4
  return Math.max(1, Math.min(5, Math.round(1 + (box.bottom - y) / step)))
}

/** 「겨우 이김」 넘는 곳이 셋 이상 이어진 자리. */
export function hardRuns(tensions: number[]): Set<number> {
  const hard = new Set<number>()
  for (let at = 0; at + 2 < tensions.length; at++) {
    if (tensions.slice(at, at + 3).every((tension) => tension >= 4)) [at, at + 1, at + 2].forEach((one) => hard.add(one))
  }
  return hard
}

/** 시간 눈금의 간격(분). */
export const tickStep = (minutes: number): number => (minutes > 60 ? 60 * Math.ceil(minutes / 1440) : minutes > 30 ? 10 : minutes > 6 ? 5 : 1)
