import { expect, test, type Locator, type Page } from '@playwright/test'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, makeRoot, toBoard } from './launch'

/** 가운데를 잡아 끌어 놓는다. */
async function drag(page: Page, from: Locator, to: { x: number; y: number }): Promise<void> {
  const box = await from.boundingBox()
  if (!box) throw new Error('끌 것이 화면에 없음')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}
const centerOf = async (target: Locator): Promise<{ x: number; y: number }> => {
  const box = await target.boundingBox()
  if (!box) throw new Error('화면에 없음')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const saved = (page: Page): Promise<void> => expect(page.locator('.saved')).toHaveText('저장됨')
const openLevel = (page: Page): Promise<void> => page.getByRole('button', { name: '레벨과 난이도', exact: true }).click()

test('빈 기획에서 레벨 다섯을 적고 모양을 바꾼 뒤, 껐다 켜도 그대로이고 되돌릴 수 있다', async () => {
  const root = makeRoot()
  const first = await launch(root)
  const { page } = first
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('벽을 밀어 길을 낸다')
  await page.getByRole('button', { name: '메트로배니아', exact: true }).click()
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await expect(page.locator('.board')).toContainText('벽을 밀어 길을 낸다')

  await openLevel(page)
  await page.locator('.no-units').getByRole('button', { name: /적기$/ }).click()
  for (const name of ['입구', '우물', '다락', '종탑', '옥상']) {
    await page.keyboard.type(name)
    await page.keyboard.press('Enter')
  }
  // 이름 없이 Enter를 누르면 빈 조각이 남지 않는다.
  await page.keyboard.press('Enter')
  const names = page.locator('.score-unit .unit-name')
  await expect(page.locator('.canvas-unit')).toHaveCount(5)
  await expect(names).toHaveCount(5)

  await page.getByRole('button', { name: '구조 바꾸기' }).click()
  await page.locator('.shape-grid').getByRole('button', { name: /^순차 진행/ }).click()
  await expect(page.locator('.stage')).toHaveCount(5)
  const point = page.locator('.point').first().locator('circle').nth(1)
  const low = await centerOf(point)
  await drag(page, page.locator('.point').first().locator('.grab'), { x: low.x, y: low.y - 60 })
  await expect.poll(async () => (await centerOf(point)).y).toBeLessThan(low.y)
  const high = await centerOf(point)
  await saved(page)
  await first.app.close()

  const second = await launch(root)
  await second.page.locator('.plan').first().click()
  await toBoard(second.page)
  await openLevel(second.page)
  await expect(second.page.locator('.stage')).toHaveCount(5)
  await expect(second.page.locator('.stage').first()).toContainText('입구')
  const again = second.page.locator('.point').first().locator('circle').nth(1)
  expect((await centerOf(again)).y).toBeCloseTo(high.y, 0)
  await second.page.getByRole('button', { name: '되돌리기' }).click()
  await expect.poll(async () => (await centerOf(again)).y).toBeCloseTo(low.y, 0)
  await second.page.getByRole('button', { name: '되돌리기' }).click()
  await expect(second.page.locator('.canvas-unit')).toHaveCount(5)
  await second.app.close()
  rmSync(root, { recursive: true, force: true })
})

test('판에서 더하고, 고치고, 잇고, 빼고, 되살리고, 차례를 바꾼다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.locator('.examples .plan').first().click()
  await toBoard(page)
  const laws = page.locator('.law .ed')
  await expect(laws.first()).toBeVisible()
  const lawCount = await laws.count()

  await page.getByRole('button', { name: '세계의 규칙 추가' }).click()
  await page.keyboard.type('막차 뒤에는 시계가 멈춘다')
  await page.keyboard.press('Enter')
  await expect(laws.last()).toHaveText('막차 뒤에는 시계가 멈춘다')
  await expect(page.locator('.lead')).toContainText('연결된 항목 없음')

  await page.getByRole('button', { name: '연결하기', exact: true }).click()
  await page.locator('.person').first().click()
  await page.getByRole('button', { name: '연결 완료' }).click()
  await expect(page.locator('.lead-links')).toContainText('연결 1개')
  await expect(page.locator('.person').first()).toHaveClass(/lit/)

  await page.locator('.lead').getByRole('button', { name: '빼기' }).click()
  await expect(laws).toHaveCount(lawCount)
  await page.getByRole('button', { name: /^보관함/ }).click()
  await page.getByRole('button', { name: '되살리기' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^세계의 규칙 \d개 더/ })).toBeVisible()

  const people = page.locator('.person')
  const firstName = await people.first().locator('.ed').first().innerText()
  await drag(page, people.first().locator('svg'), await centerOf(people.nth(1)))
  await expect(people.nth(1)).toContainText(firstName)
  await page.keyboard.press('Meta+z')
  await expect(people.first()).toContainText(firstName)

  await page.locator('.genre-button').click()
  await page.locator('.genre-row').filter({ hasText: '메트로배니아' }).locator('button').first().click()
  await expect(page.locator('.genre-button')).toContainText('메트로배니아')
  await saved(page)
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('일곱 모양이 같은 단위를 보인다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.locator('.examples .plan').nth(1).click()
  await toBoard(page)
  await openLevel(page)
  await expect(page.locator('.score-unit').first()).toBeVisible()
  const count = await page.locator('.score-unit').count()
  const shapes: [RegExp, string][] = [[/^한 판의 시간/, '.segment'], [/^순차 진행/, '.stage'], [/^갈림길/, '.fork-unit'], [/^지역/, '.canvas-unit'], [/^하루와/, '.day-unit'], [/^이어진 방/, '.canvas-unit'], [/^내 방식/, '.canvas-unit']]
  for (const [name, unit] of shapes) {
    await page.getByRole('button', { name: '구조 바꾸기' }).click()
    await page.locator('.shape-grid').getByRole('button', { name }).click()
    await expect(page.locator(unit)).toHaveCount(count)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/shape-${unit.slice(1)}-${shapes.findIndex(([one]) => one === name)}.png`, scale: 'css' })
  }
  expect(errors).toEqual([])
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('방을 끌어 잇고 문을 잠그면 못 가는 방이 드러난다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('줄을 던져 매달린다')
  await page.getByRole('button', { name: '메트로배니아', exact: true }).click()
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await openLevel(page)
  await page.locator('.no-units').getByRole('button', { name: /적기$/ }).click()
  await page.keyboard.type('입구')
  await page.keyboard.press('Enter')
  await page.keyboard.type('우물')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  const rooms = page.locator('.canvas-unit')
  await expect(rooms).toHaveCount(2)
  const before = await page.locator('.door').count()
  if (!before) {
    await rooms.first().hover()
    await drag(page, rooms.first().locator('.handle.e'), await centerOf(rooms.nth(1)))
  }
  await expect(page.locator('.door')).toHaveCount(1)
  await expect(page.locator('.canvas-unit.stuck')).toHaveCount(0)

  await page.locator('.gain-strip .add').click()
  await page.keyboard.type('줄 던지기')
  await page.keyboard.press('Enter')
  if (!await page.locator('.door-card').isVisible()) await page.locator('.door').click()
  await page.locator('.door-card').getByRole('button', { name: '줄 던지기' }).click()
  await expect(page.locator('.canvas-unit.stuck')).toHaveCount(1)
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('적던 글은 바로 꺼도 남고, 밖에서 고친 것은 화면에 나온다', async () => {
  const root = makeRoot()
  const first = await launch(root)
  await first.page.locator('.examples .plan').first().click()
  await toBoard(first.page)
  await first.page.locator('.game-name .ed').fill('막차 뒤')
  const closed = first.app.waitForEvent('close', { timeout: 10_000 })
  await first.app.evaluate(({ app }) => app.quit())
  await closed

  const second = await launch(root)
  await expect(second.page.locator('.plan').first()).toContainText('막차 뒤')
  await second.page.locator('.plan').first().click()
  await toBoard(second.page)
  await expect(second.page.locator('.game-name')).toHaveText('막차 뒤')
  const [folder] = readdirSync(root).filter((name) => existsSync(join(root, name, 'plan.json')))
  const file = join(root, folder, 'plan.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), title: '에이전트가 고침' }))
  await expect(second.page.locator('.game-name')).toHaveText('에이전트가 고침', { timeout: 10_000 })
  await second.app.close()
  rmSync(root, { recursive: true, force: true })
})

test('1440과 1280 폭에서 기획 전체가 스크롤 없이 곡선까지 보인다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  for (const index of [0, 1, 2, 3]) {
    await page.locator('.examples .plan').nth(index).click()
    await toBoard(page)
    for (const size of [{ width: 1440, height: 868 }, { width: 1280, height: 768 }]) {
      await page.setViewportSize(size)
      await expect.poll(() => page.locator('.board-scroll').evaluate((box) => box.scrollHeight - box.clientHeight)).toBe(0)
      await expect(page.locator('.score-unit').first()).toBeInViewport({ ratio: 1 })
    }
    await page.locator('.brand').click()
  }
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('긴 플레이 설명이 중앙의 기획 원칙이나 다른 설명을 가리지 않는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.locator('.examples .plan').first().click()
  await toBoard(page)
  const nodes = page.locator('.center .ring-part .node')
  await nodes.nth(0).locator('.ed').fill('멈춘 태엽 사이에서 뛰는 태엽을 찾아 뛰어올라 줍는다')
  await nodes.nth(2).locator('.ed').fill('주운 태엽이 사라지고 남은 수가 준다')
  await nodes.nth(3).locator('.ed').fill('태엽 셋을 모아 괘종시계 앞에 선다')
  await nodes.nth(3).locator('.ed').blur()
  for (const size of [{ width: 1440, height: 868 }, { width: 1280, height: 768 }]) {
    await page.setViewportSize(size)
    const overlap = await page.locator('.center .hub, .center .ring-part .node').evaluateAll((elements) => {
      const boxes = elements.map((element) => element.getBoundingClientRect())
      return boxes.some((a, i) => boxes.slice(i + 1).some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top))
    })
    expect(overlap).toBe(false)
  }
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('빈 기획에서는 빛나는 칸을 한 번 누르고 Enter만으로 다음 칸을 이어 적는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.getByRole('button', { name: /^세계/ }).first().click()
  await page.keyboard.type('해가 지면 바다가 굳는다')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await page.locator('.ed.asked').click()
  for (const text of ['등대지기가', '배를 꺼내는데', '바다가 갈라진다', '바다를 두드린다', '조각을 얻는다', '새 길이 난다', '밤에만 걷는다']) {
    await expect(page.locator('.ed.asked')).toBeFocused()
    await page.keyboard.type(text)
    await page.keyboard.press('Enter')
  }
  await expect(page.locator('.say')).toContainText('바다가 갈라진다')
  await expect(page.locator('.hub')).toContainText('밤에만 걷는다')
  await expect(page.locator('.score-empty .asked')).toBeVisible()
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('끄는 순간 밖에서 고친 것과 부딪히면 창을 남기고 묻는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.locator('.examples .plan').first().click()
  await toBoard(page)
  await page.locator('.game-name .ed').fill('막차 뒤')
  const [folder] = readdirSync(root).filter((name) => existsSync(join(root, name, 'plan.json')))
  const file = join(root, folder, 'plan.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), title: '에이전트가 고침' }))
  await app.evaluate(({ app }) => app.quit())
  await expect(page.locator('.saved')).toHaveText('저장 안 됨')
  await expect(page.locator('.notice')).toBeVisible()
  await expect(page.locator('.game-name')).toHaveText('막차 뒤')
  expect(JSON.parse(readFileSync(file, 'utf8')).title).toBe('에이전트가 고침')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
