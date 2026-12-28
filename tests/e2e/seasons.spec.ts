import { expect, test } from '@playwright/test'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { blankPlan } from '../../src/shared/blank'
import { addPiece } from '../../src/shared/edit'
import { planSchema } from '../../src/shared/plan'
import { launch, makeRoot, toBoard } from './launch'

test('날짜를 넣기 전에도 심는 철을 보고 계절 삭제를 한 번에 되돌린다', async () => {
  const root = makeRoot()
  const file = join(root, 'wind', 'plan.json')
  mkdirSync(join(root, 'wind'))
  const farm = blankPlan({ first: 'play', text: '바람밭', genres: ['farming'] }, new Date())
  farm.title = '바람밭'
  const { plan } = addPiece(farm, 'item', { name: '별무' })
  const original = JSON.stringify(planSchema.parse(plan), null, 2) + '\n'
  writeFileSync(file, original)
  const saved = () => readFileSync(file, 'utf8')
  const { page, app } = await launch(root)
  try {
    await page.getByText('바람밭', { exact: true }).first().click()
    await toBoard(page)
    const rail = (name: string) => page.locator('.rail').getByRole('button', { name, exact: true }).click()
    const card = page.locator('.item-card', { hasText: '별무' })
    const pick = (name: string) => page.getByRole('group', { name: '심는 철' }).getByRole('button', { name, exact: true })
    await rail('작물, 이웃')
    await card.click()
    await pick('가을').click()
    await pick('봄').click()
    await rail('레벨과 난이도')
    await expect(page.locator('.season-items').filter({ hasText: '별무' })).toHaveCount(2)
    await expect(page.getByText('심을 것 없음')).toHaveCount(2)
    const fall = page.getByRole('textbox', { name: '계절 이름' }).nth(2)
    await fall.fill('추수철')
    await fall.press('Enter')
    await expect.poll(saved).toContain('추수철')
    const renamed = saved()
    await page.getByRole('button', { name: '추수철 빼기' }).click()
    await expect.poll(saved).not.toContain(farm.level.seasons[2].id)
    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect.poll(saved).toBe(renamed)
    await rail('작물, 이웃')
    if (!await pick('추수철').isVisible()) await card.click()
    await expect(pick('추수철')).toHaveAttribute('aria-pressed', 'true')
    await pick('추수철').click()
    await pick('봄').click()
    await expect.poll(saved).not.toContain('seasonIds')
    await rail('레벨과 난이도')
    await expect(page.locator('.season-items')).toHaveCount(0)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
