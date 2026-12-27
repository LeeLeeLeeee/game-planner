import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { rmSync } from 'node:fs'
import { launch, makeRoot, toBoard } from './launch'
import { centerOf, dragTo } from './mouse'

const shot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, scale: 'css' })
}
const toRules = (page: Page): Promise<void> => page.locator('.rail').getByRole('button', { name: '규칙과 성장' }).click()
const card = (page: Page, name: string) => page.locator('.rule-field .canvas-unit', { has: page.locator('header', { hasText: name }) })

async function openRules(root: string, name: string): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  opened.page.setDefaultTimeout(5_000)
  await opened.page.setViewportSize({ width: 1440, height: 900 })
  await opened.page.locator('.examples .plan', { hasText: name }).click()
  await toBoard(opened.page)
  await toRules(opened.page)
  return opened
}

test('카드에서 카드로 끌어 화살표를 잇고, 들어오기만 하면 알리고, 적을 나감에 놓으면 그친다', async () => {
  const root = makeRoot()
  const { app, page } = await openRules(root, '마지막 등불')
  const board = await page.locator('.rule-field').boundingBox()
  if (!board) throw new Error('판이 없음')
  await dragTo(page, page.locator('.rule-kinds button', { hasText: '자원' }), { x: board.x + board.width * 0.42, y: board.y + board.height * 0.52 })
  await page.keyboard.type('기름')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  const fire = card(page, '기름')
  await card(page, '켠 화로는 남는다').hover()
  await dragTo(page, card(page, '켠 화로는 남는다').locator('.handle.w'), fire)
  await page.keyboard.type('화로마다 하나')
  await page.keyboard.press('Enter')
  await expect(page.locator('.flow-note', { hasText: '화로마다 하나' })).toBeVisible()
  // 종류 이름이 다른 모양과 겹쳐 카드가 선에서 밀려나지 않는다.
  expect(await page.locator('.rule-card').evaluateAll((cards) => cards.every((one) => getComputedStyle(one).marginTop === '0px'))).toBe(true)
  await expect(fire.locator('[data-drop="flow-in"]')).toContainText('켠 화로는 남는다')
  await expect(fire.locator('[data-drop="flow-out"]')).toHaveClass(/warn/)
  await page.keyboard.press('Escape')
  await shot(page, 'rules-one-way')
  await page.locator('.rail').getByRole('button', { name: '기획 전체' }).click()
  await page.getByRole('button', { name: /^검토할 항목/ }).click()
  await expect(page.getByText('「기름」의 사용처가 없음').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await toRules(page)

  await page.locator('.rules-side .tray-chip').first().scrollIntoViewIfNeeded()
  const chip = page.locator('.rules-side .tray-chip', { hasText: '등불 던지기' })
  await dragTo(page, chip, fire.locator('[data-drop="flow-out"]'))
  await expect(fire.locator('[data-drop="flow-out"]')).toContainText('등불 던지기')
  await expect(fire.locator('.warn')).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(fire.locator('[data-drop="flow-out"]')).toHaveClass(/warn/)
  await fire.hover()
  await dragTo(page, fire.locator('.handle.e'), card(page, '켠 화로는 남는다'))
  const amounts = page.locator('.flow-note', { hasText: '화로마다 하나' }).getByRole('textbox')
  await expect(amounts.nth(1)).toBeFocused()
  await page.keyboard.insertText('되팔면 반')
  await page.keyboard.press('Enter')
  await expect(amounts).toHaveText(['화로마다 하나', '되팔면 반'])
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(amounts).toHaveText(['화로마다 하나', ''])
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('없는 종류를 판에 끌어다 놓아 적고, 성장을 레벨로 끌어 얻는 때를 정한다', async () => {
  const root = makeRoot()
  const { app, page } = await openRules(root, '마지막 등불')
  const kind = page.locator('.rule-kinds button', { hasText: '시간' })
  await expect(kind).not.toHaveClass(/has/)
  const field = await page.locator('.rule-field').boundingBox()
  if (!field) throw new Error('판이 없음')
  const spot = { x: field.x + field.width * 0.42, y: field.y + field.height * 0.5 }
  await dragTo(page, kind, spot)
  await page.keyboard.type('동이 틀 때까지')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(page.locator('.grown')).toHaveCount(0)
  const made = await centerOf(card(page, '동이 틀 때까지'))
  expect(Math.hypot(made.x - spot.x, made.y - spot.y)).toBeLessThan(12)

  const column = page.locator('.growth-column').nth(1)
  await column.scrollIntoViewIfNeeded()
  await dragTo(page, page.locator('.openings .gain-card', { hasText: '첫 특성' }).locator('.grip'), column)
  await expect(column).toContainText('첫 특성')
  await shot(page, 'rules-growth')
  await dragTo(page, column.locator('.gain-card', { hasText: '첫 특성' }).locator('.grip'), page.locator('.growth-loose'))
  await expect(column).not.toContainText('첫 특성')
  const lamp = page.locator('.openings .gain-card', { hasText: '등불 던지기' })
  await expect(lamp).toHaveCount(1)
  await lamp.locator('[contenteditable]').fill('등불 멀리 던지기')
  await page.keyboard.press('Enter')
  await expect(page.locator('.openings .gain-card', { hasText: '등불 멀리 던지기' })).toHaveCount(1)
  await expect(page.locator('.rules-side .tray-chip', { hasText: '등불 멀리 던지기' })).toHaveCount(1)
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('빈 기획과 네 장르의 보기에서 옆으로 넘치지 않고, 빈 판은 다음에 할 것 하나만 말한다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  page.setDefaultTimeout(5_000)
  const fits = async (name: string): Promise<void> => {
    await toRules(page)
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 })
      await expect.poll(() => page.locator('.rules-main').evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThan(2)
      await shot(page, `rules-${name}-${width}`)
    }
  }
  for (const name of ['첫차 전까지', '마지막 사전', '장마 세탁소', '마지막 등불']) {
    await page.locator('.examples .plan', { hasText: name }).click()
    await toBoard(page)
    await fits(name.replaceAll(' ', ''))
    await page.reload()
  }
  await page.getByRole('button', { name: /^비주얼/ }).click()
  await page.keyboard.type('물에 잠긴 운동장과 노란 부표')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await fits('빈기획')
  await expect(page.locator('.rule-empty')).toBeVisible()
  await expect(page.locator('.lead')).toContainText('한 줄 소개')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('이름만 같은 옛 성장은 단추를 눌러야 하나가 되고, 되돌리면 다시 둘이다', async () => {
  const root = makeRoot()
  const { app, page } = await openRules(root, '마지막 등불')
  await page.getByRole('button', { name: '성장 추가' }).click()
  await page.keyboard.type('구르기')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  const join = page.locator('.openings .gain-card', { hasText: '구르기' }).getByRole('button', { name: '하나로 합치기' })
  await expect(join).toBeVisible()
  await shot(page, 'rules-same')
  await join.click()
  await expect(join).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(join).toBeVisible()
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
