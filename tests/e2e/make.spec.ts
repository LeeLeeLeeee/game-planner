import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../../src/shared/api'
import type { Plan } from '../../src/shared/plan'
import { SCREENS } from '../../src/shared/screens'
import { failOpening, fakeGames, lanternGame, LINK, sentRequests, tell } from './fakeGame'
import { launch, makeRoot, toBoard } from './launch'
import { centerOf, dragTo, slowly } from './mouse'

const card = (page: Page, name: string): Locator => page.locator('.mk-card', { hasText: name })
const loose = (page: Page): Locator => page.getByRole('region', { name: '게임에만 있는 항목' })
const gap = (page: Page, name: string): Locator => page.getByRole('article', { name })

const readPlan = (root: string): Plan => {
  const folder = readdirSync(root).find((name) => !name.startsWith('.'))
  return JSON.parse(readFileSync(join(root, folder ?? '', 'plan.json'), 'utf8')) as Plan
}

interface Opened { app: ElectronApplication; page: Page; root: string; planId: string }

async function openMake(isLinked: boolean): Promise<Opened> {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  await fakeGames(app, [], { ok: false, reason: '없음' })
  await page.locator('.examples .plan', { hasText: '마지막 등불' }).click()
  await toBoard(page)
  await expect(page.locator('.rail')).toBeVisible()
  const planId = readPlan(root).id
  if (isLinked) {
    const game = lanternGame(planId)
    await fakeGames(app, [{ link: LINK, name: game.name, plan: planId }], { ok: true, game })
    await tell(app, IPC.gamesChanged, [{ link: LINK, name: game.name, plan: planId }])
  }
  await page.getByRole('button', { name: '만들기', exact: true }).click()
  return { app, page, root, planId }
}
async function finish({ app, root }: Opened): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}

test('안 이은 기획에는 새 게임 만들기 하나만 있고, 만들어지면 저절로 이어진다', async () => {
  const opened = await openMake(false)
  const { app, page, planId } = opened
  await expect(page.locator('.mk .btn')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Workbench에서 고를 값' })).toContainText('기획 92px')
  await page.screenshot({ path: 'test-results/make-new-game.png' })
  await page.getByRole('button', { name: '새 게임 만들기' }).click()
  await expect(page.getByText('새 게임이 이 기획에 자동으로 연결됩니다')).toBeVisible()
  expect(await sentRequests(app)).toEqual([expect.objectContaining({ screen: 'new-game', folder: '/games/마지막 등불', name: '마지막 등불', size: [960, 540], view: 'side', heroHeight: 92, plan: { id: planId } })])

  const game = lanternGame(planId)
  await fakeGames(app, [], { ok: true, game })
  await tell(app, IPC.gamesChanged, [{ link: LINK, name: game.name, plan: planId }])
  await expect(card(page, '사냥꾼 하람')).toContainText('게임에 있음')
  await finish(opened)
})

test('기획과 연결한 게임, 그림 원본의 이름을 구분하고 변경을 따라간다', async () => {
  const opened = await openMake(true)
  const { app, page, planId } = opened
  try {
    const spear = card(page, '교대 못 받은 창병')
    await spear.click()
    await tell(app, IPC.gamesChanged, [{ link: LINK, name: '등불지기', plan: planId }])
    const game = lanternGame(planId)
    const assets = game.assets.map((one) => one.assetId === 'spear' ? { ...one, aixelName: '붉은 창병' } : one)
    await tell(app, IPC.gameChanged, { link: LINK, result: { ok: true, game: { ...game, assets } } })
    await expect(page.locator('.top-title')).toContainText('기획 · 마지막 등불')
    await expect(page.locator('.mk-head h2')).toHaveText('등불지기')
    await expect(spear).toContainText('aixel · 붉은 창병')
    await expect(page.locator('.mk-picked')).toContainText('게임 · 창병')
    await tell(app, IPC.gameChanged, { link: LINK, result: { ok: true, game } })
    await expect(spear).toContainText('게임 · 창병')
  } finally {
    await finish(opened)
  }
})

test('상태 셋이 갈리고, 고른 적을 aixel로 넘긴다', async () => {
  const opened = await openMake(true)
  const { app, page, planId } = opened
  await expect(card(page, '교대 못 받은 창병')).toHaveClass(/inGame/)
  await expect(card(page, '교대 못 받은 창병').locator('img')).toBeVisible()
  await expect(card(page, '그을음 떼')).toContainText('aixel에서 만드는 중')
  await expect(card(page, '물때 거머리')).toHaveClass(/none/)
  await page.screenshot({ path: 'test-results/make.png' })

  await card(page, '물때 거머리').click()
  await page.getByRole('button', { name: 'aixel에서 만들기' }).click()
  await expect.poll(() => sentRequests(app)).toEqual([expect.objectContaining({ screen: 'new-asset', library: '/library', kind: 'character', name: '물때 거머리', gameId: 'g1', plan: { id: planId, piece: 'leech' } })])

  await failOpening(app, 'aixel을 찾지 못했습니다')
  await page.getByRole('button', { name: 'aixel에서 만들기' }).click()
  await expect(page.getByRole('alert')).toContainText('aixel을 찾지 못했습니다')
  await expect(page.locator('.toast')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/make-picked.png' })
  await finish(opened)
})

test('게임에만 있는 것을 끌어다 잇고, 되돌리고, 끊는다', async () => {
  const opened = await openMake(true)
  const { page, root } = opened
  const shield = loose(page).locator('.mk-loose-card', { hasText: '방패병' })
  // 방은 적에 놓이지 않는다.
  await dragTo(page, loose(page).locator('.mk-loose-card', { hasText: '우물' }), card(page, '돌아서는 방패병'))
  await expect(card(page, '돌아서는 방패병')).toHaveClass(/none/)
  await dragTo(page, shield, card(page, '돌아서는 방패병'))
  await expect(card(page, '돌아서는 방패병')).toHaveClass(/inGame/)
  await expect(shield).toHaveCount(0)
  await expect(page.locator('.saved')).toHaveText('저장됨')
  expect(readPlan(root).sets.flatMap((set) => set.items).find((item) => item.id === 'shield')?.asset).toBe('shield')

  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(shield).toBeVisible()
  // 끌어 놓은 조각이 골라져 있어 옆 칸에서 이어서 고른다.
  const links = page.getByRole('group', { name: '기존 항목과 연결하기' })
  await links.getByRole('button', { name: /^아직 연결하지 않은 항목/ }).click()
  await links.getByRole('button', { name: '방패병', exact: true }).press('Enter')
  await expect(card(page, '돌아서는 방패병')).toHaveClass(/inGame/)
  await page.getByRole('button', { name: '직접 연결한 항목 끊기' }).click()
  await expect(shield).toBeVisible()
  await finish(opened)
})

test('아래 목록에서 천천히 끌어 올려도 보던 칸이 밀리지 않고, 가장자리로 되돌아가면 굴러간다', async () => {
  const opened = await openMake(true)
  const { page } = opened
  const list = page.locator('.mk-scroll')
  const scrolled = (): Promise<number> => list.evaluate((one) => one.scrollTop)
  const from = await centerOf(loose(page).locator('.mk-loose-card', { hasText: '방패병' }))
  const target = card(page, '돌아서는 방패병')
  const at = await centerOf(target)
  const box = await list.boundingBox()
  if (!box) throw new Error('칸이 없음')
  const edge = { x: at.x, y: box.y + box.height - 10 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await slowly(page, from, at)
  expect([await scrolled(), await centerOf(target)]).toEqual([0, at])
  await expect(target).toHaveClass(/drop-here/)

  await slowly(page, at, edge)
  await expect.poll(scrolled).toBeGreaterThan(100)
  // 아래 목록으로 나갔다 다시 들어오면 처음과 같다.
  await page.mouse.move(from.x, from.y)
  await list.evaluate((one) => one.scrollTo(0, 0))
  await slowly(page, from, at)
  expect(await scrolled()).toBe(0)
  await page.mouse.up()
  await expect(target).toHaveClass(/inGame/)
  await finish(opened)
})

test('한 에셋을 이름이 같은 인물과 적에 함께 잇는다. 저절로 잇지는 않는다', async () => {
  const opened = await openMake(true)
  const { page, root } = opened
  const both = card(page, '등지기 오월')
  await expect(both).toHaveCount(2)
  await dragTo(page, loose(page).locator('.mk-loose-card', { hasText: '방패병' }), both.first())
  await expect(both.and(page.locator('.inGame'))).toHaveCount(1)
  await page.getByRole('button', { name: '적에도 연결하기' }).click()
  await expect(both.and(page.locator('.inGame'))).toHaveCount(2)
  await expect(page.getByRole('button', { name: '적에도 연결하기' })).toHaveCount(0)
  await expect(page.locator('.saved')).toHaveText('저장됨')
  const plan = readPlan(root)
  expect([plan.story.people.find((one) => one.id === 'oweol')?.asset, plan.sets.flatMap((set) => set.items).find((one) => one.id === 'oboss')?.asset]).toEqual(['shield', 'shield'])
  // 되돌리면 적만 풀리고, 적 쪽에서도 같은 것을 권한다.
  await page.getByRole('button', { name: '되돌리기' }).click()
  await both.and(page.locator('.none')).click()
  await page.getByRole('button', { name: '함께 쓰기' }).click()
  await expect(both.and(page.locator('.inGame'))).toHaveCount(2)
  await finish(opened)
})

test('기획서를 복사하고 저장한다', async () => {
  const opened = await openMake(true)
  const { app, page } = opened
  await app.evaluate(({ ipcMain }, { copy, save }) => {
    const state = Object.assign(globalThis, { texts: [] as string[] })
    for (const channel of [copy, save]) ipcMain.removeHandler(channel)
    ipcMain.handle(copy, (_event, text: string) => { state.texts.push(text) })
    ipcMain.handle(save, (_event, name: string, text: string) => { state.texts.push(text); return { ok: true, picked: `/글/${name}` } })
  }, { copy: IPC.copyText, save: IPC.saveText })
  const menu = page.getByRole('button', { name: '내보내기', exact: true })
  await menu.click()
  await page.getByRole('button', { name: '복사' }).click()
  await expect(page.locator('.toast')).toContainText('복사했습니다')
  await menu.click()
  await page.getByRole('button', { name: '파일로 저장' }).click()
  await expect(page.locator('.toast')).toContainText('/글/')
  const texts = await app.evaluate(() => (globalThis as unknown as { texts: string[] }).texts)
  expect(texts).toHaveLength(2)
  expect(texts[0]).toContain('# 마지막 등불 기획')
  expect(texts[0]).toContain('불은 옮길 수만 있고 새로 피울 수 없다')
  await finish(opened)
})

test('그림을 안 만들 것은 셈에서 빼고 접는다', async () => {
  const opened = await openMake(true)
  const { page } = opened
  const traits = page.getByRole('region', { name: '특성' })
  const left = page.locator('.mk-counts span', { hasText: '제작 전' })
  await expect(left).toHaveText('제작 전 24')
  await traits.getByRole('button', { name: '모두 그림 없이 쓰기' }).click()
  await expect(left).toHaveText('제작 전 16')
  await expect(traits.locator('.mk-card')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/make-plain.png' })
  await traits.getByRole('button', { name: '그림 없이 씀 8' }).click()
  await traits.locator('.mk-card', { hasText: '긴 심지' }).click()
  await page.getByRole('button', { name: '제작 목록에 다시 넣기', exact: true }).click()
  await expect(left).toHaveText('제작 전 17')
  await page.getByRole('button', { name: '그림 없이 쓰기', exact: true }).click()
  await expect(left).toHaveText('제작 전 16')
  await finish(opened)
})

test('라이브러리를 안 고른 게임에는 고르라는 안내가 한 줄만 나온다', async () => {
  const opened = await openMake(false)
  const { app, page, planId } = opened
  const link = { ...LINK, library: null }
  await fakeGames(app, [], { ok: true, game: { ...lanternGame(planId), library: null, isInLibrary: false } })
  await tell(app, IPC.gamesChanged, [{ link, name: '마지막 등불', plan: planId }])
  await expect(page.getByRole('button', { name: '라이브러리 고르기' })).toBeVisible()
  await expect(page.locator('.mk-trouble')).toHaveCount(1)
  await card(page, '물때 거머리').click()
  await expect(page.getByRole('button', { name: 'aixel에서 만들기' })).toBeDisabled()
  await finish(opened)
})

test('방을 골라 빈 방으로 넘긴다', async () => {
  const opened = await openMake(true)
  const { app, page } = opened
  const make = page.getByRole('button', { name: /^빈 방/ })
  await expect(make).toBeDisabled()
  await page.getByLabel('무너진 망루 고르기').check()
  await page.getByLabel('성문 앞 고르기').check()
  await expect(make).toHaveText('빈 방 2개 만들기')
  await make.click()
  const sheet = page.getByRole('dialog', { name: '제작으로 보내기' })
  await expect(sheet.getByRole('region', { name: '그대로 적용할 값' })).toContainText('새로 만들 빈 방 2개')
  await expect(sheet.getByRole('region', { name: 'Workbench에서 고를 값' })).toContainText('무너진 망루의 스케치')
  // 그만두면 고른 것이 그대로 남고 아무것도 보내지 않는다.
  await sheet.getByRole('button', { name: '취소' }).click()
  await expect(sheet).toHaveCount(0)
  expect(await sentRequests(app)).toEqual([])
  await make.click()
  await page.screenshot({ path: 'test-results/make-send.png' })
  await sheet.getByRole('button', { name: '제작으로 보내기' }).click()
  await expect(make).toBeDisabled()
  const [request] = await sentRequests(app) as { screen: string; rooms: { piece: string }[] }[]
  expect(request.screen).toBe('new-rooms')
  expect(request.rooms.map((one) => one.piece)).toEqual(expect.arrayContaining(['tower', 'gate']))
  await finish(opened)
})

test('다른 곳을 기획에 맞추거나 할 일로 남긴다', async () => {
  const opened = await openMake(true)
  const { page, root } = opened
  await expect(gap(page, '주인공 키')).toContainText('15.6%')
  await gap(page, '주인공 키').getByRole('button', { name: '기획을 게임에 맞추기' }).click()
  await expect(gap(page, '주인공 키')).toHaveCount(0)
  await gap(page, '노을 폐허의 적').getByRole('button', { name: '할 일로 남기기' }).click()
  await expect(page.getByRole('heading', { name: '할 일로 남긴 항목' })).toBeVisible()
  await expect(gap(page, '노을 폐허의 적').getByRole('button', { name: '할 일로 남기기' })).toHaveCount(0)
  await expect(page.locator('.saved')).toHaveText('저장됨')
  const plan = readPlan(root)
  expect(plan.look.heroPercent).toBe(15.6)
  expect(plan.make.work.some((work) => work.gap === 'foes:ruin')).toBe(true)
  await finish(opened)
})

test('판, 인물, 아이템, 레벨에서도 진짜 그림과 게임에 있음이 보인다', async () => {
  const opened = await openMake(true)
  const { page } = opened
  const rail = page.locator('.rail button')
  await rail.nth(SCREENS.indexOf('board')).click()
  await expect(page.locator('.board-side .person', { hasText: '사냥꾼 하람' })).toContainText('게임에 있음')
  await page.screenshot({ path: 'test-results/make-board.png' })
  await rail.nth(SCREENS.indexOf('story')).click()
  await expect(page.locator('.person-card', { hasText: '사냥꾼 하람' })).toContainText('게임에 있음')
  await rail.nth(SCREENS.indexOf('items')).click()
  await page.locator('.items-head .segments button', { hasText: '적' }).click()
  await expect(page.locator('.item-card', { hasText: '교대 못 받은 창병' }).getByText('게임에 있음').or(page.locator('.item-card', { hasText: '교대 못 받은 창병' }).getByRole('img', { name: '게임에 있음' }))).toBeVisible()
  await page.screenshot({ path: 'test-results/make-items.png' })
  await rail.nth(SCREENS.indexOf('level')).click()
  await expect(page.locator('.canvas-unit', { hasText: '노을 폐허' })).toContainText('게임에 있음')
  await page.screenshot({ path: 'test-results/make-level.png' })
  await finish(opened)
})

test('이미 만든 방의 기획을 다시 보낸다', async () => {
  const opened = await openMake(true)
  const { app, page, planId } = opened
  await page.getByRole('button', { name: '기획 다시 보내기' }).click()
  const sheet = page.getByRole('dialog', { name: '제작으로 보내기' })
  await expect(sheet).toContainText('이미 만든 방 1개')
  await expect(sheet).toContainText('직접 고친 값은 그대로 둡니다')
  await sheet.getByRole('button', { name: '제작으로 보내기' }).click()
  await expect.poll(() => sentRequests(app)).toEqual([expect.objectContaining({ screen: 'new-rooms', plan: { id: planId }, rooms: [expect.objectContaining({ piece: 'ruin', sketch: expect.objectContaining({ size: [96, 54] }) })], doors: [] })])
  await finish(opened)
})
