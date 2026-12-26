import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Plan } from '../../src/shared/plan'
import { launch, makeRoot, toBoard } from './launch'

const readPlan = (root: string): Plan => {
  const folder = readdirSync(root).find((name) => !name.startsWith('.'))
  return JSON.parse(readFileSync(join(root, folder ?? '', 'plan.json'), 'utf8')) as Plan
}
interface Opened { app: ElectronApplication; page: Page; root: string }

async function openRoom(): Promise<Opened> {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  await page.locator('.examples .plan', { hasText: '마지막 등불' }).click()
  await toBoard(page)
  await page.getByRole('button', { name: '레벨과 난이도', exact: true }).click()
  await page.locator('.canvas-unit', { hasText: '노을 폐허' }).click({ position: { x: 84, y: 60 } })
  return { app, page, root }
}
async function finish({ app, root }: Opened): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}
const ruin = (root: string) => readPlan(root).level.units.find((unit) => unit.id === 'ruin')

test('방의 목표를 골라 적는다', async () => {
  const opened = await openRoom()
  const { page, root } = opened
  const side = page.locator('.grown')
  await side.getByRole('button', { name: '모아서 도착하기' }).click()
  await side.getByRole('button', { name: '모을 것: 미정' }).click()
  const name = side.getByLabel('목록에 없는 아이템 추가')
  await name.fill('태엽')
  await name.press('Enter')
  await expect(side.getByRole('button', { name: '모을 것: 태엽' })).toBeVisible()
  await side.getByLabel('모을 개수').fill('3')
  await side.getByRole('textbox', { name: '예: 괘종시계 앞' }).fill('괘종시계 앞')
  await side.getByRole('textbox', { name: '예: 시계추가 흔들리고 똑딱 소리가 남' }).fill('시계추 흔들기')
  await page.keyboard.press('Enter')
  await expect(page.locator('.saved')).toHaveText('저장됨')
  const plan = readPlan(root)
  const item = plan.sets.flatMap((set) => set.items).find((one) => one.name === '태엽')
  expect(ruin(root)?.goal).toMatchObject({ kind: 'collect', item: item?.id, count: 3, destination: '괘종시계 앞', action: '시계추 흔들기' })
  await page.screenshot({ path: 'test-results/goal.png' })

  // 글로 적기로 바꿔도 먼저 고른 것은 남아 있다.
  await side.getByRole('button', { name: '직접 적기' }).click()
  await side.getByRole('textbox', { name: '무엇을 해내면 끝나나요?' }).fill('새벽까지 버티기')
  await side.getByRole('button', { name: '모아서 도착하기' }).click()
  await expect(side.getByLabel('모을 개수')).toHaveValue('3')
  await finish(opened)
})

test('스케치를 끌어서 그리고, 옮기고, 키우고, 지운다', async () => {
  const opened = await openRoom()
  const { page, root } = opened
  await page.locator('.sketch-open').click()
  const board = page.getByRole('group', { name: '방 스케치' })
  const shapes = board.locator('.shape')
  await expect(shapes).toHaveCount(4)
  const box = await board.boundingBox()
  if (!box) throw new Error('판이 없음')
  const at = (x: number, y: number): [number, number] => [box.x + ((x + 0.5) * box.width) / 96, box.y + ((y + 0.5) * box.height) / 54]
  const drag = async (from: [number, number], to: [number, number]): Promise<void> => {
    await page.mouse.move(...from)
    await page.mouse.down()
    await page.mouse.move(...to, { steps: 8 })
    await page.mouse.up()
  }
  const last = () => ruin(root)?.sketch?.at(-1)
  await drag(at(10, 5), at(29, 8))
  await expect(shapes).toHaveCount(5)
  await expect.poll(last).toEqual([10, 5, 20, 4])
  await drag(at(15, 6), at(25, 11))
  await expect.poll(last).toEqual([20, 10, 20, 4])
  await page.screenshot({ path: 'test-results/goal-sketch.png' })
  const grip = await board.locator('.resize').boundingBox()
  if (!grip) throw new Error('손잡이가 없음')
  // 손잡이는 두 칸 크기다.
  expect(grip.width).toBeCloseTo((box.width / 96) * 2, 0)
  expect(grip.height).toBeCloseTo((box.height / 54) * 2, 0)
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2]
  await drag([x, y], [x + (box.width / 96) * 5, y + (box.height / 54) * 2])
  await expect.poll(last).toEqual([20, 10, 25, 6])
  // 방향키는 도형만 옮기고 방의 긴장도는 그대로 둔다.
  const { tension } = ruin(root) ?? {}
  await shapes.last().press('ArrowUp')
  await expect.poll(last).toEqual([20, 9, 25, 6])
  await page.keyboard.press('Delete')
  await expect(shapes).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(board).toHaveCount(0)
  expect(ruin(root)?.tension).toBe(tension)
  // 창을 닫아도 고른 방은 그대로다.
  await expect(page.locator('.sketch-open')).toBeVisible()
  await finish(opened)
})

test('문의 여는 방법과 필요한 것, 잠기는 방향을 정한다', async () => {
  const opened = await openRoom()
  const { page, root } = opened
  const door = page.locator('.door').first()
  const card = page.locator('.door-card')
  const first = () => readPlan(root).level.doors[0]
  await door.click()
  await card.getByRole('button', { name: '열쇠', exact: true }).click()
  await card.getByRole('button', { name: '긴 심지' }).click()
  await expect(door).toHaveText('열쇠: 긴 심지')
  await expect(card).toContainText('「노을 폐허」에서 「무너진 망루」로 갈 때 잠겨 있습니다')
  await page.screenshot({ path: 'test-results/goal-door.png' })
  await card.getByRole('button', { name: '방향 바꾸기' }).click()
  await expect.poll(first).toMatchObject({ a: 'tower', b: 'ruin', opens: 'key', need: 't1' })
  await card.getByRole('button', { name: '조건 없음' }).click()
  await expect.poll(first).toEqual({ id: 'd1', a: 'tower', b: 'ruin', need: null })
  await finish(opened)
})

test('빈 기획의 내 방식에서도 목표, 스케치, 문 조건을 정한다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 900))
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('멈춘 시계를 다시 움직인다')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await toBoard(page)
  await page.getByRole('button', { name: '레벨과 난이도', exact: true }).click()
  await page.locator('.no-units').getByRole('button', { name: /적기$/ }).click()
  for (const name of ['시계방', '다락']) {
    await page.keyboard.type(name)
    await page.keyboard.press('Enter')
  }
  await page.keyboard.press('Enter')
  await page.locator('.canvas-unit', { hasText: '시계방' }).click({ position: { x: 90, y: 75 } })
  const side = page.locator('.grown')
  await side.getByRole('button', { name: '모아서 도착하기' }).click()
  await side.getByRole('button', { name: '모을 것: 미정' }).click()
  await side.getByLabel('목록에 없는 아이템 추가').fill('태엽')
  await side.getByLabel('목록에 없는 아이템 추가').press('Enter')
  await side.getByRole('button', { name: '스케치 그리기' }).click()
  const sheet = page.getByRole('dialog', { name: '시계방 스케치' })
  await sheet.getByRole('button', { name: '기본 바닥과 발판 넣기' }).click()
  await expect(sheet.locator('.shape')).toHaveCount(2)
  await sheet.getByRole('button', { name: '완료' }).click()
  await page.getByRole('button', { name: '통과 조건 정하기' }).click({ force: true })
  await page.locator('.door-card').getByRole('button', { name: '적 모두 물리치기' }).click()
  await expect(page.locator('.door.lock')).toHaveText('적 모두 물리치기')
  await page.screenshot({ path: 'test-results/goal-free.png' })
  await expect.poll(() => readPlan(root).level.doors[0]?.opens).toBe('enemy-clear')
  const [first] = readPlan(root).level.units
  expect(first).toMatchObject({ name: '시계방', goal: { kind: 'collect', count: 1 }, sketch: [[0, 44, 96, 10], [12, 28, 26, 3]] })
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
