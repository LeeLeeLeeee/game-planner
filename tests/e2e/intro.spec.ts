import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { rmSync } from 'node:fs'
import { launch, makeRoot, toBoard } from './launch'
import { dragTo } from './mouse'

async function openIntro(root: string, name: string): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  opened.page.setDefaultTimeout(5_000)
  await opened.page.setViewportSize({ width: 1440, height: 900 })
  await opened.page.locator('.examples .plan', { hasText: name }).click()
  await toBoard(opened.page)
  await opened.page.locator('.rail').getByRole('button', { name: '소개와 재미' }).click()
  return opened
}

test('고리의 칸에 끌어 잇고, 칸을 끌어 바꾸면 이은 것도 따라가고, 되돌린다', async () => {
  const root = makeRoot()
  const { app, page } = await openIntro(root, '첫차 전까지')
  const cell = (key: string) => page.locator(`.fun-cell[data-drop-id="${key}"]`)
  const chip = (name: string) => page.locator('.world-tray').getByRole('button', { name, exact: true })
  await dragTo(page, chip('대걸레'), cell('act:lp0').locator('.node'))
  await expect(cell('act:lp0').locator('.cell-link')).toContainText('대걸레')

  // 칸을 고르면 누르기만 해도 그 칸에 이어진다.
  await cell('gain:lp1').locator('.grip').click()
  await chip('물호스').click()
  await expect(cell('gain:lp1').locator('.cell-link')).toContainText('물호스')
  await cell('change:lp1').locator('.grip').click()
  await expect(cell('change:lp1').locator('.node')).toHaveClass(/\bon\b/)
  await cell('change:lp1').locator('[contenteditable]').first().click()
  await expect(cell('change:lp1').locator('.node')).toHaveClass(/\bon\b/)
  await cell('change:lp1').locator('.grip').click()
  await expect(page.locator('.fun-cell .node.on')).toHaveCount(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/intro-linked.png`, scale: 'css' })

  await dragTo(page, cell('act:lp0').locator('.grip'), cell('change:lp1').locator('.node'))
  await expect(cell('change:lp1')).toContainText('떼를 끌고 돈다')
  await expect(cell('change:lp1')).toContainText('대걸레')
  await expect(cell('act:lp0')).toContainText('도구 둘이 맞물린다')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(cell('act:lp0')).toContainText('떼를 끌고 돈다')
  await expect(cell('act:lp0')).toContainText('대걸레')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('시간의 눈금을 끌고, 비슷한 게임을 적고, 안 만들 것을 다른 칸으로 옮긴다', async () => {
  const root = makeRoot()
  const { app, page } = await openIntro(root, '마지막 등불')
  const knob = page.getByRole('slider', { name: '1회 플레이' })
  await knob.scrollIntoViewIfNeeded()
  const stop = page.locator('.ruler-stop', { hasText: '자기 전' }).first()
  await dragTo(page, knob, stop)
  await expect(knob).toHaveAttribute('aria-valuenow', '60')
  await page.keyboard.press('Tab')
  await knob.press('ArrowRight')
  await expect(knob).toHaveAttribute('aria-valuenow', '90')
  const session = page.getByLabel('1회 플레이 직접 입력')
  await session.fill('3.5')
  await expect(knob).toHaveAttribute('aria-valuetext', '3분 30초')
  await session.selectText()
  await session.pressSequentially('0.25')
  await expect(knob).toHaveAttribute('aria-valuetext', '15초')

  await page.getByRole('button', { name: '비슷한 게임 추가' }).click()
  await page.keyboard.type('Celeste')
  await page.keyboard.press('Enter')
  await expect(page.locator('.overlap')).toHaveCount(2)

  const item = page.locator('.bin-item', { hasText: '상점과 돈' })
  await item.scrollIntoViewIfNeeded()
  await dragTo(page, item.locator('.grip'), page.locator('[data-drop-id="next"]'))
  await expect(page.locator('[data-drop-id="next"]')).toContainText('상점과 돈')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('빈 기획에서는 다음에 적을 칸 하나만 빛나고, 이 화면에서 Enter로 이어 적는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('벽을 밀어 길을 낸다')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await page.locator('.rail').getByRole('button', { name: '소개와 재미' }).click()
  await expect(page.locator('.intro-main .asked')).toHaveCount(1)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/intro-blank.png` })
  await page.locator('.lead .next').click()
  await page.keyboard.type('길을 잃은 우체부가')
  await page.keyboard.press('Enter')
  await page.keyboard.type('비탈이 자꾸 무너진다')
  await page.keyboard.press('Enter')
  await expect(page.locator('main.intro-work')).toBeVisible()
  await expect(page.locator('.sentence .say')).toContainText('비탈이 자꾸 무너진다')
  await expect(page.locator('.fun .asked')).toBeFocused()
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('이 게임에 없는 고리는 빼 두고, 되살리면 적은 것과 이은 것이 돌아온다', async () => {
  const root = makeRoot()
  const { app, page } = await openIntro(root, '장마 세탁소')
  const why = page.locator('.why', { hasText: '한 철' })
  await why.hover()
  await why.getByRole('button', { name: '이 루프 빼기' }).click()
  await expect(page.locator('.fun .ring')).toHaveCount(2)
  await expect(page.locator('.no-loop')).toContainText('한 철')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/intro-no-loop.png`, scale: 'css' })
  await page.locator('.no-loop').getByRole('button', { name: '되살리기' }).click()
  await expect(page.locator('.fun .ring')).toHaveCount(3)
  await expect(page.locator('.fun')).toContainText('장부를 덮는다')
  await expect(why.locator('.why-links')).toBeVisible()
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('네 장르의 보기에서 화면이 옆으로 넘치지 않는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  for (const name of ['첫차 전까지', '마지막 사전', '장마 세탁소', '마지막 등불']) {
    await page.locator('.examples .plan', { hasText: name }).click()
    await toBoard(page)
    await page.locator('.rail').getByRole('button', { name: '소개와 재미' }).click()
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 })
      await expect.poll(() => page.locator('.intro-main').evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThan(2)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/intro-${name.replaceAll(' ', '')}-${width}.png` })
    }
    if (process.env.SHOTS) {
      await page.locator('.intro-main').evaluate((box) => box.scrollTo(0, box.scrollHeight))
      await page.screenshot({ path: `${process.env.SHOTS}/intro-${name.replaceAll(' ', '')}-low.png` })
    }
    await page.reload()
  }
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
