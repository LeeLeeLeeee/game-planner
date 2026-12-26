import { expect, test, type Locator } from '@playwright/test'
import { rmSync } from 'node:fs'
import { launch, makeRoot, toBoard } from './launch'
import { slowly } from './mouse'

/** 잡을 자리. 가운데는 글을 고치는 칸일 수 있어 왼쪽 위 모서리를 잡는다. */
async function cornerOf(piece: Locator): Promise<{ x: number; y: number }> {
  const at = await piece.boundingBox()
  if (!at) throw new Error('집을 것이 없음')
  return { x: at.x + 4, y: at.y + 4 }
}
const scrollOf = (box: Locator): Promise<number> => box.evaluate((one) => one.scrollTop)

/** `inside`: 칸 안에서 집는 것. 아니면 옆이나 아래의 목록에서 가져온다. */
const SCREENS = [
  { screen: '기획 전체', example: '첫차 전까지', box: '.board-scroll', piece: '.board-scroll .item[data-drop]', inside: true, height: 440 },
  { screen: '소개와 재미', example: '마지막 등불', box: '.intro-main', piece: '.world-tray .tray-chip', inside: false, height: 530 },
  { screen: '세계관', example: '마지막 사전', box: '.world-main', piece: '.world-tray .tray-chip', inside: false, height: 530 },
  { screen: '규칙과 성장', example: '마지막 등불', box: '.rules-main', piece: '.rules-side .tray-chip', inside: false, height: 530 },
  { screen: '아이템', example: '첫차 전까지', box: '.grid-scroll', piece: '.grid-scroll .item-card', inside: true, height: 530 },
  { screen: '화면과 조작', example: '마지막 등불', box: '.look-main', piece: '.look-main .action-chip .grip', inside: true, height: 530 },
  { screen: '제작 분량', example: '마지막 사전', box: '.work-body', piece: '.amount-row .cell.named', inside: true, height: 530 }
]

for (const { screen, example, box: boxName, piece: pieceName, inside, height } of SCREENS) {
  test(`${screen}: 가장자리에서 안으로 천천히 끌어도 보던 것이 밀리지 않는다`, async () => {
    const root = makeRoot()
    const { app, page } = await launch(root)
    page.setDefaultTimeout(5_000)
    await page.setViewportSize({ width: 1280, height })
    await page.locator('.examples .plan', { hasText: example }).click()
    await toBoard(page)
    await page.locator('.rail button').filter({ hasText: screen === '아이템' ? '분실물 떼' : screen }).click()
    const box = page.locator(boxName)
    const piece = page.locator(pieceName).last()
    const at = await box.boundingBox()
    if (!at) throw new Error('칸이 없음')
    const edge = at.y + at.height - 20
    if (inside) {
      // 집을 것을 아래 가장자리에 둔다.
      const { y } = await cornerOf(piece)
      await box.evaluate((one, by) => one.scrollBy(0, by), y - edge)
    } else await piece.scrollIntoViewIfNeeded()
    const before = await scrollOf(box)
    expect(await box.evaluate((one) => one.scrollHeight - one.clientHeight - one.scrollTop)).toBeGreaterThan(20)
    const from = await cornerOf(piece)
    if (inside) expect(Math.abs(from.y - edge)).toBeLessThan(2)

    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    const enter = inside ? from : { x: at.x + at.width + 10, y: edge }
    if (!inside) await page.mouse.move(enter.x, enter.y, { steps: 4 })
    await slowly(page, enter, { x: at.x + at.width / 2, y: at.y + at.height / 2 })
    await expect(page.locator('body')).toHaveClass(/dragging/)
    expect(await scrollOf(box)).toBe(before)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await app.close()
    rmSync(root, { recursive: true, force: true })
  })
}
