import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Plan } from '../../src/shared/plan'
import { launch, makeRoot, toBoard } from './launch'
import { centerOf } from './mouse'

// 옆 창 없이 카드 위에서 고치는 것: 인물, 규칙, 성장, HUD, 행동, 음악, 작업.

interface Opened { app: ElectronApplication; page: Page; root: string }

async function openAt(example: string, screen: string): Promise<Opened> {
  const root = makeRoot()
  const { app, page } = await launch(root)
  page.setDefaultTimeout(6_000)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.examples .plan', { hasText: example }).click()
  await toBoard(page)
  await page.locator('.rail').getByRole('button', { name: screen, exact: true }).click()
  return { app, page, root }
}
async function finish({ app, root }: Opened): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}
const planIn = (root: string): Plan => {
  const folder = readdirSync(root).find((one) => !one.startsWith('.')) ?? ''
  return JSON.parse(readFileSync(join(root, folder, 'plan.json'), 'utf8')) as Plan
}
/** 펼친 것이 가리는 이웃. */
const covered = (page: Page, open: string, others: string): Promise<string[]> => page.evaluate(([a, b]) => {
  const box = document.querySelector(a)?.getBoundingClientRect()
  if (!box) return ['없음']
  return Array.from(document.querySelectorAll<HTMLElement>(b)).filter((one) => {
    const at = one.getBoundingClientRect()
    return box.left < at.right - 1 && box.right > at.left + 1 && box.top < at.bottom - 1 && box.bottom > at.top + 1
  }).map((one) => one.innerText.slice(0, 20))
}, [open, others])
const type = async (page: Page, field: Locator, text: string): Promise<void> => {
  await field.click()
  await page.keyboard.press('Meta+a')
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

test('인물과 규칙은 고른 카드만 커지고 이웃을 가리지 않는다', async () => {
  const opened = await openAt('마지막 등불', '이야기와 인물')
  const { page } = opened
  for (const [screen, box] of [['이야기와 인물', '.people-map'], ['규칙과 성장', '.rule-field']]) {
    await page.locator('.rail').getByRole('button', { name: screen, exact: true }).click()
    const cards = page.locator(`${box} .canvas-unit`)
    await expect(cards.first()).toBeVisible()
    const ids = await cards.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.piece ?? ''))
    expect(ids.length).toBeGreaterThan(1)
    for (const id of ids) {
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(page.locator('.grown')).toHaveCount(0)
      const spots = (): Promise<string[]> => cards.evaluateAll((all) => all.map((one) => `${(one as HTMLElement).style.left} ${(one as HTMLElement).style.top}`))
      const [before, own] = [await spots(), await page.locator(`${box} [data-piece="${id}"]`).evaluate((one: HTMLElement) => ({ x: one.offsetLeft + one.offsetWidth / 2, y: one.offsetTop + one.offsetHeight / 2 }))]
      const saved = JSON.stringify(planIn(opened.root))
      await page.locator(`${box} [data-piece="${id}"]`).click({ position: { x: 4, y: 4 } })
      await expect(page.locator('.grown')).toHaveCount(1)
      // 제자리에서 커진다: 작은 카드의 가운데가 커진 카드 안에 있다.
      expect(await page.locator('.grown').evaluate((one: HTMLElement, at) => at.x > one.offsetLeft && at.x < one.offsetLeft + one.offsetWidth && at.y > one.offsetTop && at.y < one.offsetTop + one.offsetHeight, own), `${screen} ${id}`).toBe(true)
      expect(await covered(page, '.grown', `${box} .canvas-unit:not(.grown), ${box} .door-at > *`), `${screen} ${id}`).toEqual([])
      await page.locator('.lead').getByRole('button', { name: '닫기' }).click()
      await expect(page.locator('.grown')).toHaveCount(0)
      expect(await spots()).toEqual(before)
      expect(JSON.stringify(planIn(opened.root))).toBe(saved)
    }
  }
  await finish(opened)
})

test('인물 카드에서 할 수 있는 것과 모양, 색을 고친다', async () => {
  const opened = await openAt('마지막 등불', '이야기와 인물')
  const { page, root } = opened
  const id = await page.locator('.people-map .canvas-unit').first().getAttribute('data-piece')
  const person = () => planIn(root).story.people.find((one) => one.id === id)
  await page.locator('.people-map .canvas-unit').first().click({ position: { x: 4, y: 4 } })
  const card = page.locator('.grown')
  await type(page, card.getByRole('textbox', { name: '무엇을 할 수 있나요?' }), '화로를 고친다')
  await expect.poll(() => person()?.can).toBe('화로를 고친다')
  await card.getByRole('button', { name: '그림과 색 고르기' }).click()
  await card.getByRole('button', { name: '그림 cap' }).click()
  await card.getByRole('button', { name: '색 #a8d7b1' }).click()
  await expect.poll(() => [person()?.icon, person()?.color]).toEqual(['cap', '#a8d7b1'])
  await finish(opened)
})

test('규칙은 카드의 그림을 눌러 종류를 고르고, 성장은 카드에서 설명과 시점을 적는다', async () => {
  const opened = await openAt('마지막 등불', '규칙과 성장')
  const { page, root } = opened
  const first = page.locator('.rule-field .canvas-unit').first()
  const id = await first.getAttribute('data-piece')
  const system = () => planIn(root).rules.systems.find((one) => one.id === id)
  await first.click({ position: { x: 4, y: 4 } })
  const card = page.locator('.grown')
  await card.getByRole('button', { name: /^종류:/ }).click()
  await card.getByRole('group', { name: '종류' }).getByRole('button', { name: '시간' }).press('Enter')
  await expect.poll(() => system()?.kind).toBe('time')
  await type(page, card.getByRole('textbox', { name: '어떻게 작동하나요?' }), '밤이 오면 꺼진다')
  await expect.poll(() => system()?.line).toBe('밤이 오면 꺼진다')

  const step = page.locator('.gain-card.step').first()
  const stepId = await step.getAttribute('data-piece')
  await step.locator('.grip').click()
  await type(page, step.getByRole('textbox', { name: '예: 두 번째 보스 뒤' }), '5분')
  await type(page, step.getByRole('textbox', { name: '무엇이 달라지나요?' }), '더 멀리 본다')
  await expect.poll(() => planIn(root).rules.steps.find((one) => one.id === stepId)).toMatchObject({ at: '5분', line: '더 멀리 본다' })
  await finish(opened)
})

test('HUD는 옆에 뜬 그림으로 표시 방식을 고르고, 다른 HUD를 가리지 않는다', async () => {
  const opened = await openAt('첫차 전까지', '화면과 조작')
  const { page, root } = opened
  // 보기에 없으면 옆의 항목을 눌러 구석에 쌓는다.
  for (let i = 0; i < 3; i++) await page.locator('.look-side .tray-chip').first().click()
  const ids = await page.locator('.hud').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.piece ?? ''))
  expect(ids.length).toBeGreaterThan(2)
  for (const id of ids) {
    await page.locator(`.hud[data-piece="${id}"]`).click({ position: { x: 3, y: 3 } })
    await expect(page.locator('.hud-more')).toBeVisible()
    expect(await covered(page, '.hud-more', '.hud')).toEqual([])
  }
  const hud = () => planIn(root).look.hud.find((one) => one.id === ids.at(-1))
  const shapes = page.getByRole('group', { name: '표시 방식' })
  await shapes.getByRole('button', { name: '미니맵' }).click()
  await expect.poll(() => hud()?.shape).toBe('map')
  await type(page, page.locator('.hud-more').getByRole('textbox'), '어디로 갈지')
  await expect.poll(() => hud()?.line).toBe('어디로 갈지')
  await finish(opened)
})

test('행동 칩에서 얻는 능력을 켜고, 그림에 없는 키도 적는다', async () => {
  const opened = await openAt('마지막 등불', '화면과 조작')
  const { page, root } = opened
  const chip = page.locator('.action-chip', { hasText: '베기' }).first()
  const id = await chip.getAttribute('data-piece')
  const action = () => planIn(root).look.actions.find((one) => one.id === id)
  const before = action()?.ability
  await chip.locator('.grip').click()
  await chip.getByRole('button', { name: '획득 능력' }).click()
  await expect.poll(() => action()?.ability).toBe(!before)
  await type(page, chip.getByRole('textbox', { name: '키', exact: true }), 'F5')
  await expect.poll(() => action()?.key).toBe('F5')
  await expect(page.locator('.look-side')).toContainText('「F5」 키는 그림에 없어서')
  await type(page, chip.getByRole('textbox', { name: '패드' }), 'RT')
  await expect.poll(() => action()?.pad).toBe('RT')
  await finish(opened)
})

test('음악을 나오는 곳에 끌어 놓고, 눌러서도 정하고, 템포는 끌거나 적는다', async () => {
  const opened = await openAt('마지막 등불', '화면과 조작')
  const { page, root } = opened
  const note = page.locator('.note').first()
  const id = await note.getAttribute('data-piece')
  const music = () => planIn(root).look.music.find((one) => one.id === id)
  const tempo = music()?.tempo
  const places = page.locator('.music-units .tray-chip')
  await places.last().scrollIntoViewIfNeeded()
  const [second, third] = [await places.nth(1).getAttribute('data-drop-id'), await places.nth(2).getAttribute('data-drop-id')]
  const at = await centerOf(note.locator('.beat'))
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  const to = await centerOf(places.nth(1))
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await expect(places.nth(1)).toHaveClass(/drop-here/)
  await page.mouse.up()
  await expect.poll(() => music()?.unit).toBe(second)
  expect(music()?.tempo).toBe(tempo)
  await note.focus()
  await page.keyboard.press('Enter')
  await places.nth(2).press('Enter')
  await expect.poll(() => music()?.moreUnits).toEqual([third])
  expect(music()?.unit).toBe(second)
  await expect(places.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(places.nth(2)).toHaveAttribute('aria-pressed', 'true')
  const before = planIn(root)
  const other = before.look.music[1]
  const occupied = page.locator(`.music-units [data-drop-id="${other.unit}"]`)
  await occupied.click()
  await expect.poll(() => music()?.moreUnits).toEqual([third, other.unit])
  expect(planIn(root).look.music[1].unit).toBeNull()
  await expect(occupied.locator('em')).toHaveText('♪ ' + music()?.name)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect.poll(() => planIn(root)).toEqual(before)
  await places.nth(1).click()
  await expect.poll(() => music()?.unit).toBe(third)
  expect(music()).not.toHaveProperty('moreUnits')
  await note.getByLabel('템포').fill('200')
  await expect.poll(() => music()?.tempo).toBe(200)
  await type(page, note.getByRole('textbox', { name: '어떤 느낌인가요?' }), '낮고 길게 이어지는 현악기와 멀리서 들리는 물소리')
  await expect.poll(() => music()?.line).toContain('물소리')
  await finish(opened)
})

test('작업 카드에서 원칙과 충돌하는지 표시하고, 판의 옆 창에서는 그 화면으로 간다', async () => {
  const opened = await openAt('마지막 등불', '제작 분량')
  const { page, root } = opened
  const card = page.locator('.when-card:has(.num)').first()
  const id = await card.getAttribute('data-piece')
  const work = () => planIn(root).make.work.find((one) => one.id === id)
  const before = work()?.clash
  await card.locator('.grip').click()
  await card.getByRole('button', { name: '기획 원칙과 충돌' }).click()
  await expect.poll(() => work()?.clash).toBe(!before)

  await page.locator('.rail').getByRole('button', { name: '기획 전체' }).click()
  await page.keyboard.press('Escape')
  await page.locator(`.board [data-piece="${planIn(root).story.scenes[0].id}"]`).first().click({ position: { x: 3, y: 3 } })
  const beside = page.locator('.beside')
  await expect(beside.locator('select, input[type="number"]')).toHaveCount(0)
  await beside.getByRole('button', { name: /이야기와 인물에서 더 고치기/ }).click()
  await expect(page.locator('.scene-card.sel')).toBeVisible()
  await finish(opened)
})

test('한글을 조합하는 중에 다른 카드를 누르거나 카드를 닫아도 마지막 글자가 남는다', async () => {
  const opened = await openAt('마지막 등불', '이야기와 인물')
  const { page, root } = opened
  const [first, second] = planIn(root).story.people
  const input = await page.context().newCDPSession(page)
  const compose = async (id: string, name: string, text: string): Promise<void> => {
    await page.locator(`.people-map [data-piece="${id}"]`).click({ position: { x: 4, y: 4 } })
    const field = page.locator('.grown').getByRole('textbox', { name })
    await field.click()
    await page.keyboard.press('Meta+ArrowDown')
    await input.send('Input.imeSetComposition', { text, selectionStart: 1, selectionEnd: 1 })
    await expect(field).toHaveText(new RegExp(`${text}$`))
  }
  const person = (id: string) => planIn(root).story.people.find((one) => one.id === id)
  await compose(first.id, '무엇을 원하나요?', '한')
  await page.locator(`.people-map [data-piece="${second.id}"]`).click({ position: { x: 4, y: 4 } })
  await expect(page.locator('.grown')).toHaveAttribute('data-piece', second.id)
  await expect.poll(() => person(first.id)?.want).toBe(`${first.want}한`)
  await page.keyboard.press('Escape')
  await compose(second.id, '무엇을 할 수 있나요?', '글')
  await page.locator('.grown').getByRole('button', { name: '카드 접기' }).click()
  await expect(page.locator('.grown')).toHaveCount(0)
  await expect.poll(() => person(second.id)?.can).toBe(`${second.can}글`)
  await finish(opened)
})

test('장면 카드에서 종류와 위치를 눌러 고르고, 적어 둔 정보를 더한다', async () => {
  const opened = await openAt('마지막 등불', '이야기와 인물')
  const { page, root } = opened
  const [{ id }] = planIn(root).story.scenes
  const scene = () => planIn(root).story.scenes.find((one) => one.id === id)
  const card = page.locator(`.scene-card[data-piece="${id}"]`)
  await card.getByRole('button', { name: /^장면 종류:/ }).click()
  await card.getByRole('group', { name: '장면 종류' }).getByRole('button', { name: '클라이맥스' }).press('Enter')
  await expect.poll(() => scene()?.kind).toBe('peak')
  await card.getByRole('button', { name: /^장면 위치:/ }).click()
  await card.getByRole('group', { name: '장면 위치' }).getByRole('button', { name: '성문 앞' }).click()
  await expect(card.getByRole('button', { name: '장면 위치: 성문 앞' })).toBeVisible()
  await card.getByRole('button', { name: /^장면 위치:/ }).click()
  await card.getByRole('group', { name: '장면 위치' }).getByRole('button', { name: '미정' }).click()
  await expect.poll(() => scene()?.unit).toBeNull()
  await card.click({ position: { x: 100, y: 5 } })
  await card.getByRole('button', { name: '+ 복선 추가' }).click()
  await card.getByRole('group', { name: '복선 추가' }).getByRole('button').nth(1).click()
  await expect.poll(() => scene()?.plants.length).toBe(1)
  await finish(opened)
})

test('제작 분량 요약에서 시기를 눌러 고르고, 주당 작업일을 막대로 바꾼다', async () => {
  const opened = await openAt('마지막 등불', '기획 전체')
  const { page, root } = opened
  await page.locator('.make').getByRole('button', { name: '수정' }).click()
  const [work] = planIn(root).make.work.filter((one) => !one.out)
  const menu = page.locator('.make-menu')
  await expect(menu.locator('select')).toHaveCount(0)
  expect((await menu.boundingBox())?.y).toBeGreaterThan(52)
  await menu.getByRole('group', { name: `${work.name} 제작 시기` }).getByRole('button', { name: '만들지 않음' }).click()
  await expect.poll(() => planIn(root).make.work.find((one) => one.id === work.id)?.when).toBe('never')
  await menu.getByLabel(`${work.name} 작업일`).fill('4.5')
  await expect.poll(() => planIn(root).make.work.find((one) => one.id === work.id)?.days).toBe(4.5)
  const week = menu.getByRole('slider', { name: '주당 작업일' })
  const before = planIn(root).make.daysPerWeek
  await week.press('ArrowLeft')
  await expect.poll(() => planIn(root).make.daysPerWeek).toBe(before - 0.5)
  await finish(opened)
})
