import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { rmSync } from 'node:fs'
import { launch, makeRoot, toBoard } from './launch'
import { dragTo } from './mouse'

async function openWorld(root: string): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  opened.page.setDefaultTimeout(5_000)
  await opened.page.setViewportSize({ width: 1280, height: 768 })
  await opened.page.locator('.examples .plan', { hasText: '마지막 사전' }).click()
  await toBoard(opened.page)
  await opened.page.locator('.rail').getByRole('button', { name: '세계관' }).click()
  return opened
}

test('오른쪽의 것을 끌거나 눌러 규칙에 잇고, 끊고, 되돌린다', async () => {
  const root = makeRoot()
  const { app, page } = await openWorld(root)
  const row = page.locator('.law-row').nth(1)
  const tray = page.locator('.world-tray')
  const chip = (name: string) => tray.getByRole('button', { name, exact: true })

  await dragTo(page, chip('윤슬'), row.locator('.law-play'))
  await expect(row.locator('.law-play')).toContainText('윤슬')
  // 이어진 것은 목록에서 물러난다.
  await expect(chip('윤슬')).toHaveCount(0)

  await row.locator('.law-card').click({ position: { x: 3, y: 5 } })
  await chip('갈무리').click()
  await expect(row.locator('.law-play')).toContainText('갈무리')
  await expect(page.locator('.lead-name')).toHaveText('이름을 잃은 물건은 안개가 되어 떠돈다')
  await tray.getByRole('searchbox').fill('윤')
  await expect(tray.locator('.tray-chip')).toHaveText(['윤슬'])
  await expect(chip('윤슬')).toHaveAttribute('aria-pressed', 'true')

  await row.getByRole('button', { name: '윤슬 끊기' }).click()
  await expect(row.locator('.law-play')).not.toContainText('윤슬')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(row.locator('.law-play')).toContainText('윤슬')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('과거 사건을 그 자리에서 적고, 규칙의 순서를 끌어 바꾸고, 빼면 보관함으로 간다', async () => {
  const root = makeRoot()
  const { app, page } = await openWorld(root)
  const rows = page.locator('.law-row')
  await rows.nth(1).getByRole('button', { name: /^과거 사건을 적거나/ }).click()
  await page.keyboard.type('부두가 잠겼다')
  await page.keyboard.press('Enter')
  await expect(rows.nth(1).locator('.past-card')).toContainText('부두가 잠겼다')
  // 이름 없이 그만두면 빈 조각과 이음이 남지 않는다.
  await rows.nth(1).getByRole('button', { name: '부두가 잠겼다 끊기' }).click()
  await rows.nth(1).getByRole('button', { name: /^과거 사건을 적거나/ }).click()
  await page.keyboard.press('Escape')
  await expect(rows.nth(1).getByRole('button', { name: /^과거 사건을 적거나/ })).toBeVisible()

  await dragTo(page, rows.nth(0).locator('.law-card'), rows.nth(2), { x: 4, y: 6 })
  await expect(rows.nth(2)).toContainText('적힌 낱말은')
  await rows.nth(2).locator('.law-card').click({ position: { x: 3, y: 5 } })
  await page.locator('.lead').getByRole('button', { name: '빼기' }).click()
  // 이어진 지난 일과 떨어진 「부두가 잠겼다」는 규칙이 될 자리로 남는다.
  await expect(page.locator('.law-card')).toHaveCount(2)
  await expect(page.getByRole('button', { name: '이 사건으로 생긴 규칙 적기' })).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^보관함/ })).toBeVisible()
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('장소에 지역을, 세력에 인물을 놓고, 가장자리로 끌면 목록이 따라 굴러간다', async () => {
  const root = makeRoot()
  const { app, page } = await openWorld(root)
  const tray = page.locator('.world-tray')
  const rock = page.locator('.place-card', { hasText: '굿바위' })
  await dragTo(page, tray.getByRole('button', { name: '미역 벼랑', exact: true }), rock)
  await expect(rock.locator('.link-chip')).toHaveText([/미역 벼랑/, /굿바위/])
  await rock.getByRole('button', { name: '미역 벼랑 끊기' }).click()
  await expect(rock.locator('.link-chip')).toHaveCount(1)

  // 세력은 아래에 가려 있다. 아래 가장자리에 대고 기다리면 나온다.
  const side = page.locator('.side-card').first()
  const main = page.locator('.world-main')
  await main.evaluate((box) => box.scrollTo(0, 0))
  await tray.getByRole('button', { name: '연결된 항목', exact: false }).click()
  const person = tray.getByRole('button', { name: '물질 할머니 순덕', exact: true })
  await person.scrollIntoViewIfNeeded()
  const box = await person.boundingBox()
  if (!box) throw new Error('인물이 목록에 없음')
  await page.mouse.move(box.x + 20, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(500, 760, { steps: 8 })
  await expect.poll(() => main.evaluate((one) => one.scrollHeight - one.clientHeight - one.scrollTop)).toBeLessThan(2)
  const at = await side.boundingBox()
  if (!at) throw new Error('세력이 보이지 않음')
  await page.mouse.move(at.x + 60, at.y + 20, { steps: 6 })
  await page.mouse.up()
  await expect(side).toContainText('물질 할머니 순덕')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('빈 기획에서 과거 사건부터 적고, 그 일에서 규칙을 만들고, 확신을 올리면 안 쓰인 것을 알린다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('벽을 밀어 길을 낸다')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await page.locator('.rail').getByRole('button', { name: '세계관' }).click()
  await page.getByRole('button', { name: '과거 사건부터 적기' }).click()
  await page.keyboard.type('종이 멈췄다')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '이 사건으로 생긴 규칙 적기' }).click()
  await page.keyboard.type('밤이 끝나지 않는다')
  await page.keyboard.press('Enter')
  const row = page.locator('.law-row')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('종이 멈췄다')
  await expect(row).toContainText('밤이 끝나지 않는다')
  await expect(row.locator('.bad-text')).toHaveCount(0)
  await row.locator('.conf').click()
  await expect(row.locator('.bad-text')).toContainText('아직 플레이에 쓰이지 않습니다')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
