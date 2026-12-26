import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { rmSync } from 'node:fs'
import { SCREENS } from '../../src/shared/screens'
import { fakeCalls } from '../fakeClaude'
import { fakeDir, launch, makeRoot, toBoard } from './launch'
import { dragTo } from './mouse'

const cell = (page: Page, name: string): Locator => page.getByRole('group', { name, exact: true })
const card = (within: Page | Locator, name: string): Locator => within.locator('.item-card', { hasText: name })
const unplaced = (page: Page): Locator => page.getByRole('region', { name: '미배치' })
const undo = async (page: Page): Promise<void> => {
  await expect(page.locator('.saved')).toHaveText('저장됨')
  await page.getByRole('button', { name: '되돌리기' }).click()
}

/** 이름이 적힌 곳을 잡고 진짜 마우스로 끌어 놓는다. */
async function drag(page: Page, from: Locator, to: Locator): Promise<void> {
  const [a, b] = [await from.locator('b').first().boundingBox(), await to.boundingBox()]
  if (!a || !b) throw new Error('화면에 없음')
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 6, { steps: 3 })
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 })
  await page.mouse.up()
}

async function openItems(title: string): Promise<{ app: ElectronApplication; page: Page; root: string }> {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 800))
  await page.evaluate(() => localStorage.setItem('ai-told', '1'))
  await page.reload()
  await page.locator('.examples .plan', { hasText: title }).click()
  await toBoard(page)
  await page.locator('.rail button').nth(SCREENS.indexOf('items')).click()
  return { app, page, root }
}
async function finish(app: ElectronApplication, root: string): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}

test('끌어서 칸을 옮기고, 자리를 비우고, 되돌린다', async () => {
  const { app, page, root } = await openItems('첫차 전까지')
  const [home, empty] = [cell(page, '바로 옆, 둥글게'), cell(page, '몇 걸음, 둥글게')]
  await expect(card(home, '대걸레')).toBeVisible()
  await drag(page, card(home, '대걸레'), empty)
  await expect(card(empty, '대걸레')).toBeVisible()
  // 끈 것은 고른 것이 아니다.
  await expect(page.locator('.lead-name')).toHaveCount(0)
  await undo(page)
  await expect(card(home, '대걸레')).toBeVisible()

  await drag(page, card(home, '대걸레'), unplaced(page))
  await expect(card(unplaced(page), '대걸레')).toBeVisible()
  await drag(page, card(unplaced(page), '대걸레'), cell(page, '화면 끝, 흩뿌려'))
  await expect(card(cell(page, '화면 끝, 흩뿌려'), '대걸레')).toBeVisible()
  await finish(app, root)
})

test('빈 칸을 눌러 그 칸에 더하고, 이름 없이 그만두면 남지 않고, 빼면 보관함에 간다', async () => {
  const { app, page, root } = await openItems('첫차 전까지')
  const empty = cell(page, '화면 끝, 흩뿌려')
  await empty.getByRole('button', { name: '화면 끝, 흩뿌려 칸에 추가' }).click()
  await page.keyboard.press('Enter')
  await expect(empty.locator('.item-card')).toHaveCount(0)
  await empty.getByRole('button', { name: '화면 끝, 흩뿌려 칸에 추가' }).click()
  await page.keyboard.type('제설기')
  await page.keyboard.press('Enter')
  await expect(card(empty, '제설기')).toBeVisible()
  await expect(page.locator('.lead-name')).toHaveText('제설기')

  const side = page.locator('.item-card.open')
  await side.getByRole('textbox', { name: '얻는 대신 무엇을 잃나요?' }).click()
  await page.keyboard.type('소리에 떼가 몰린다')
  await page.keyboard.press('Enter')
  await side.getByRole('button', { name: '어울리는 조합 추가' }).click()
  await side.getByRole('button', { name: '물호스', exact: true }).click()
  await expect(page.locator('.item-card:not(.open)', { hasText: '물호스' })).toHaveClass(/lit/)
  // 얻는 곳은 끌어 놓는다. 하나뿐이라 다른 곳을 놓으면 바뀐다.
  const home = side.getByRole('group', { name: '처음 얻는 구간' })
  const spots = page.locator('.unit-tray .tray-chip')
  await dragTo(page, spots.nth(1), side)
  await expect(home.getByRole('button', { name: / 빼기$/ })).toHaveCount(1)
  await spots.nth(2).press('Enter')
  await expect(home.getByRole('button', { name: `${await spots.nth(2).innerText()} 빼기` })).toBeVisible()
  await expect(home.getByRole('button', { name: / 빼기$/ })).toHaveCount(1)
  await expect(page.locator('.lead-links')).toContainText('연결 2개')
  await side.getByRole('button', { name: '물호스 빼기' }).click()
  await expect(page.locator('.lead-links')).toContainText('연결 1개')
  await expect(card(empty, '제설기')).toContainText('소리에 떼가 몰린다')

  await page.locator('.lead').getByRole('button', { name: '빼기' }).click()
  await expect(empty.locator('.item-card')).toHaveCount(0)
  await page.getByRole('button', { name: /^보관함/ }).click()
  await expect(page.locator('.drawer-row', { hasText: '제설기' })).toBeVisible()
  await finish(app, root)
})

test('칸과 기준을 고치고, 더하고, 빼도 물건은 남는다', async () => {
  const { app, page, root } = await openItems('첫차 전까지')
  await page.locator('.option-name', { hasText: '몇 걸음' }).getByRole('textbox').click()
  await page.keyboard.press('Meta+a')
  await page.keyboard.type('서너 걸음')
  await page.keyboard.press('Enter')
  await expect(card(cell(page, '서너 걸음, 한 줄로'), '물호스')).toBeVisible()

  await page.getByRole('button', { name: '세로 칸 추가' }).click()
  await page.keyboard.type('제자리')
  await page.keyboard.press('Enter')
  await expect(cell(page, '바로 옆, 제자리')).toBeVisible()

  await page.locator('.option-name', { hasText: '한 줄로' }).hover()
  await page.getByRole('button', { name: '칸 「한 줄로」 빼기' }).click()
  await expect(unplaced(page).locator('.item-card')).toHaveCount(3)
  await expect(page.locator('.item-card')).toHaveCount(8)

  await page.locator('.axis-menu', { hasText: '가로' }).getByRole('button', { name: '바꾸기' }).click()
  await page.locator('.axis-row', { hasText: '언제 좋나' }).getByRole('button').first().click()
  await expect(cell(page, '처음 5분, 둥글게')).toContainText('대걸레')
  for (const name of ['언제 좋나', '닿는 거리', '나가는 모양']) {
    await page.locator('.axis-menu', { hasText: '가로' }).getByRole('button', { name: '바꾸기' }).click()
    await page.getByRole('button', { name: `기준 「${name}」 빼기` }).click()
    await page.keyboard.press('Escape')
  }
  await expect(page.locator('.item-grid')).toHaveCount(0)
  await expect(page.locator('.item-card')).toHaveCount(8)
  await page.locator('.axis-hint').getByRole('button', { name: '얼마나 자주 쓰나' }).click()
  await expect(unplaced(page).locator('.item-card')).toHaveCount(8)
  await undo(page)
  await expect(page.locator('.plain-cards .item-card')).toHaveCount(8)
  await finish(app, root)
})

test('목록을 더하고, 다른 화면에 다녀와도 보던 목록에 머문다', async () => {
  const { app, page, root } = await openItems('첫차 전까지')
  await page.getByTitle('목록 추가').click()
  await page.keyboard.type('간식')
  await page.locator('.new-set').getByRole('button', { name: /^얻거나 고르는 것/ }).click()
  await expect(page.locator('.segments .on')).toHaveText('간식 0')
  await page.getByRole('button', { name: '첫 간식 적기' }).click()
  await page.keyboard.type('식은 어묵')
  await page.keyboard.press('Enter')
  await expect(page.locator('.segments .on')).toHaveText('간식 1')
  await page.locator('.lead').getByRole('button', { name: '닫기' }).click()
  await page.getByRole('button', { name: '레벨과 난이도', exact: true }).click()
  await page.locator('.rail button').nth(SCREENS.indexOf('items')).click()
  await expect(page.locator('.segments .on')).toHaveText('간식 1')
  await finish(app, root)
})

test('행동으로 나눈 격자에서 적을 옮기면 요구하는 행동도 바뀐다', async () => {
  const { app, page, root } = await openItems('마지막 등불')
  await page.locator('.segments').getByRole('button', { name: /^적/ }).click()
  const to = cell(page, '벽 오르기, 가볍게')
  await drag(page, card(page, '물때 거머리'), to)
  await expect(page.locator('.toast')).toContainText('요구하는 행동도 「벽 오르기」로')
  await card(to, '물때 거머리').click()
  const tested = page.getByRole('group', { name: '요구하는 행동' })
  await expect(tested.getByRole('button', { name: '벽 오르기 빼기' })).toBeVisible()
  await dragTo(page, page.locator('.unit-tray').getByRole('button', { name: '베기', exact: true }), page.locator('.item-card.open'))
  await expect(card(cell(page, '베기, 가볍게'), '물때 거머리')).toBeVisible()
  await finish(app, root)
})

test('빈 칸에서 부른 AI 후보는 그 칸에 들어가고, 띠가 떠 있어도 끌 수 있다', async () => {
  const { app, page, root } = await openItems('첫차 전까지')
  const empty = cell(page, '몇 걸음, 둥글게')
  await empty.hover()
  await page.getByRole('button', { name: '몇 걸음, 둥글게 칸 AI 후보' }).click()
  await expect(page.locator('.ghost-name')).toHaveCount(3)
  await expect(page.locator('.ai-title')).toHaveText('청소 도구 추가: 「몇 걸음, 둥글게」 칸')
  expect(fakeCalls(fakeDir(root))[0].text).toContain('「닿는 거리」 기준에서 「몇 걸음」')
  // 띠는 격자를 아래로 밀 뿐이라 칸을 가리지 않는다.
  await drag(page, card(page, '안내 방송'), cell(page, '바로 옆, 둥글게'))
  await expect(card(cell(page, '바로 옆, 둥글게'), '안내 방송')).toBeVisible()

  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(card(empty, '가짜 name 1-1')).toBeVisible()
  await expect(page.locator('.lead .conf')).toHaveText('구상 중')
  await undo(page)
  await expect(empty.locator('.item-card')).toHaveCount(0)
  await finish(app, root)
})

test('자판만으로 칸을 옮기고, 이어서 옮긴 것은 한 번에 되돌린다', async () => {
  const { app, page, root } = await openItems('첫차 전까지')
  await card(page, '대걸레').focus()
  await page.keyboard.press('ArrowRight')
  await expect(card(cell(page, '몇 걸음, 둥글게'), '대걸레')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await expect(card(cell(page, '화면 끝, 한 줄로'), '대걸레')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(card(unplaced(page), '대걸레')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(card(cell(page, '바로 옆, 흩뿌려'), '대걸레')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.side-place')).toContainText('현재 위치는 「바로 옆, 흩뿌려」')
  await undo(page)
  await expect(card(cell(page, '바로 옆, 둥글게'), '대걸레')).toBeVisible()
  await finish(app, root)
})

test('장르 없는 빈 기획은 그냥 목록으로 시작하고, 셋을 적으면 나눌 기준을 권한다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('우산으로 빗방울을 튕긴다')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await page.locator('.rail button').nth(SCREENS.indexOf('items')).click()
  await expect(page.locator('.item-grid')).toHaveCount(0)
  await page.getByRole('button', { name: '첫 아이템 적기' }).click()
  for (const [i, name] of ['우산', '장화', '양동이'].entries()) {
    if (i) await page.getByRole('button', { name: '+ 항목 추가' }).click()
    await expect(page.locator('.axis-hint')).toHaveCount(i === 2 ? 1 : 0)
    await page.keyboard.type(name)
    await page.keyboard.press('Enter')
  }
  await page.locator('.axis-hint').getByRole('button', { name: '언제 쓰나' }).click()
  await expect(unplaced(page).locator('.item-card')).toHaveText([/^우산/, /^장화/, /^양동이/])
  await drag(page, card(unplaced(page), '장화'), cell(page, '중간'))
  await expect(card(cell(page, '중간'), '장화')).toBeVisible()
  await finish(app, root)
})
