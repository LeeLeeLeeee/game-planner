import { _electron as electron, expect, test } from '@playwright/test'

test('앱이 뜨고 화면은 preload로만 파일에 닿는다', async () => {
  const app = await electron.launch({ args: ['.'] })
  const page = await app.firstWindow()
  await expect(page.locator('#root')).not.toBeEmpty()
  expect(await page.evaluate(() => [typeof window.planner.save, 'require' in window])).toEqual(['function', false])
  await app.close()
})
