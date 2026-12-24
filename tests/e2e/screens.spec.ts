import { expect, test } from '@playwright/test'
import { rmSync } from 'node:fs'
import { launch, makeRoot } from './launch'

test('왼쪽 줄, 판의 영역 이름, 「다시 볼 것」에서 알맞은 화면으로 가고 고른 것이 남는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.locator('.examples .plan', { hasText: '마지막 사전' }).click()
  const rail = page.locator('.rail')
  await expect(rail.getByRole('button')).toHaveText(['기획 전체', '세계관', '이야기와 인물', '낱말, 잊힌 것', '레벨과 난이도'])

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

  await page.getByRole('button', { name: /^다시 볼 것/ }).click()
  await page.locator('.review', { hasText: '레벨 어디에도 없음' }).click()
  await expect(page.locator('main.story')).toBeVisible()
  await expect(page.locator('.lead-name')).toHaveText('할머니가 내 이름을 묻는다')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
