import type { View } from '../../shared/plan'

/** 시점마다 주인공의 발이 놓이는 자리(화면의 비율). */
export const FEET: Record<View, { x: number; y: number }> = { side: { x: 0.36, y: 0.8 }, top: { x: 0.44, y: 0.66 }, angled: { x: 0.42, y: 0.74 } }

interface Stage { width: number; height: number; view: View; colors: readonly string[]; palette: readonly string[]; hero: number }

/** 고른 크기 그대로 1배로 그린 본보기 장면. 화면에 키워 보이면 점 하나가 실제 게임의 점 하나다. `hero`가 0이면 주인공을 그리지 않는다. */
export function drawStage(canvas: HTMLCanvasElement, { width: w, height: h, view, colors, palette, hero }: Stage): void {
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const rect = (color: string, x: number, y: number, width: number, height: number): void => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(width)), Math.max(1, Math.round(height)))
  }
  const [dark, deep, mid, light] = palette
  if (view === 'side') {
    rect(dark, 0, 0, w, h)
    for (const [x, y, width] of [[0.04, 0.4, 0.12], [0.2, 0.28, 0.09], [0.5, 0.36, 0.14], [0.7, 0.2, 0.08], [0.84, 0.44, 0.16]]) rect(deep, x * w, y * h, width * w, (0.8 - y) * h)
    rect(mid, 0, 0.8 * h, w, 0.2 * h)
    rect(light, 0, 0.8 * h, w, h / 180)
    rect(mid, 0.6 * w, 0.58 * h, 0.22 * w, 0.045 * h)
    rect(light, 0.6 * w, 0.58 * h, 0.22 * w, h / 180)
  } else {
    const tile = h / 9
    rect(deep, 0, 0, w, h)
    ctx.globalAlpha = 0.45
    for (let y = 0; y * tile < h; y++) for (let x = y % 2; x * tile < w; x += 2) rect(dark, x * tile, y * tile, tile, tile)
    ctx.globalAlpha = 1
    // 비스듬히 보면 물건의 앞면이 길고, 위에서 보면 윗면만 보인다.
    const wall = view === 'angled' ? 0.26 : 0.1
    rect(dark, 0, 0, w, wall * h)
    rect(light, 0, wall * h, w, h / 180)
    for (const [x, y] of [[0.12, 0.42], [0.68, 0.34], [0.78, 0.7]]) {
      rect(mid, x * w, y * h, tile * 1.4, tile * (view === 'angled' ? 1.5 : 1.1))
      rect(light, x * w, y * h, tile * 1.4, tile * (view === 'angled' ? 0.55 : 1))
    }
  }
  if (hero) drawHero(rect, FEET[view].x * w, FEET[view].y * h, hero, colors)
}

function drawHero(rect: (color: string, x: number, y: number, width: number, height: number) => void, x: number, feet: number, tall: number, [main, second]: readonly string[]): void {
  const part = (color: string, left: number, top: number, width: number, height: number): void => rect(color, x + left * tall, feet - tall + top * tall, width * tall, height * tall)
  part('#f0d3b4', -0.14, 0.04, 0.28, 0.27)
  part(second, -0.17, 0, 0.34, 0.12)
  part(main, -0.17, 0.31, 0.34, 0.39)
  part('#f0d3b4', 0.17, 0.35, 0.08, 0.24)
  part('#23252b', -0.13, 0.7, 0.1, 0.3)
  part('#23252b', 0.03, 0.7, 0.1, 0.3)
}
