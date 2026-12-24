import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { rmSync } from 'node:fs'
import { fakeCalls, nextAnswer } from '../fakeClaude'
import { fakeDir, launch, makeRoot } from './launch'

const ai = (page: Page, name: string): Locator => page.getByRole('button', { name: `${name} AI 후보`, exact: true })
const names = (page: Page): Locator => page.locator('.ghost-name')
const saved = (page: Page): Promise<void> => expect(page.locator('.saved')).toHaveText('저장됨')

/** 보기 게임을 연다. 보낸다는 알림은 이미 본 것으로 한다. */
async function openExample(root: string): Promise<{ app: ElectronApplication; page: Page }> {
  const opened = await launch(root)
  await opened.page.evaluate(() => localStorage.setItem('ai-told', '1'))
  await opened.page.reload()
  await opened.page.locator('.examples .plan').first().click()
  return opened
}
async function finish(app: ElectronApplication, root: string): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}

test('처음 한 번만 알리고, 고른 후보가 짐작으로 들어가 기댄 것과 이어지고, 되돌리면 빠진다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.locator('.examples .plan').first().click()
  const laws = page.locator('.law')
  await page.getByRole('button', { name: '1개 더' }).click().catch(() => undefined)
  const before = await laws.count()

  await ai(page, '세계의 규칙').click()
  await expect(page.locator('.ai-dock')).toContainText('기획 내용이 Claude에 보내집니다')
  expect(fakeCalls(fakeDir(root))).toHaveLength(0)
  await page.getByRole('button', { name: '보내고 후보 받기' }).click()
  await expect(names(page)).toHaveCount(3)
  // 고르기 전에는 기획의 조각이 아니다.
  await expect(laws).toHaveCount(before)
  await page.getByRole('button', { name: '고르기', exact: true }).nth(1).click()
  await expect(page.locator('.lead-name')).toContainText('1-2')
  await expect(page.locator('.lead .conf')).toHaveText('짐작')
  await expect(page.locator('.lead-links')).toContainText('이어진 것 1')
  await expect(laws).toHaveCount(before + 1)

  // 남은 둘은 다시 부르지 않고 보인다.
  await ai(page, '세계의 규칙').click()
  await expect(names(page)).toHaveCount(2)
  expect(fakeCalls(fakeDir(root))).toHaveLength(1)
  await saved(page)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(page.locator('.law', { hasText: '1-2' })).toHaveCount(0)

  await ai(page, '인물').click()
  await expect(names(page)).toHaveCount(3)
  await finish(app, root)
})

test('고쳐서 넣고, 거절한 까닭은 다음 부름에 들어가고, 서랍에서 지운다', async () => {
  const root = makeRoot()
  const { app, page } = await openExample(root)
  const set = page.locator('.tray').nth(1)
  const count = await set.locator('.item').count()
  await ai(page, '분실물 떼').click()
  await page.getByRole('button', { name: '고쳐서 넣기' }).first().click()
  await page.locator('.ghost.editing textarea').first().fill('내가 고친 이름')
  await page.getByRole('button', { name: '이대로 넣기' }).click()
  await expect(set.locator('.item')).toHaveCount(count + 1)
  await expect(set.locator('.item').last()).toContainText('내가 고친 이름')

  await ai(page, '분실물 떼').click()
  await page.getByRole('button', { name: '이건 아님' }).first().click()
  await page.getByRole('button', { name: '만들기 벅참' }).click()
  await page.getByRole('button', { name: '이건 아님' }).first().click()
  await page.getByLabel('까닭 직접 적기').fill('우리 역에 안 어울린다')
  await page.keyboard.press('Enter')
  await expect(page.locator('.ai-dock')).toContainText('남은 후보가 없습니다')

  await page.getByRole('button', { name: '다른 셋' }).click()
  await expect(names(page).first()).toContainText('2-1')
  const asked = JSON.stringify(fakeCalls(fakeDir(root)).at(-1))
  expect(asked).toContain('만들기 벅참')
  expect(asked).toContain('우리 역에 안 어울린다')

  await page.getByRole('button', { name: /^서랍/ }).click()
  await expect(page.locator('.declined .drawer-row')).toHaveCount(2)
  await page.locator('.declined').getByRole('button', { name: '지우기' }).first().click()
  await expect(page.locator('.declined .drawer-row')).toHaveCount(1)
  await finish(app, root)
})

test('기다리는 동안 판을 고칠 수 있고, 다른 것을 골라도 후보는 그 자리에 남고, 지금 기획에 들어간다', async () => {
  const root = makeRoot()
  const { app, page } = await openExample(root)
  nextAnswer(fakeDir(root), 'ok', 2000)
  const law = page.locator('.law').first()
  const text = (await law.innerText()).trim()
  await law.locator('.conf-dot').click()
  const conf = await page.locator('.lead .conf').innerText()
  const links = await page.locator('.lead-links').innerText()
  await page.locator('.lead .btn.ai').click()
  await expect(page.locator('.ghosts.waiting')).toBeVisible()
  await expect(page.locator('.ai-title')).toHaveText('세계의 규칙 다르게 적기')
  await expect(page.locator('.ai-now')).toContainText(text)

  await page.locator('.person').first().locator('.ed').first().click()
  await page.keyboard.press('Meta+A')
  await page.keyboard.type('기다리며 고친 이름')
  await page.keyboard.press('Enter')
  await expect(page.locator('.lead-name')).toHaveText('기다리며 고친 이름')
  // 띠는 부른 규칙의 것으로 남아 있다.
  await expect(names(page)).toHaveCount(3)
  await expect(page.locator('.ai-title')).toHaveText('세계의 규칙 다르게 적기')
  await expect(page.locator('.ghost-way')).toHaveText(['더 또렷하게', '플레이어가 겪는 일로', '더 짧고 날카롭게'])
  await expect(page.locator('.ghosts')).not.toContainText('기댄 것')
  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(law).toHaveClass(/sel/)
  await expect(law).toContainText('1-1')
  // 글만 바뀌고 확신과 이음은 그대로다.
  await expect(page.locator('.lead .conf')).toHaveText(conf)
  expect(await page.locator('.lead-links').innerText()).toBe(links)
  await expect(page.locator('.person').first()).toContainText('기다리며 고친 이름')
  await finish(app, root)
})

test('멈추면 바로 멈추고, 실패는 까닭과 다시 하기를 보이고, 채울 자리가 없어지면 알린다', async () => {
  const root = makeRoot()
  const { app, page } = await openExample(root)
  nextAnswer(fakeDir(root), 'ok', 20_000)
  await ai(page, '규칙').click()
  await page.getByRole('button', { name: '멈추기' }).click()
  await expect(page.locator('.ai-dock')).toContainText('멈췄습니다')

  nextAnswer(fakeDir(root), 'limit')
  await page.getByRole('button', { name: '다시 하기' }).last().click()
  await expect(page.locator('.ai-dock [role="alert"]')).toContainText('한도에 닿았습니다')
  nextAnswer(fakeDir(root), 'ok')
  await page.locator('.ai-dock').getByRole('button', { name: '다시 하기' }).click()
  await expect(names(page)).toHaveCount(3)

  await page.locator('.law').first().locator('.conf-dot').click()
  await page.locator('.lead .btn.ai').click()
  await expect(names(page)).toHaveCount(3)
  await page.locator('.lead').getByRole('button', { name: '빼기' }).click()
  await expect(page.locator('.ai-dock')).toContainText('채울 자리가 없어졌습니다')
  await finish(app, root)
})

test('빈 기획에서는 먼저 묻고, 답을 한 줄 소개에 넣은 뒤 부른다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  await page.getByRole('button', { name: /^놀이/ }).click()
  await page.getByRole('button', { name: '기획 전체에 놓기' }).click()
  await ai(page, '인물').click()
  await page.getByLabel('무엇을 가장 자주 하나요?').fill('우산으로 빗방울을 튕긴다')
  await page.keyboard.press('Enter')
  await expect(page.locator('.say')).toContainText('우산으로 빗방울을 튕긴다')
  expect(fakeCalls(fakeDir(root))).toHaveLength(0)
  await page.getByRole('button', { name: '보내고 후보 받기' }).click()
  await expect(names(page)).toHaveCount(3)
  expect(JSON.stringify(fakeCalls(fakeDir(root))[0])).toContain('우산으로 빗방울을 튕긴다')
  await finish(app, root)
})

test('레벨 화면에서 고른 구간 다음에 넣는다', async () => {
  const root = makeRoot()
  const { app, page } = await openExample(root)
  await page.getByRole('button', { name: '레벨과 난이도', exact: true }).click()
  await page.locator('.segment').first().locator('small').click()
  await page.locator('.level-head .ai-mini').click()
  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(page.locator('.segment').nth(1)).toContainText('1-1')
  await expect(page.locator('.segment').nth(1)).toHaveClass(/sel/)
  await finish(app, root)
})

test('빈 칸이 있는 조각은 빈 칸만 채우고 적은 칸은 그대로 둔다', async () => {
  const root = makeRoot()
  const { app, page } = await openExample(root)
  await ai(page, '세계의 규칙').click()
  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  const name = await page.locator('.lead-name').innerText()
  // 방금 넣은 규칙은 까닭이 비어 있다.
  await page.locator('.lead .btn.ai').click()
  await expect(page.locator('.ai-title')).toContainText('채우기')
  await expect(page.locator('.ai-now')).toHaveCount(0)
  await expect(names(page).first()).toContainText('까닭')
  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(page.locator('.ai-dock')).toHaveCount(0)
  await expect(page.locator('.lead-name')).toHaveText(name)
  await page.locator('.lead .btn.ai').click()
  await expect(page.locator('.ai-title')).toContainText('다르게 적기')
  await finish(app, root)
})

// 어느 조각을 골라도 자세한 창이 위쪽 줄, 고른 조각, 후보 띠를 가리지 않는다.
for (const index of [0, 1, 2, 3]) {
  test(`자세한 창은 위쪽 줄과 고른 조각과 후보 띠를 가리지 않는다 (보기 ${index + 1})`, async () => {
    const root = makeRoot()
    const { app, page } = await launch(root)
    await page.evaluate(() => localStorage.setItem('ai-told', '1'))
    await page.reload()
    await page.locator('.examples .plan').nth(index).click()
    /** 조각을 하나씩 골라 겹친 것을 모은다. */
    const covered = (): Promise<{ seen: number; bad: string[] }> => page.evaluate(async () => {
      const frame = (): Promise<void> => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())) })
      const ids = [...new Set(Array.from(document.querySelectorAll<HTMLElement>('.board [data-piece]'), (one) => one.dataset.piece ?? ''))]
      const bad: string[] = []
      let seen = 0
      for (const id of ids) {
        const find = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(`.board [data-piece="${CSS.escape(id)}"]`))
        find()[0]?.click()
        await Promise.resolve()
        find()[0]?.scrollIntoView({ block: 'center' })
        await frame()
        const panel = document.querySelector<HTMLElement>('.beside')
        if (!panel || panel.hidden) { bad.push(`${id}: 창이 없음`); continue }
        seen += 1
        const box = panel.getBoundingClientRect()
        const others: [string, Element | null][] = [['위쪽 줄', document.querySelector('.lead')], ['후보 띠', document.querySelector('.ai-dock')], ...find().map((one): [string, Element] => ['고른 조각', one])]
        for (const [name, other] of others) {
          const at = other?.getBoundingClientRect()
          if (at && at.width && box.left < at.right - 1 && box.right > at.left + 1 && box.top < at.bottom - 1 && box.bottom > at.top + 1) bad.push(`${id}: ${name}`)
        }
        if (box.height < 120 || box.bottom > innerHeight || box.right > innerWidth || box.left < 0) bad.push(`${id}: 창이 잘림 ${Math.round(box.height)}`)
      }
      return { seen, bad }
    })
    const check = async (): Promise<void> => {
      const { seen, bad } = await covered()
      expect(seen).toBeGreaterThan(10)
      expect(bad).toEqual([])
    }
    const sizes = [{ width: 1440, height: 868 }, { width: 1280, height: 800 }]
    for (const size of sizes) {
      await page.setViewportSize(size)
      await check()
    }
    // 맨 위의 띠와 목록 아래의 띠를 하나씩 열고 다시 본다.
    for (const button of [ai(page, '인물'), page.locator('.tray .ai-mini').first()]) {
      await page.keyboard.press('Escape')
      await button.click()
      await expect(names(page)).toHaveCount(3)
      for (const size of sizes) {
        await page.setViewportSize(size)
        await check()
      }
    }
    await finish(app, root)
  })
}
