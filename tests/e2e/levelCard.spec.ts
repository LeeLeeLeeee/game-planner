import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Plan, Unit } from '../../src/shared/plan'
import { launch, makeRoot, toBoard } from './launch'
import { centerOf, dragTo } from './mouse'

interface Opened { app: ElectronApplication; page: Page; root: string }

async function openLevel(example: string): Promise<Opened> {
  const root = makeRoot()
  const { app, page } = await launch(root)
  page.setDefaultTimeout(6_000)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.examples .plan', { hasText: example }).click()
  await toBoard(page)
  await page.getByRole('button', { name: '레벨과 난이도', exact: true }).click()
  return { app, page, root }
}
async function finish({ app, root }: Opened): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}
async function change(page: Page, shape: RegExp): Promise<void> {
  await page.getByRole('button', { name: '구조 바꾸기' }).click()
  await page.locator('.shape-grid').getByRole('button', { name: shape }).click()
}
const unitIn = (root: string, name: string): Unit | undefined => {
  const folder = readdirSync(root).find((one) => !one.startsWith('.')) ?? ''
  return (JSON.parse(readFileSync(join(root, folder, 'plan.json'), 'utf8')) as Plan).level.units.find((unit) => unit.name === name)
}
const pick = (page: Page, name: string): Promise<void> => page.locator('.canvas-unit', { hasText: name }).click({ position: { x: 50, y: 30 } })

test('고른 카드만 커지고 이웃 카드를 가리지 않아, 이어서 이웃을 끌 수 있다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page } = opened
  for (const shape of [/^지역/, /^이어진 방/, /^내 방식/]) {
    await change(page, shape)
    await expect(page.locator('.canvas-unit').first()).toBeVisible()
    const ids = await page.locator('.canvas-unit').evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.piece ?? ''))
    for (const id of ids) {
      // 글을 누른 채였으면 첫 Esc는 적던 것을 멈추고, 다음 Esc가 고른 것을 푼다.
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await expect(page.locator('.grown')).toHaveCount(0)
      await page.locator(`.canvas-unit[data-piece="${id}"]`).click({ position: { x: 50, y: 30 } })
      await expect(page.locator('.grown')).toHaveCount(1)
      const bad = await page.evaluate(() => {
        const box = document.querySelector('.grown')?.getBoundingClientRect()
        const board = document.querySelector('.canvas')?.getBoundingClientRect()
        if (!box || !board) return ['없음']
        const out = box.left < board.left || box.right > board.right || box.top < board.top || box.bottom > board.bottom ? ['판 밖'] : []
        return [...out, ...Array.from(document.querySelectorAll<HTMLElement>('.canvas-unit:not(.grown)')).filter((one) => {
          const at = one.getBoundingClientRect()
          return box.left < at.right - 1 && box.right > at.left + 1 && box.top < at.bottom - 1 && box.bottom > at.top + 1
        }).map((one) => one.dataset.piece ?? '')]
      })
      expect(bad, `${shape} ${id}`).toEqual([])
    }
  }
  const other = page.locator('.canvas-unit:not(.grown)').first()
  const from = await centerOf(other)
  await dragTo(page, other, { x: from.x + 30, y: from.y + 60 }, { x: 12, y: 8 })
  await expect(page.getByRole('button', { name: '되돌리기' })).toBeEnabled()
  await finish(opened)
})

test('작은 카드의 이름을 누르면 커진 카드의 같은 칸에서 이어 적는다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page, root } = opened
  await page.locator('.canvas-unit .ed', { hasText: '미역 벼랑' }).click()
  const name = page.locator('.grown-box .ed').first()
  await expect(name).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type(' 아래')
  await page.keyboard.press('Enter')
  await expect.poll(() => unitIn(root, '미역 벼랑 아래')?.id).toBeTruthy()
  await finish(opened)
})

test('플레이 시간을 칸의 끝을 끌거나, 방향키로, 수를 눌러 바꾸고 끌기 한 번은 한 번에 되돌린다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page, root } = opened
  const minutes = () => unitIn(root, '선창 마을')?.minutes
  await pick(page, '선창 마을')
  const grip = page.getByRole('slider', { name: '선창 마을 플레이 시간' })
  const at = await centerOf(grip)
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + 24, at.y, { steps: 6 })
  await expect(page.locator('.minutes-now.held')).toHaveText('40분 → 55분')
  expect(minutes()).toBe(40)
  await page.mouse.up()
  await expect.poll(minutes).toBe(55)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect.poll(minutes).toBe(40)
  await grip.press('ArrowRight')
  await expect.poll(minutes).toBe(45)
  const input = page.getByLabel('플레이 시간 분', { exact: true })
  const seconds = page.getByLabel('플레이 시간 초', { exact: true })
  await input.fill('37')
  await expect.poll(minutes).toBe(37)
  await input.fill('0')
  await seconds.fill('15')
  await expect.poll(minutes).toBe(0.25)
  await expect(grip).toHaveAttribute('aria-valuetext', '15초')
  await seconds.fill('0')
  await seconds.blur()
  await expect(seconds).toHaveValue('15')
  await finish(opened)
})

test('적과 얻는 것을 카드로 끌어 놓고, 자판으로도 넣고 뺀다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page, root } = opened
  const unit = () => unitIn(root, '선창 마을')
  const before = { foes: unit()?.foes.length ?? 0, gains: unit()?.gains.length ?? 0 }
  const chip = (name: string) => page.locator('.unit-tray').getByRole('button', { name, exact: true })
  // 고르지 않은 작은 카드에도 놓인다.
  await dragTo(page, chip('빈 그물'), page.locator('.canvas-unit', { hasText: '선창 마을' }))
  await expect.poll(() => unit()?.foes.length).toBe(before.foes + 1)
  await pick(page, '선창 마을')
  const card = page.locator('.grown')
  await dragTo(page, chip('윤슬'), card.getByRole('group', { name: '꼭 필요한 것' }))
  await expect.poll(() => unit()?.needs.length).toBe(1)
  expect(unit()?.gains).toHaveLength(before.gains)
  await dragTo(page, chip('윤슬'), card.getByRole('group', { name: '지역의 목표' }))
  await expect.poll(() => unit()?.goal?.item).toBe(unit()?.needs[0])

  await chip('물때').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => unit()?.gains.length).toBe(before.gains + 1)
  await card.getByRole('button', { name: '빈 그물 빼기' }).press('Enter')
  await expect.poll(() => unit()?.foes.length).toBe(before.foes)
  await card.getByRole('group', { name: '꼭 필요한 것' }).getByRole('button', { name: '꼭 필요한 것 추가' }).press('Enter')
  await card.getByRole('group', { name: '꼭 필요한 것' }).getByRole('button', { name: '갈무리' }).press('Enter')
  await expect.poll(() => unit()?.needs.length).toBe(2)
  await finish(opened)
})

test('할 일, 장소, 큰 고비를 카드에서 바로 고친다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page, root } = opened
  const unit = () => unitIn(root, '선창 마을')
  await pick(page, '선창 마을')
  const card = page.locator('.grown')
  const count = unit()?.byShape.regions?.todos.length ?? 0
  await card.getByRole('button', { name: '+ 할 일' }).click()
  await page.keyboard.type('배표 끊기')
  await page.keyboard.press('Enter')
  await expect.poll(() => unit()?.byShape.regions?.todos.at(-1)?.text).toBe('배표 끊기')
  await card.getByRole('button', { name: '할 일 빼기' }).last().click()
  await expect.poll(() => unit()?.byShape.regions?.todos.length).toBe(count)
  await card.getByRole('button', { name: /^장소:/ }).click()
  await card.getByRole('group', { name: '장소 고르기' }).getByRole('button', { name: '미정' }).click()
  await expect.poll(() => unit()?.place).toBeNull()
  await card.getByRole('button', { name: '큰 고비' }).click()
  await expect.poll(() => unit()?.boss).toBe(true)
  await finish(opened)
})

test('오른쪽 칸에서 짝 없는 설비를 더하면 두 주 모두에 남고 같은 주에 중복되지 않는다', async () => {
  const opened = await openLevel('장마 세탁소')
  const { page, root } = opened
  try {
    const week = (name: string) => page.locator('.day-unit', { hasText: name })
    const washer = page.locator('.unit-tray').getByRole('button', { name: '낡은 세탁기 셋', exact: true })
    await week('장마 첫 주').click({ position: { x: 5, y: 5 } })
    await washer.click()
    await expect.poll(() => unitIn(root, '장마 첫 주')?.gains).toEqual(['i1'])
    await expect(week('황사 오는 주').locator('.gold')).toContainText('낡은 세탁기 셋')
    await expect(week('장마 첫 주').locator('.gold')).toContainText('낡은 세탁기 셋')
    await washer.click()
    await expect(page.getByText(/낡은 세탁기 셋은 이미 들어 있습니다/)).toBeVisible()
    expect(unitIn(root, '황사 오는 주')?.gains).toEqual(['i1', 'i2'])
    expect(unitIn(root, '장마 첫 주')?.gains).toEqual(['i1'])
  } finally {
    await finish(opened)
  }
})

test('돈을 쓸 때 시작 자금이 나타나고, 부족한 첫 철과 잔액을 함께 되돌린다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page } = opened
  try {
    await change(page, /^하루와/)
    const start = page.getByLabel('시작 자금')
    const warning = page.locator('.starting-money .bad-text')
    await expect(start).toHaveCount(0)
    const unit = page.locator('.day-unit').first()
    await unit.click({ position: { x: 5, y: 5 } })
    await unit.getByLabel('쓴 돈 적기').fill('360')
    await expect(warning).toHaveText('처음부터 돈이 모자랍니다')
    await start.selectText()
    await start.pressSequentially('500')
    await start.press('Enter')
    await expect(unit).toContainText('남은 돈 140')
    await expect(warning).toHaveCount(0)
    await page.getByRole('button', { name: '되돌리기' }).click()
    await expect(start).toHaveValue('0')
    await expect(unit).toContainText('남은 돈 -360')
    await expect(warning).toHaveText('처음부터 돈이 모자랍니다')
    await start.fill('360')
    await start.press('Enter')
    await expect(warning).toHaveCount(0)
    await unit.getByLabel('쓴 돈 적기').fill('0')
    await start.clear()
    await start.press('Enter')
    await expect(start).toHaveCount(0)
  } finally {
    await finish(opened)
  }
})

test('번 돈은 막대 끝을 끌거나 적고, 계절은 방향키로 옮긴다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page, root } = opened
  await change(page, /^하루와/)
  const unit = page.locator('.day-unit', { hasText: '선창 마을' })
  const days = () => unitIn(root, '선창 마을')?.byShape.days
  await unit.click({ position: { x: 5, y: 5 } })
  await unit.getByLabel('번 돈 적기').fill('8')
  await expect.poll(() => days()?.income).toBe(8)
  const grip = unit.getByRole('slider', { name: '번 돈' })
  const at = await centerOf(grip)
  await dragTo(page, grip, { x: at.x - 60, y: at.y })
  await expect.poll(() => days()?.income).toBeLessThan(8)
  await unit.getByRole('slider', { name: '쓴 돈' }).press('ArrowRight')
  await expect.poll(() => days()?.spend).toBe(1)
  const season = days()?.season
  await unit.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => days()?.season).not.toBe(season)
  await expect(unit).toBeFocused()
  await finish(opened)
})

test('고른 단위의 AI 후보, 확정, 연결하기, 빼기는 위쪽 줄에 있다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page } = opened
  await pick(page, '선창 마을')
  const lead = page.locator('.lead')
  await expect(lead.getByRole('button', { name: /AI 후보$/ })).toBeVisible()
  await lead.locator('.conf').click()
  await expect(lead.locator('.conf')).toHaveText('확정')
  await lead.getByRole('button', { name: '연결하기' }).click()
  await expect(page.locator('.grown')).toHaveCount(0)
  await pick(page, '다시 선창')
  await lead.getByRole('button', { name: '연결 완료' }).click()
  await expect(lead.locator('.lead-links')).toContainText('연결 7개')
  await lead.getByRole('button', { name: '빼기' }).click()
  await expect(page.locator('.canvas-unit')).toHaveCount(6)
  // 곡선의 장면을 누르면 그 옆에서 고친다.
  await page.locator('.scene-flag').first().click()
  await expect(page.locator('.beside')).toBeVisible()
  await finish(opened)
})

test('갈림길에서 앞층의 낱말을 뒤층 카드에도 넣고 뺄 수 있다', async () => {
  const opened = await openLevel('마지막 사전')
  const { page, root } = opened
  try {
    await change(page, /^갈림길/)
    await page.locator('.fork-unit', { hasText: '등대 고개' }).click({ position: { x: 12, y: 12 } })
    const gains = page.getByRole('group', { name: '처음 얻는 것' })
    await gains.getByRole('button', { name: '처음 얻는 것 추가' }).click()
    await gains.getByRole('button', { name: '샛바람', exact: true }).click()
    const remove = gains.getByRole('button', { name: '샛바람 빼기' })
    await expect(remove).toBeVisible()
    await expect.poll(() => unitIn(root, '등대 고개')?.gains).toContain('w1')
    await remove.click()
    await expect(remove).toHaveCount(0)
    await expect.poll(() => unitIn(root, '등대 고개')?.gains).not.toContain('w1')
    expect(unitIn(root, '선창 마을')?.gains).toContain('w1')
  } finally { await finish(opened) }
})
