import { floors } from '../../shared/level'
import type { Plan, Shape } from '../../shared/plan'

export function branchFloors(plan: Plan, shape: Shape) {
  if (shape !== 'fork') return null
  const columns = floors(plan)
  return columns.some(({ units }) => units.length > 1) ? columns : null
}

const colors = ['#7dd6e5', '#d8b0ff', '#b3db83', '#ffb2bf', '#f2d577', '#91b7ff']

/** 저장 순서에서 같은 층에 남은 것만 A, B, …, Z, AA 순으로 센다. */
export function branch(index: number, count: number) {
  if (count === 1) return { tag: '', color: '#ffa875' }
  let tag = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) tag = String.fromCharCode(65 + (n - 1) % 26) + tag
  return { tag, color: colors[index % colors.length] }
}

/** 지도와 이야기 줄은 층마다 같은 폭을 쓴다. 한 층에 갈래가 많으면 그 층만 옆으로 늘린다. */
export function forkLayout(columns: ReturnType<typeof floors>, available: number, maxRows: number, mapRows: number) {
  const spans = columns.map(({ units }) => Math.ceil(units.length / maxRows))
  const slot = Math.max(maxRows === 1 ? 122 : 142, available / spans.reduce((sum, n) => sum + n, 0))
  let x = 0
  return columns.map((column, i) => {
    const width = spans[i] * slot
    const rows = Math.ceil(column.units.length / spans[i])
    const grid = { gridTemplateRows: `repeat(${rows}, 1fr)`, gridTemplateColumns: `repeat(${spans[i]}, minmax(0, 1fr))` }
    const across = Math.ceil(column.units.length / mapRows)
    const mapGrid = { gridTemplateRows: `repeat(${Math.ceil(column.units.length / across)}, 1fr)`, gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }
    const result = { ...column, x, width, grid, mapGrid, mapSlot: width / across, rows, slot }
    x += width
    return result
  })
}

interface Point { x: number; y: number; unit: { id: string } }

/** 이웃한 두 층 사이의 모든 길. 같은 높이에 점이 여럿이면 수평선들이 포개지지 않게 살짝 휜다. */
export function forkPaths(points: Point[][], current: string | null) {
  const paths = []
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]
    const to = points[i]
    for (const [ai, a] of from.entries()) {
      for (const [bi, b] of to.entries()) {
        const dx = (b.x - a.x) * 0.46
        const flat = a.y === b.y
        const start = flat && from.some((p) => p !== a && p.y === a.y) ? a.y + (ai % 2 ? 16 : -16) : a.y
        const end = flat && to.some((p) => p !== b && p.y === b.y) ? b.y + (bi % 2 ? -16 : 16) : b.y
        paths.push({
          key: `${a.unit.id} ${b.unit.id}`,
          bright: current === a.unit.id || current === b.unit.id,
          d: `M${a.x},${a.y} C${a.x + dx},${start} ${b.x - dx},${end} ${b.x},${b.y}`
        })
      }
    }
  }
  return paths.sort((a, b) => Number(a.bright) - Number(b.bright))
}
