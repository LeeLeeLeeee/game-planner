import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../../src/shared/api'
import type { GameAsset } from '../../src/shared/game'
import type { Plan } from '../../src/shared/plan'
import { nextAnswer } from '../fakeClaude'
import { fakeGames, lanternGame, LINK, tell } from './fakeGame'
import { fakeDir, launch, makeRoot, toBoard } from './launch'
import { centerOf, dragTo } from './mouse'

const shot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, scale: 'css' })
}
const toAmount = (page: Page): Promise<void> => page.locator('.rail').getByRole('button', { name: '제작 분량' }).click()
const saved = (root: string): Plan => {
  const folder = readdirSync(root).find((name) => !name.startsWith('.'))
  return JSON.parse(readFileSync(join(root, folder ?? '', 'plan.json'), 'utf8')) as Plan
}
const end = (page: Page) => page.getByRole('region', { name: '예상 완료일' })

async function openAmount(root: string, name: string, size = { width: 1440, height: 900 }): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  opened.page.setDefaultTimeout(5_000)
  await opened.page.setViewportSize(size)
  await opened.page.locator('.examples .plan', { hasText: name }).click()
  await toBoard(opened.page)
  await toAmount(opened.page)
  return opened
}

let root = ''
let app: ElectronApplication | undefined
test.beforeEach(() => { root = makeRoot() })
test.afterEach(async () => {
  await app?.close()
  app = undefined
  rmSync(root, { recursive: true, force: true })
})

test('개수의 끝을 끌면 놓기 전에 얼마나 당겨지는지 보이고, 놓으면 바뀌고, 되돌린다', async () => {
  const opened = await openAmount(root, '장마 세탁소')
  app = opened.app
  const { page } = opened
  await expect(end(page).getByRole('heading')).toHaveText(/^20\d\d년 \d+월에서 .*\d+월 사이$/)
  await expect(end(page)).toContainText('늦음')
  await shot(page, 'amount-shop')
  const before = await end(page).getByRole('heading').innerText()
  const grip = page.getByRole('slider', { name: '빨랫감 개수' })
  const from = await centerOf(grip)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y - 32, { steps: 8 })
  await expect(grip).not.toHaveAttribute('aria-valuenow', '18')
  await expect(end(page).getByRole('status')).toHaveText(/당겨짐$/)
  await shot(page, 'amount-drag')
  expect(saved(root).make.amounts.find((amount) => amount.id === 'cloth')?.count).toBe(18)
  await page.mouse.up()
  await expect(end(page).getByRole('status')).not.toContainText('당겨짐')
  await expect.poll(() => saved(root).make.amounts.find((amount) => amount.id === 'cloth')?.count).toBeLessThan(18)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(grip).toHaveAttribute('aria-valuenow', '18')
  await expect(end(page).getByRole('heading')).toHaveText(before)
  await grip.press('ArrowLeft')
  await expect(grip).toHaveAttribute('aria-valuenow', '17')
})

test('적과 할 일을 다음 게임과 버림으로 끌고, 다시 이번으로 가져온다', async () => {
  const opened = await openAmount(root, '첫차 전까지')
  app = opened.app
  const { page } = opened
  const column = (name: string) => page.getByRole('region', { name, exact: true })
  const row = page.getByRole('group', { name: '분실물 떼', exact: true })
  const cell = row.locator('.cell.named').first()
  const name = await cell.getAttribute('aria-label') ?? ''
  const [from, to] = [await centerOf(cell), await centerOf(column('다음 게임'))]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await expect(end(page).getByRole('status')).toHaveText(/당겨짐$/)
  await page.mouse.up()
  await expect(column('다음 게임')).toContainText(name)
  await expect(row).toContainText('7개')
  await expect.poll(() => saved(root).sets.flatMap((set) => set.items).find((item) => item.name === name)).toMatchObject({ out: true, later: true })
  await shot(page, 'amount-later')
  await dragTo(page, column('다음 게임').locator('.when-card', { hasText: name }).locator('.grip'), column('이번 게임'))
  await expect(row).toContainText('8개')
  await expect(column('다음 게임')).not.toContainText(name)

  // 끌지 않는 길: 고르고, 갈 칸의 단추를 누른다.
  await column('이번 게임').locator('.when-card', { hasText: '한 판 기록과 수첩' }).locator('.grip').click()
  await shot(page, 'amount-picked')
  await column('만들지 않음').getByRole('button', { name: '여기로 옮기기' }).click()
  await expect(column('만들지 않음')).toContainText('한 판 기록과 수첩')
  await expect.poll(() => saved(root).make.work.find((work) => work.id === 'w2')?.when).toBe('never')
})

test('끝내려는 날과 한 주에 만드는 날을 끌고, 하나에 며칠을 적고, 안 센 것을 센다', async () => {
  const opened = await openAmount(root, '마지막 사전')
  app = opened.app
  const { page } = opened
  const due = page.getByRole('slider', { name: '목표일' })
  const at = await centerOf(due)
  await dragTo(page, due, { x: at.x - 120, y: at.y })
  await expect.poll(() => saved(root).make.due ?? '').toMatch(/^2027-(0\d|1[01])-\d\d$/)
  const week = page.getByRole('slider', { name: '주당 작업일' })
  const box = await week.boundingBox()
  if (!box) throw new Error('없음')
  await page.mouse.click(box.x + box.width - 4, box.y + 12)
  await expect(week).toHaveAttribute('aria-valuenow', '7')

  const row = page.getByRole('group', { name: '지역', exact: true })
  await expect(row).toContainText('예상')
  await row.getByLabel('지역 개당 작업일').fill('3')
  await expect(row).toContainText('직접 입력')
  await page.getByRole('button', { name: /^대사 약 1300자/ }).click()
  await expect(page.getByRole('group', { name: '대사 (백 자)' })).toContainText('13개')
  await shot(page, 'amount-rpg')
})

test('이은 게임의 기록으로 센 속도를 함께 보이고, 누르면 그 속도로 센다', async () => {
  const opened = await launch(root)
  app = opened.app
  const { page } = opened
  page.setDefaultTimeout(5_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await fakeGames(app, [], { ok: false, reason: '없음' })
  await page.locator('.examples .plan', { hasText: '마지막 등불' }).click()
  await toBoard(page)
  await expect(page.locator('.rail')).toBeVisible()
  const planId = saved(root).id
  const game = lanternGame(planId)
  const day = (date: number): string => new Date(2026, 10, date, 12).toISOString()
  const made: Record<string, Partial<GameAsset>> = {
    spear: { dates: { from: day(2), to: day(3) } },
    shield: { dates: { from: day(4), to: day(5) }, plannedAs: { id: planId, piece: 'shield' } }
  }
  const games = [{ link: LINK, name: game.name, plan: planId }]
  await fakeGames(app, games, { ok: true, game: { ...game, assets: game.assets.map((asset) => ({ ...asset, ...made[asset.id] })) } })
  await tell(app, IPC.gamesChanged, games)
  await toAmount(page)
  const row = page.getByRole('group', { name: '적', exact: true })
  await row.getByRole('button', { name: '게임 기록 기준 2일' }).click()
  await expect(row).toContainText('제작 기록')
  await expect.poll(() => saved(root).make.amounts.find((amount) => amount.id === 'foe')).toMatchObject({ daysEach: 2, recorded: true })
  await shot(page, 'amount-lantern')
})

test('만들 일의 AI 후보를 골라 이번 칸에 넣는다', async () => {
  nextAnswer(fakeDir(root), 'ok')
  const opened = await openAmount(root, '장마 세탁소', { width: 1280, height: 800 })
  app = opened.app
  const { page } = opened
  await page.getByRole('button', { name: '작업 AI 후보' }).click()
  await page.getByRole('button', { name: '보내고 후보 받기' }).click()
  await expect(page.locator('.ai-dock .waiting')).toHaveCount(0)
  await expect(page.locator('.ai-dock .ghost')).toHaveCount(3)
  await shot(page, 'amount-ai-1280')
  const cards = page.getByRole('region', { name: '이번 게임', exact: true }).locator('.when-card')
  const before = await cards.count()
  await page.locator('.ai-dock .ghost').first().getByRole('button', { name: '고르기' }).click()
  await expect(cards).toHaveCount(before + 1)
})

test('빈 기획에서는 날짜를 지어내지 않고 다음에 정할 것 하나만 권한다', async () => {
  const opened = await launch(root)
  app = opened.app
  const { page } = opened
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('.firsts button').first().click()
  await page.getByRole('textbox').first().fill('빗자루로 쓸어 담기')
  await page.getByRole('button', { name: '퍼즐' }).click()
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await toAmount(page)
  await expect(end(page)).toContainText('추가하면 예상 완료일이 표시됩니다.')
  await expect(end(page)).not.toContainText('년')
  await expect(page.locator('.lead .next')).toHaveCount(1)
  await expect(page.locator('.uncounted')).toHaveCount(0)
  await shot(page, 'amount-blank')
})
