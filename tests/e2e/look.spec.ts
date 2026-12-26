import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../../src/shared/api'
import type { Plan } from '../../src/shared/plan'
import { fakeGames, lanternGame, LINK, tell } from './fakeGame'
import { launch, makeRoot, toBoard } from './launch'
import { centerOf, dragTo } from './mouse'

const shot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, scale: 'css' })
}
const toLook = (page: Page): Promise<void> => page.locator('.rail').getByRole('button', { name: '화면과 조작' }).click()

async function openLook(root: string, name: string): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  opened.page.setDefaultTimeout(5_000)
  await opened.page.setViewportSize({ width: 1440, height: 900 })
  await opened.page.locator('.examples .plan', { hasText: name }).click()
  await toBoard(opened.page)
  await toLook(opened.page)
  return opened
}

test('주인공 키와 화면 크기를 끌어 정하고, 규칙을 화면 구석에 놓고, 되돌린다', async () => {
  const root = makeRoot()
  const { app, page } = await openLook(root, '첫차 전까지')
  const hero = page.getByRole('slider', { name: '주인공 키' })
  const before = Number(await hero.getAttribute('aria-valuenow'))
  const from = await centerOf(hero)
  await dragTo(page, hero, { x: from.x, y: from.y - 40 })
  expect(Number(await hero.getAttribute('aria-valuenow'))).toBeGreaterThan(before + 5)

  const corner = page.getByRole('slider', { name: '화면 크기' })
  const at = await centerOf(corner)
  await dragTo(page, corner, { x: at.x + 50, y: at.y + 50 })
  await expect(page.getByLabel('화면 너비')).toHaveValue('960')
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(page.getByLabel('화면 너비')).toHaveValue('640')

  const stage = await page.locator('.game-view').boundingBox()
  if (!stage) throw new Error('화면이 없음')
  await dragTo(page, page.locator('.look-side').getByRole('button', { name: '이름표', exact: true }), { x: stage.x + stage.width - 12, y: stage.y + 12 })
  const tag = page.locator('.hud', { hasText: '이름표' })
  await expect(tag).toBeVisible()
  const box = await tag.boundingBox()
  expect(stage.x + stage.width - ((box?.x ?? 0) + (box?.width ?? 0))).toBeLessThan(20)
  await expect(page.locator('.lead-links')).toContainText('이름표')
  await shot(page, 'look-hud')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('하는 일을 키보드와 패드에 놓고, 같은 키 둘은 바로 알리고, 빈 키를 눌러 새로 적는다', async () => {
  const root = makeRoot()
  const { app, page } = await openLook(root, '마지막 등불')
  const key = (name: string) => page.locator(`.key[data-drop="key"][data-drop-id="${name}"]`)
  const chip = (name: string) => page.locator('.action-chip', { hasText: name }).first().locator('.grip')
  await key('Space').scrollIntoViewIfNeeded()
  await dragTo(page, chip('구르기'), key('Z'))
  await expect(key('Z')).toHaveClass(/clash/)
  await expect(page.locator('.controls [role="alert"]')).toContainText('Z: 베기, 구르기')
  await shot(page, 'look-clash')
  await dragTo(page, key('Z').locator('.key-action', { hasText: '구르기' }), key('Shift'), { x: 2, y: 3 })
  await expect(key('Shift')).toContainText('구르기')
  await expect(page.locator('.controls [role="alert"]')).toHaveCount(0)

  await dragTo(page, chip('베기'), page.locator('.key[data-drop="pad"][data-drop-id="X"]'))
  await expect(page.locator('.action-chip', { hasText: '베기' }).first().locator('.pad-key')).toHaveText('X')
  await page.locator('.gamepad').scrollIntoViewIfNeeded()
  await shot(page, 'look-pad')

  await page.keyboard.press('Escape')
  await key('E').click()
  await page.keyboard.type('말 걸기')
  await page.keyboard.press('Enter')
  await expect(key('E')).toContainText('말 걸기')
  await expect(page.locator('.action-chip', { hasText: '말 걸기' })).toHaveCount(1)
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('음악을 빠르기 줄에서 끌고, 이은 게임이 있으면 진짜 그림과 다른 값이 보인다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  page.setDefaultTimeout(5_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await fakeGames(app, [], { ok: false, reason: '없음' })
  await page.locator('.examples .plan', { hasText: '마지막 등불' }).click()
  await toBoard(page)
  await expect(page.locator('.rail')).toBeVisible()
  const folder = readdirSync(root).find((name) => !name.startsWith('.')) ?? ''
  const { id } = JSON.parse(readFileSync(join(root, folder, 'plan.json'), 'utf8')) as Plan
  const game = { ...lanternGame(id), screen: { width: 480, height: 270, isDefault: false } }
  const games = [{ link: LINK, name: game.name, plan: id }]
  await fakeGames(app, games, { ok: true, game })
  await tell(app, IPC.gamesChanged, games)
  await toLook(page)
  await expect(page.locator('.stage-hero')).toBeVisible()
  await expect(page.locator('.stage-room')).toBeVisible()
  await shot(page, 'look-game')
  await page.getByRole('article', { name: '화면 크기' }).getByRole('button', { name: '기획을 게임에 맞추기' }).click()
  await expect(page.getByLabel('화면 너비')).toHaveValue('480')

  const note = page.locator('.note', { hasText: '폐허' }).first()
  await note.scrollIntoViewIfNeeded()
  const at = await centerOf(note.locator('em'))
  await dragTo(page, note.locator('em'), { x: at.x + 200, y: at.y })
  expect(Number(await note.locator('em').innerText())).toBeGreaterThan(80)
  await shot(page, 'look-music')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})

test('빈 기획과 네 장르의 보기에서 옆으로 넘치지 않는다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  const fits = async (name: string): Promise<void> => {
    await toLook(page)
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 })
      await expect.poll(() => page.locator('.look-main').evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThan(2)
      await shot(page, `look-${name}-${width}`)
    }
    await page.locator('.look-main').evaluate((box) => box.scrollTo(0, box.scrollHeight))
    await shot(page, `look-${name}-low`)
    await page.reload()
  }
  for (const name of ['첫차 전까지', '마지막 사전', '장마 세탁소', '마지막 등불']) {
    await page.locator('.examples .plan', { hasText: name }).click()
    await toBoard(page)
    await fits(name.replaceAll(' ', ''))
  }
  await page.getByRole('button', { name: /^비주얼/ }).click()
  await page.keyboard.type('물에 잠긴 운동장과 노란 부표')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await fits('빈기획')
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
