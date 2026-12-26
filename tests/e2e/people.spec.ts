import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, makeRoot, toBoard } from './launch'
import { dragTo } from './mouse'

async function openPeople(root: string, plan: string): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  opened.page.setDefaultTimeout(5_000)
  await opened.page.evaluate(() => localStorage.setItem('ai-told', '1'))
  await opened.page.reload()
  await opened.page.setViewportSize({ width: 1280, height: 768 })
  await opened.page.locator('.plan', { hasText: plan }).first().click()
  await toBoard(opened.page)
  await opened.page.locator('.rail').getByRole('button', { name: '이야기와 인물' }).click()
  return opened
}
const cards = (page: Page) => page.locator('.people .canvas-unit')
const spots = (page: Page) => cards(page).evaluateAll((all) => all.map((one) => ({ left: (one as HTMLElement).offsetLeft, top: (one as HTMLElement).offsetTop, width: (one as HTMLElement).offsetWidth, height: (one as HTMLElement).offsetHeight })))
type Box = Awaited<ReturnType<typeof spots>>[number]
const overlaps = (all: Box[]): number => all.flatMap((a, i) => all.slice(i + 1).filter((b) => Math.abs(a.left - b.left) < a.width && Math.abs(a.top - b.top) < a.height)).length
const shoot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, scale: 'css' })
}

test('인물을 직접, AI 후보로 더해도 겹치지 않고, 놓아 둔 카드는 그대로이며, 넘치면 스크롤된다', async () => {
  const root = makeRoot()
  const { app, page } = await openPeople(root, '마지막 사전')
  const before = await spots(page)
  for (let i = 0; i < 14; i++) {
    await page.getByRole('button', { name: '인물 추가' }).click()
    await page.keyboard.type(`섬사람 ${i + 1}`)
    await page.keyboard.press('Enter')
    await expect(cards(page).filter({ hasText: `섬사람 ${i + 1}` }).first()).toBeInViewport()
  }
  await page.getByRole('button', { name: '인물 AI 후보', exact: true }).click()
  await page.locator('.people .ai-dock').getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(cards(page)).toHaveCount(before.length + 15)
  await expect(page.locator('.people .canvas-unit.sel')).toBeInViewport()
  await shoot(page, 'people-added')
  const after = await spots(page)
  expect(overlaps(after)).toBe(0)
  expect(after.slice(0, before.length)).toEqual(before)
  await expect(page.locator('.people-spread')).toHaveCount(0)
  const map = page.locator('.people-map')
  expect(await map.evaluate((box) => box.scrollHeight > box.clientHeight)).toBe(true)

  // 굴러간 판에서도 끈 만큼 움직인다.
  await page.keyboard.press('Escape')
  await map.evaluate((box) => box.scrollTo(0, box.scrollHeight))
  await map.scrollIntoViewIfNeeded()
  const nth = before.length + 13
  const last = cards(page).nth(nth)
  await last.scrollIntoViewIfNeeded()
  const box = await last.boundingBox()
  if (!box) throw new Error('카드가 화면에 없음')
  await dragTo(page, last, { x: box.x + 60, y: box.y + 10 }, { x: 30, y: 30 })
  await expect.poll(async () => (await spots(page))[nth].left - after[nth].left).toBeCloseTo(30, -1)
  expect((await spots(page))[nth].top - after[nth].top).toBeCloseTo(-20, -1)
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('이미 겹친 기획은 단추 하나로 펴고, 되돌리면 그대로 돌아온다', async () => {
  const root = makeRoot()
  const plan = JSON.parse(readFileSync('resources/examples/rpg/plan.json', 'utf8'))
  const [first] = plan.story.people
  for (let i = 0; i < 10; i++) plan.story.people.push({ ...first, id: `crowd-${i}`, name: `겹친 사람 ${i + 1}`, x: 48 + (i % 4), y: 45 + (i % 3) })
  mkdirSync(join(root, 'crowd'))
  writeFileSync(join(root, 'crowd', 'plan.json'), JSON.stringify({ ...plan, title: '겹친 기획' }))
  const { app, page } = await openPeople(root, '겹친 기획')
  const before = await spots(page)
  expect(overlaps(before)).toBeGreaterThan(0)
  await shoot(page, 'people-crowded')
  const spread = page.getByRole('button', { name: '겹친 카드 펼치기' })
  await spread.click()
  await expect(spread).toHaveCount(0)
  const after = await spots(page)
  expect(overlaps(after)).toBe(0)
  expect(after.slice(0, 4)).toEqual(before.slice(0, 4))
  // 사이를 적은 글이 카드를 가리지 않는다.
  const covered = await page.evaluate(() => {
    const boxes = (what: string) => Array.from(document.querySelectorAll(what)).map((one) => one.getBoundingClientRect())
    const units = boxes('.people .canvas-unit')
    return boxes('.people .tie').filter((tie) => units.some((unit) => tie.left < unit.right && unit.left < tie.right && tie.top < unit.bottom && unit.top < tie.bottom)).length
  })
  expect(covered).toBe(0)
  await shoot(page, 'people-spread')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(spread).toBeVisible()
  expect(await spots(page)).toEqual(before)
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
