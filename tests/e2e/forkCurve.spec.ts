import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setShapes } from '../../src/shared/shapes'
import type { Plan } from '../../src/shared/plan'
import { launch, makeRoot, toBoard } from './launch'
import { centerOf, dragTo } from './mouse'

async function openFork(wide = false, three = false) {
  const root = makeRoot()
  const dir = join(root, '갈림길')
  mkdirSync(dir)
  const file = join(dir, 'plan.json')
  const plan = setShapes(JSON.parse(readFileSync('resources/examples/rpg/plan.json', 'utf8')), ['fork'])
  plan.title = '연속 갈림길'
  plan.level.units.forEach((unit, i) => {
    unit.byShape.fork = { floor: [0, 1, 3, 3, 4, 4, 5][i], odds: 30 }
    unit.tension = [1, 2, 3, 3, 1, 5, 2][i]
  })
  plan.story.scenes[1].unit = 'r3'
  plan.story.scenes[2].unit = 'r4'
  if (three) {
    plan.level.units.forEach((unit, i) => {
      unit.byShape.fork = { floor: [0, 1, 1, 1, 2, 2, 3][i], odds: 30 }
      unit.tension = [1, 4, 5, 4, 2, 5, 3][i]
    })
  }
  if (wide) {
    plan.level.units = Array.from({ length: 19 }, (_, i) => ({
      ...plan.level.units[i % 7], id: `r${i + 1}`, name: `오래된 약속을 찾아 떠나는 모험의 ${i + 1}번째 길`,
      byShape: { fork: { floor: [0, 1, 3, 3, 3, 3, 4, 4, 4, 4, 4][i] ?? i - 6, odds: 30 } }
    }))
    plan.story.scenes = plan.level.units.flatMap((unit, i) => Array.from({ length: 5 }, (_, j) => ({
      ...plan.story.scenes[0], id: `s${5 * i + j + 1}`, unit: unit.id,
      title: `제${i + 1}장 ${j + 1}막, 멀리서 날아온 편지에 담긴 길고 긴 수수께끼와 비밀의 숲 이야기`
    })))
  }
  writeFileSync(file, JSON.stringify(plan))
  const { app, page } = await launch(root)
  page.setDefaultTimeout(5000)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.plan', { hasText: plan.title }).click()
  await toBoard(page)
  const level = () => page.locator('.rail').getByRole('button', { name: '레벨과 난이도' }).click()
  const undo = () => page.getByRole('button', { name: '되돌리기', exact: true }).click()
  const read = (): Plan => JSON.parse(readFileSync(file, 'utf8'))
  const close = async () => {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
  return { page, level, undo, read, close }
}

test('갈림길 두 층의 네 길을 잇고 같은 높이의 두 점을 따로 끌고 되돌린다', async () => {
  const { page, level, undo, read, close } = await openFork()
  try {
    const paths = page.locator('.fork-path')
    await expect(paths).toHaveCount(9)
    const boardPoint = page.locator('[data-point=r3]')
    await boardPoint.press('ArrowDown')
    await expect.poll(() => read().level.units[2].tension).toBe(2)
    await undo()
    await expect.poll(() => read().level.units[2].tension).toBe(3)
    await level()
    await expect(paths).toHaveCount(9)
    const point = (id: string) => page.locator(`[data-point="${id}"]`)
    const b = point('r4')
    await b.hover()
    await expect(page.locator('.fork-path.bright')).toHaveCount(3)
    await page.mouse.move(10, 780)
    await page.locator('.fork-unit[data-piece=r5]').focus()
    await expect(page.locator('.fork-path.bright')).toHaveCount(3)
    await expect(page.locator('.fork-inner > svg > path.bright')).toHaveCount(3)
    await page.locator('.fork-unit[data-piece=r1]').hover()
    await expect(page.locator('.fork-path.bright')).toHaveCount(1)
    const values = () => read().level.units.slice(2, 4).map((unit) => unit.tension)
    for (const id of ['r3', 'r4']) {
      await dragTo(page, point(id), { x: (await centerOf(point(id))).x, y: (await centerOf(point('r6'))).y })
      await expect.poll(values).toEqual(id === 'r3' ? [5, 3] : [3, 5])
      await undo()
      await expect.poll(values).toEqual([3, 3])
    }
  } finally { await close() }
})

test('장면과 카드를 옮기고 빼고 되돌리면 지도와 곡선의 글자가 함께 바뀐다', async () => {
  const { page, level, undo, read, close } = await openFork()
  try {
    await level()
    const card = (id: string) => page.locator(`.fork-unit[data-piece="${id}"]`)
    const row = (id: string) => page.locator(`[data-row="${id}"]`)
    const labels = async (id: string, label: string) => {
      for (const one of [card(id), row(id), page.locator(`[data-point="${id}"]`)]) {
        await expect(one).toHaveAttribute('data-branch', label)
      }
    }
    await labels('r4', 'B')
    await dragTo(page, row('r3').locator('[data-flag=s2]'), row('r4'))
    await expect.poll(() => read().story.scenes[1].unit).toBe('r4')
    await row('r4').getByRole('button', { name: '장면 2개' }).click()
    await expect(row('r4').getByRole('button', { name: '빈칸이 있는 편지' })).toBeVisible()
    await page.keyboard.press('Escape')
    await dragTo(page, card('r3'), card('r5'), { x: 10, y: 12 })
    await labels('r4', '')
    await labels('r5', 'B')
    await undo()
    await labels('r4', 'B')
    await card('r3').press('Enter')
    await page.locator('.detail').getByRole('button', { name: '빼기', exact: true }).click()
    await labels('r4', '')
    await undo()
    await labels('r4', 'B')
  } finally { await close() }
})

test('열두 층과 다섯 갈래는 가로로 밀고, 긴 장면 목록에서 하나를 꺼내 옮긴다', async () => {
  const { page, level, read, close } = await openFork(true)
  try {
    const sheet = page.locator('.fork-score')
    for (const view of ['board', 'level']) {
      if (view === 'level') await level()
      await expect(sheet.locator('[data-point]')).toHaveCount(19)
      await expect(sheet).toHaveCSS('overflow-x', 'auto')
      expect(await sheet.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
      if (view === 'board') expect(await page.locator('.board-scroll').evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
      expect(await sheet.evaluate((el) => el.scrollWidth)).toBeGreaterThan(1280)
    }
    await expect(page.locator('[data-row=r11]')).toHaveAttribute('data-branch', 'E')
    await page.locator('[data-row=r6]').getByRole('button', { name: '장면 5개' }).click()
    const list = page.locator('.fork-list:popover-open')
    await expect(list.getByRole('button')).toHaveCount(5)
    await dragTo(page, list.getByRole('button', { name: /제6장 2막/ }), page.locator('[data-row=r3]'))
    await expect.poll(() => read().story.scenes[26].unit).toBe('r3')
    await expect(list).toHaveCount(0)
    await expect(page.locator('[data-row=r3]')).toContainText('장면 6개')
    const card = page.locator('.fork-unit[data-piece=r3]')
    await card.press('Enter')
    const more = page.locator('.beside')
    await expect(more).toContainText(read().level.units[2].name)
    const before = await centerOf(more)
    const viewport = (await sheet.boundingBox())!
    expect((await more.boundingBox())!.x).toBeGreaterThanOrEqual(viewport.x + viewport.width - 1)
    await sheet.evaluate((el) => el.scrollLeft = 100)
    await expect.poll(async () => (await centerOf(more)).x).toBe(before.x)
    await page.keyboard.press('Escape')
    await sheet.evaluate((el) => el.scrollLeft = 0)
    const from = await centerOf(card)
    const box = (await sheet.boundingBox())!
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 8, from.y, { steps: 10 })
    await expect.poll(() => sheet.evaluate((el) => el.scrollLeft)).toBeGreaterThan(200)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    expect(read().level.units[2].byShape.fork?.floor).toBe(3)
  } finally { await close() }
})

test('적과 장면이 이어진 지역을 밝히고, 서로 다른 세 층에서 이어지는 어려운 곳만 칠한다', async ({}, info) => {
  const { page, level, close } = await openFork(false, true)
  try {
    await page.locator('.tray [data-piece=e1]').press('Enter')
    await expect(page.locator('.fork-row.lit')).toHaveCount(2)
    await expect(page.locator('[data-point=r3].lit')).toBeVisible()
    await page.screenshot({ path: info.outputPath('related.png') })
    await page.keyboard.press('Escape')
    await page.locator('.fork-scene[data-piece=s2]').press('Enter')
    await expect(page.locator('[data-row=r3].lit')).toBeVisible()
    await expect(page.locator('.fork-scene.sel')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await level()
    await page.setViewportSize({ width: 1280, height: 700 })
    await expect(page.locator('.fork-row.hard')).toHaveCount(0)
    await page.locator('[data-point=r7]').press('ArrowUp')
    await expect(page.locator('.fork-row.hard')).toHaveCount(5)
    await expect(page.locator('[data-row=r5]')).not.toHaveClass(/hard/)
    const a = page.locator('.fork-unit[data-piece=r2]')
    await a.hover()
    await expect.poll(async () => (await centerOf(a)).x - (await centerOf(page.locator('.fork-unit[data-piece=r4]'))).x).toBe(0)
    await page.screenshot({ path: info.outputPath('three.png') })
    await a.press('Enter')
    await expect(page.locator('.detail')).toBeVisible()
    await page.screenshot({ path: info.outputPath('detail.png') })
  } finally { await close() }
})

test('여러 줄에 놓인 갈래의 선은 출발과 도착 카드만 지난다', async ({}, info) => {
  const { page, level, close } = await openFork(true)
  try {
    await level()
    for (const [width, height] of [[1280, 800], [1280, 700], [900, 640]]) {
      await page.setViewportSize({ width, height })
      await page.locator('.fork-unit[data-piece=r3]').hover()
      await expect.poll(() => page.locator('.fork-inner').evaluate(el => {
        const cards = Array.from(el.querySelectorAll('.fork-unit'), node => node.getBoundingClientRect())
        const box = el.getBoundingClientRect()
        const wires = el.querySelectorAll<SVGGeometryElement>(':scope > svg > path')
        if (!wires.length) return -1
        return Array.from(wires).filter(wire => {
          const crossed = new Set<DOMRect>()
          const length = wire.getTotalLength()
          for (let i = 0; i <= 100; i++) {
            const { x, y } = wire.getPointAtLength(length * i / 100)
            for (const b of cards) {
              if (box.x + x > b.left && box.x + x < b.right && box.y + y > b.top && box.y + y < b.bottom) crossed.add(b)
            }
          }
          return crossed.size !== 2
        }).length
      })).toBe(0)
      await page.screenshot({ path: info.outputPath('lines-' + height + '.png') })
    }
  } finally { await close() }
})
