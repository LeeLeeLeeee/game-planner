import type { Locator, Page } from '@playwright/test'

export async function centerOf(target: Locator): Promise<{ x: number; y: number }> {
  const box = await target.boundingBox()
  if (!box) throw new Error('화면에 없음')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** 진짜 마우스처럼 눌러서 조금씩 움직여 놓는다. `at`은 잡을 자리(왼쪽 위에서). */
export async function dragTo(page: Page, from: Locator, to: Locator | { x: number; y: number }, at?: { x: number; y: number }): Promise<void> {
  const box = await from.boundingBox()
  if (!box) throw new Error('끌 것이 화면에 없음')
  await page.mouse.move(box.x + (at?.x ?? box.width / 2), box.y + (at?.y ?? box.height / 2))
  await page.mouse.down()
  let end = 'boundingBox' in to ? await centerOf(to) : to
  await page.mouse.move(end.x, end.y, { steps: 10 })
  // 가장자리를 지나는 동안 칸이 굴러가면 놓을 자리도 움직인다. 바쁠수록 많이 굴러가므로 사람처럼 따라가서 놓는다.
  for (let tries = 0; 'boundingBox' in to && tries < 20; tries++) {
    const now = await centerOf(to)
    if (now.x === end.x && now.y === end.y) break
    end = now
    await page.mouse.move(end.x, end.y)
  }
  await page.mouse.up()
}

/** 보면서 끄는 사람처럼 천천히 옮긴다. */
export async function slowly(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12)
    await page.waitForTimeout(50)
  }
}
