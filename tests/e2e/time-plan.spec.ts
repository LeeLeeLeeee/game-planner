import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { launch, makeRoot, toBoard } from './launch'

async function saveBrief(app: ElectronApplication, page: Page, path: string) {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath })
  }, path)
  await page.getByRole('button', { name: '내보내기' }).click()
  await page.getByRole('button', { name: '파일로 저장' }).click()
  await expect.poll(() => existsSync(path)).toBe(true)
  return readFileSync(path, 'utf8')
}

test('한 판을 줄여 구간 밖이 된 시점과 승리 조건을 검토하고 기획서에 반영한다', async ({}, info) => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  try {
    page.setDefaultTimeout(5000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.examples .plan', { hasText: '첫차 전까지' }).click()
    await toBoard(page)
    await page.locator('.rail').getByRole('button', { name: '레벨과 난이도' }).click()
    const grips = page.locator('.stretch[role=slider]')
    await expect(grips).toHaveCount(9)
    for (const [index, count] of [1, 1, 2, 1, 2, 2, 1].entries()) {
      for (let i = 0; i < count; i++) await grips.nth(index).press('ArrowLeft')
    }
    await page.getByRole('button', { name: '승강기 점검 선택 횟수 줄이기' }).click()
    const review = page.getByRole('button', { name: /^검토할 항목/ })
    await review.click()
    await expect(page.locator('.review', { hasText: '구간 밖' })).toHaveCount(2)
    await expect(page.locator('.review', { hasText: '승리 조건' })).toContainText('한 판은 15분')
    await page.screenshot({ path: info.outputPath('review.png') })
    await page.locator('.review', { hasText: '도구끼리 맞물림' }).click()
    await expect(page.locator('.gain-card .bad-text')).toHaveText(['실제 구간 3~5분', '실제 구간 7.5~9.5분'])
    await page.screenshot({ path: info.outputPath('growth.png') })
    const correct = async (field: string, value: string) => {
      const box = page.locator(`[data-field="${field}"]`).first()
      await box.fill(value)
      await box.blur()
    }
    await correct('g2:at', '4분')
    await review.click()
    await page.locator('.review', { hasText: '도구 여섯 칸' }).click()
    await correct('g3:at', '9분')
    await review.click()
    await page.locator('.review', { hasText: '승리 조건' }).click()
    await correct('y6:line', '15분을 버티면 이긴다')
    await review.click()
    await expect(page.locator('.review', { hasText: /구간 밖|승리 조건/ })).toHaveCount(0)
    await page.keyboard.press('Escape')
    const path = info.outputPath('short.md')
    const brief = await saveBrief(app, page, path)
    expect(brief).toMatch(/### 4\. 승강기 점검[^#]*도구 고르기 0회/)
    expect(brief).toContain('15분을 버티면 이긴다')
    expect(brief).toMatch(/도구끼리 맞물림.*4분/)
    expect(brief).toMatch(/도구 여섯 칸이 다 참.*9분/)
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('단골 규칙을 재미 루프의 다음 칸으로 옮기면 기획서의 연결도 옮겨 간다', async ({}, info) => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  try {
    page.setDefaultTimeout(5000)
    await page.locator('.examples .plan', { hasText: '장마 세탁소' }).click()
    await toBoard(page)
    await page.locator('.rail').getByRole('button', { name: '소개와 재미' }).click()
    for (const [part, label] of [['gain', '약속한 날에 돌려준다'], ['change', '손님이 한마디 더 한다']]) {
      const cell = page.locator(`.fun-cell[data-drop-id="${part}:lp1"]`)
      await page.keyboard.press('Escape')
      await cell.locator('.grip').click()
      await expect(page.locator('.world-tray p').first()).toContainText(label)
      if (part === 'change') await page.getByRole('button', { name: /^연결된 항목 [0-9]+개/ }).click()
      await page.locator('.world-tray').getByRole('button', { name: '단골', exact: true }).click()
      await expect(cell).toContainText('단골')
      await page.screenshot({ path: info.outputPath(`${part}.png`) })
      const brief = await saveBrief(app, page, info.outputPath(`${part}.md`))
      expect(brief).toContain(`하루 · ${label} → 단골`)
      expect(brief).toContain('하루 전체 → 약속한 날')
    }
  } finally {
    await app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
