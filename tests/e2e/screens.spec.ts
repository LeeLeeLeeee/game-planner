import { expect, test } from '@playwright/test'
import { rmSync } from 'node:fs'
import { launch, makeRoot, toBoard } from './launch'
import { dragTo } from './mouse'

test('왼쪽 줄, 판의 영역 이름, 「검토할 항목」에서 알맞은 화면으로 가고 고른 것이 남는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.locator('.examples .plan', { hasText: '마지막 사전' }).click()
  await toBoard(page)
  const rail = page.locator('.rail')
  await expect(rail.getByRole('button')).toHaveText(['기획 전체', '소개와 재미', '세계관', '이야기와 인물', '규칙과 성장', '낱말, 잊힌 것', '레벨과 난이도', '화면과 조작', '제작 분량', '만들기'])

  await page.locator('.law').first().click({ position: { x: 3, y: 8 } })
  const picked = await page.locator('.lead-name').innerText()
  for (const [link, screen] of [['세계관 ›', '.world'], ['인물 ›', '.story'], ['이야기 ›', '.story'], ['레벨과 난이도 ›', '.level']]) {
    await page.locator('.board').getByRole('button', { name: link, exact: true }).click()
    await expect(page.locator(`main${screen}`)).toBeVisible()
    if (screen !== '.level') await expect(page.locator('.lead-name')).toHaveText(picked)
    await rail.getByRole('button', { name: '기획 전체' }).click()
  }
  await page.getByRole('button', { name: '잊힌 것 자세히 짜기' }).click()
  await expect(page.locator('main.items')).toBeVisible()

  await page.getByRole('button', { name: /^검토할 항목/ }).click()
  await page.locator('.review', { hasText: '레벨에 배치 안 됨' }).click()
  await expect(page.locator('main.story')).toBeVisible()
  await expect(page.locator('.lead-name')).toHaveText('할머니가 내 이름을 묻는다')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('AI 후보는 부른 화면의 부른 영역에 나오고, 다른 화면에서 다시 누르면 옮겨 오고, 열린 채로 끌 수 있다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  page.setDefaultTimeout(5_000)
  await page.evaluate(() => localStorage.setItem('ai-told', '1'))
  await page.reload()
  await page.setViewportSize({ width: 1280, height: 768 })
  await page.locator('.examples .plan', { hasText: '마지막 사전' }).click()
  await toBoard(page)
  const rail = page.locator('.rail')
  const ai = (name: string) => page.getByRole('button', { name: `${name} AI 후보`, exact: true })
  await ai('세계의 규칙').click()
  await expect(page.locator('.ghost-name')).toHaveCount(3)

  await rail.getByRole('button', { name: '세계관' }).click()
  await expect(page.locator('.ai-dock')).toHaveCount(0)
  await ai('세계의 규칙').click()
  await expect(page.locator('#world-laws .ai-dock .ghost-name')).toHaveCount(3)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/world-ai.png`, scale: 'css' })
  // 띠가 열려 있어도 이을 것과 규칙이 그대로 보여 끌 수 있다.
  const row = page.locator('.law-row').nth(2)
  await row.scrollIntoViewIfNeeded()
  await dragTo(page, page.locator('.world-tray').getByRole('button', { name: '물때', exact: true }), row.locator('.law-play'))
  await expect(row).toContainText('물때')
  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(page.locator('.law-card')).toHaveCount(4)
  await expect(page.locator('.law-card.sel')).toBeInViewport()

  await rail.getByRole('button', { name: '이야기와 인물' }).click()
  await page.locator('.people .canvas-unit').first().click({ position: { x: 25, y: 8 } })
  await expect(page.locator('.people-body .detail')).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/story-person.png`, scale: 'css' })
  await page.locator('.lead').getByRole('button', { name: /AI 후보$/ }).click()
  await expect(page.locator('.people .ai-dock .ghost').first()).toBeVisible()
  await ai('이야기').click()
  await expect(page.locator('.scenes .ai-dock .ghost-name')).toHaveCount(3)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/story-ai.png`, scale: 'css' })
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
