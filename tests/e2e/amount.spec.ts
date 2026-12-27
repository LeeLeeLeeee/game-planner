import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../../src/shared/api'
import type { GameAsset } from '../../src/shared/game'
import { SCREENS } from '../../src/shared/screens'
import type { Amount, Plan } from '../../src/shared/plan'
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

async function openOldTools(values: Partial<Amount>, extra = 0) {
  const plan = JSON.parse(readFileSync('resources/examples/hunt/plan.json', 'utf8')) as Plan
  const tools = plan.sets[0].items
  for (let i = 0; i < extra; i++) tools.push({ ...tools[0], id: `t${9 + i}`, name: `추가 도구 ${i + 1}` })
  const amounts = plan.make.amounts.map((one) => one.id === 'item' ? { ...one, ...values } : one)
  const old = JSON.stringify({ ...plan, title: '옛 기획', make: { ...plan.make, amounts } })
  mkdirSync(join(root, 'old'))
  const file = join(root, 'old', 'plan.json')
  writeFileSync(file, old)
  const opened = await launch(root)
  app = opened.app
  const { page } = opened
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('.plan', { hasText: '옛 기획' }).click()
  await toBoard(page)
  return { page, file, old }
}

test('이름을 눌러 정하거나 완료를 표시하면 안 정한 수부터 쓰고 새 빈칸은 비워 둔다', async () => {
  const { page } = await openOldTools({ done: 3, doneIds: ['t1'], doneUnnamed: 2 })
  await toAmount(page)
  const row = page.getByRole('group', { name: '청소 도구', exact: true })
  const done = row.getByLabel('청소 도구 완료 개수')
  await expect(row).toContainText('2개는 어느 것인지 안 정함')
  await row.getByRole('button', { name: '물호스 완료로 정하기' }).click()
  await expect(row).toContainText('1개는 어느 것인지 안 정함')
  await expect(done).toHaveValue('3')
  await row.getByLabel('긴 집게', { exact: true }).click()
  await row.getByText('완료 표시').click()
  await expect(row).not.toContainText('어느 것인지 안 정함')
  await expect(done).toHaveValue('3')
  await row.getByRole('slider').press('ArrowRight')
  await expect(row.locator('.cell').last()).not.toHaveClass(/done/)
  await expect(done).toHaveValue('3')
  await row.getByLabel('바닥 왁스', { exact: true }).click()
  await row.getByText('완료 표시').click()
  await expect(done).toHaveValue('4')
  await expect.poll(() => saved(root).make.amounts.find(one => one.id === 'item')).toMatchObject({ done: 4, doneIds: ['t1', 't2', 't5', 't4'] })
})

test('완료 수만 고친 뒤 대걸레를 미루면 질문하고 아직이면 세 개를 유지한다', async () => {
  const { page } = await openOldTools({ done: 0 })
  await toAmount(page)
  const row = page.getByRole('group', { name: '청소 도구', exact: true })
  const done = row.getByLabel('청소 도구 완료 개수')
  await done.selectText()
  await done.press('3')
  await dragTo(page, row.getByLabel('대걸레'), page.locator('.when.is-next'))
  const question = page.getByRole('dialog', { name: '이 도구는 다 만들었나요?' })
  await expect(question).toBeVisible()
  await shot(page, 'P13-new-ask')
  await question.getByText('아직이에요').click()
  await expect(row).toContainText('8일')
  await expect.poll(() => saved(root).make.amounts.find((one) => one.id === 'item')).toMatchObject({ done: 3, doneIds: ['t2', 't3', 't4'] })
  await shot(page, 'P13-new-later')
})

for (const key of ['Enter', 'Tab']) test(`완료 수 10을 다 적고 ${key} 키를 누를 때 뒤쪽 아홉 표시를 유지한다`, async () => {
  const doneIds = Array.from({ length: 9 }, (_, i) => `t${i + 6}`)
  const { page, file, old } = await openOldTools({ doneIds, done: 9 }, 6)
  if (key === 'Enter') await toAmount(page)
  else await page.locator('.make').getByText('수정').click()
  const done = page.getByLabel('청소 도구 완료 개수')
  await done.selectText()
  await done.press('1')
  await expect(done).toHaveValue('1')
  if (key === 'Enter') {
    await expect(page.getByRole('group', { name: '청소 도구', exact: true }).locator('.cell.done')).toHaveCount(9)
    await shot(page, 'P13-typing')
  }
  await done.press('0')
  await expect(done).toHaveValue('10')
  expect(readFileSync(file, 'utf8') === old).toBe(true)
  await done.press(key)
  await expect.poll(() => saved(root).make.amounts.find((one) => one.id === 'item')).toMatchObject({ done: 10, doneIds: [...doneIds, 't1'] })
  await shot(page, `P13-done-${key}`)
})

test('개수를 한 글자씩 적어도 옛 기획의 완료 수가 돌아온다', async () => {
  const { page } = await openOldTools({ count: 12, done: 8 })
  await page.locator('.make').getByText('수정').click()
  const count = page.getByLabel('청소 도구 개수', { exact: true })
  const done = page.getByLabel('청소 도구 완료 개수')
  await count.selectText()
  await count.press('1')
  await expect(done).toHaveValue('1')
  const tools = () => saved(root).make.amounts.find(one => one.id === 'item')
  await expect.poll(tools).toMatchObject({ count: 1, done: 8 })
  await count.press('5')
  await expect(done).toHaveValue('8')
  await expect.poll(tools).toMatchObject({ count: 15, done: 8 })
  await shot(page, 'P13-count')
})

test('옛 앱에서 완료 수를 고치면 빼기도 다시 묻고 취소와 두 답을 구분한다', async () => {
  const { page, file, old } = await openOldTools({ done: 1, doneIds: ['t2', 't3', 't4'] })
  await page.locator('.rail button').nth(SCREENS.indexOf('items')).click()
  const remove = async () => {
    await page.locator('.item-card', { hasText: '대걸레' }).click()
    await page.getByRole('button', { name: '빼기', exact: true }).first().click()
  }
  const question = page.getByRole('dialog', { name: '이 도구는 다 만들었나요?' })
  await remove()
  await question.getByText('취소').click()
  expect(readFileSync(file, 'utf8')).toBe(old)
  await remove()
  await shot(page, 'P13-remove')
  await question.getByText('다 만들었어요').click()
  const tools = () => saved(root).make.amounts.find(one => one.id === 'item')
  await expect.poll(tools).toMatchObject({ done: 0, doneIds: ['t1'] })
  await page.getByRole('button', { name: '되돌리기' }).click()
  await remove()
  await question.getByText('아직이에요').click()
  await expect.poll(tools).toMatchObject({ done: 1, doneIds: ['t2'] })
})

test('옛 기획은 처음 미룰 때만 묻고 완료한 대걸레를 따라 표시가 돌아온다', async () => {
  const { page, file, old } = await openOldTools({ done: 1 })
  await toAmount(page)
  const row = page.getByRole('group', { name: '청소 도구', exact: true })
  const next = page.locator('.when.is-next')
  const now = page.locator('.when.is-now')
  await expect(row.locator('.cell.done')).toHaveAttribute('aria-label', '대걸레')
  expect(readFileSync(file, 'utf8')).toBe(old)
  await dragTo(page, row.getByLabel('낙엽 송풍기'), next)
  await page.getByRole('dialog', { name: '이 도구는 다 만들었나요?' }).getByText('아직이에요').click()
  await expect(row).toContainText('12일')
  await dragTo(page, next.locator('.when-card', { hasText: '낙엽 송풍기' }).locator('.grip'), now)
  await dragTo(page, row.getByLabel('대걸레'), next)
  await expect(row.locator('.cell.done')).toHaveCount(0)
  await expect(row).toContainText('14일')
  await expect.poll(() => saved(root).make.amounts.find((one) => one.id === 'item')).toMatchObject({ done: 0, doneIds: ['t1'] })
  await dragTo(page, next.locator('.when-card', { hasText: '대걸레' }).locator('.grip'), now)
  await expect(row.locator('.cell.done')).toHaveAttribute('aria-label', '대걸레')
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
