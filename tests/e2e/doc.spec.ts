import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { asset, fakeGames, lanternGame, LINK, room } from './fakeGame'
import { launch, makeRoot } from './launch'

const field = (page: Page, key: string) => page.locator(`.doc [data-field="${key}"]`)
const toc = (page: Page) => page.getByRole('navigation', { name: '목차' })
const caret = (page: Page) => page.evaluate(() => ({ field: (document.activeElement as HTMLElement).dataset.field, at: document.getSelection()?.focusOffset }))
const top = (page: Page) => page.locator('.doc').evaluate((doc) => Math.round(doc.scrollTop))
const saved = (page: Page): Promise<void> => expect(page.locator('.saved')).toHaveText('저장됨')
const shoot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, scale: 'css' })
}
function readPlan(root: string) {
  const [folder] = readdirSync(root).filter((name) => !name.startsWith('.'))
  return JSON.parse(readFileSync(join(root, folder, 'plan.json'), 'utf8'))
}

interface Opened { app: ElectronApplication; page: Page; root: string }
async function openExample(name: string): Promise<Opened> {
  const root = makeRoot()
  const { app, page } = await launch(root)
  page.setDefaultTimeout(5_000)
  await page.evaluate(() => localStorage.setItem('ai-told', '1'))
  await page.reload()
  await page.setViewportSize({ width: 1440, height: 868 })
  await page.locator('.examples .plan', { hasText: name }).click()
  await expect(page.locator('.doc')).toBeVisible()
  return { app, page, root }
}
async function finish({ app, root }: Opened): Promise<void> {
  await app.close()
  rmSync(root, { recursive: true, force: true })
}

test('빈 기획은 첫 문단에서 바로 쓰고, Enter로 이어 쓰고, 다시 열면 그대로다', async () => {
  const root = makeRoot()
  const first = await launch(root)
  const { page } = first
  page.setDefaultTimeout(5_000)
  await page.getByRole('button', { name: /^플레이/ }).click()
  await page.keyboard.type('벽을 밀어 길을 낸다')
  await page.getByRole('button', { name: '기획 시작하기' }).click()
  await expect(field(page, 'intro:does')).toHaveText('벽을 밀어 길을 낸다')
  await expect(field(page, 'intro:who')).toBeFocused()
  await shoot(page, 'doc-blank')
  await page.keyboard.type('갇힌 석공이')
  await page.keyboard.press('Enter')
  await expect(field(page, 'intro:but')).toBeFocused()
  await page.keyboard.type('천장이 내려온다')
  await page.keyboard.press('Enter')
  await saved(page)
  await first.app.close()

  const second = await launch(root)
  await second.page.locator('.plan').first().click()
  await expect(second.page.locator('.doc-say')).toHaveText('갇힌 석공이 벽을 밀어 길을 낸다, 천장이 내려온다')
  await finish({ ...second, root })
})

test('문단에서 쓰다가 관계도에 다녀오면 글자가 남고, 같은 자리에서 이어 쓴다', async () => {
  const opened = await openExample('마지막 사전')
  const { page, root } = opened
  const person = readPlan(root).story.people[0]
  await toc(page).getByRole('button', { name: '이야기와 인물' }).click()
  await toc(page).getByRole('button', { name: person.name, exact: true }).click()
  const want = field(page, `${person.id}:want`)
  await want.click()
  await page.keyboard.press('Meta+ArrowDown')
  await page.keyboard.type(' 꼭')
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft')
  const before = { ...(await caret(page)), top: await top(page) }
  expect(before.field).toBe(`${person.id}:want`)
  expect(before.top).toBeGreaterThan(0)
  await shoot(page, 'doc-person')

  await page.getByRole('button', { name: '인물 관계도 열기' }).click()
  await expect(page.locator('.people .canvas-unit.sel')).toContainText(person.name)
  await page.getByRole('button', { name: '문서로 돌아가기' }).click()
  await expect(want).toHaveText(`${person.want} 꼭`)
  expect({ ...(await caret(page)), top: await top(page) }).toEqual(before)
  await page.keyboard.type('!')
  await expect(want).toHaveText(`${person.want}! 꼭`)
  await finish(opened)
})

test('쓰던 인물을 도구에서 빼면 그 장의 제목으로 돌아온다', async () => {
  const opened = await openExample('마지막 사전')
  const { page, root } = opened
  const person = readPlan(root).story.people[0]
  await toc(page).getByRole('button', { name: '이야기와 인물' }).click()
  await toc(page).getByRole('button', { name: person.name, exact: true }).click()
  await page.getByRole('button', { name: '인물 관계도 열기' }).click()
  await page.locator('.lead').getByRole('button', { name: '빼기' }).click()
  await page.getByRole('button', { name: '문서로 돌아가기' }).click()
  await expect(page.locator('[data-part="chapter:story"] > h2')).toBeInViewport()
  await expect(field(page, `${person.id}:name`)).toHaveCount(0)
  await finish(opened)
})

test('이름을 한 번 고치면 문서와 관계도에 함께 바뀌고, 되돌리고, 내보낸 글에도 나온다', async () => {
  const opened = await openExample('마지막 사전')
  const { page, root } = opened
  const person = readPlan(root).story.people[0]
  const name = field(page, `${person.id}:name`)
  await name.fill('새 이름')
  await name.blur()
  await toc(page).getByRole('button', { name: '이야기와 인물' }).click()
  await expect(toc(page).getByRole('button', { name: '새 이름', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '장면 순서와 인물 관계도 열기' }).click()
  await expect(page.locator('.people .canvas-unit', { hasText: '새 이름' })).toHaveCount(1)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await page.getByRole('button', { name: '문서로 돌아가기' }).click()
  await expect(name).toHaveText(person.name)
  await page.getByRole('button', { name: '다시 하기' }).click()
  await expect(name).toHaveText('새 이름')
  await saved(page)
  expect(readPlan(root).story.people[0].name).toBe('새 이름')
  await finish(opened)
})

test('장 끝에서 더하고, 이름 없이 그만두면 남지 않고, 연결된 항목으로 옮겨 간다', async () => {
  const opened = await openExample('마지막 사전')
  const { page } = opened
  const story = page.locator('[data-part="chapter:story"]')
  const names = story.locator('[data-field$=":name"]')
  const count = await names.count()
  await story.getByRole('button', { name: '+ 인물' }).click()
  await page.keyboard.press('Enter')
  await expect(names).toHaveCount(count)
  await story.getByRole('button', { name: '+ 인물' }).click()
  await page.keyboard.type('등대지기')
  await page.keyboard.press('Enter')
  await expect(names).toHaveCount(count + 1)
  // 새 인물의 빈 칸이 이어서 나온다.
  await page.keyboard.type('불을 켜고 싶다')
  await page.keyboard.press('Enter')
  await expect(story).toContainText('불을 켜고 싶다')

  await names.first().click()
  const link = page.locator('.side-link').first()
  const other = await link.locator('span').innerText()
  await link.click()
  await expect(page.locator('.doc-side h2')).toHaveText(other)
  await expect(page.locator('.doc-piece.sel')).toBeInViewport()
  await finish(opened)
})

test('AI 후보는 부를 때만 옆에 나오고, 고른 것만 문서에 들어간다', async () => {
  const opened = await openExample('마지막 사전')
  const { page } = opened
  await toc(page).getByRole('button', { name: '세계관' }).click()
  const laws = page.locator('[data-part="chapter:world"] [data-field$=":text"]')
  const count = await laws.count()
  await expect(page.locator('.ai-dock')).toHaveCount(0)
  await page.getByRole('button', { name: '세계의 규칙 AI 후보', exact: true }).click()
  await expect(page.locator('.doc-side .ghost-name')).toHaveCount(3)
  await expect(laws).toHaveCount(count)
  await shoot(page, 'doc-ai')
  await page.getByRole('button', { name: '고르기', exact: true }).first().click()
  await expect(laws).toHaveCount(count + 1)
  await expect(page.locator('.doc-piece.sel')).toBeInViewport()
  await finish(opened)
})

test('모든 도구를 문서에서 열고 돌아온다', async () => {
  const opened = await openExample('마지막 사전')
  const { page } = opened
  const tools = page.locator('.tool-row')
  await page.getByRole('button', { name: '도구', exact: true }).click()
  await shoot(page, 'doc-tools')
  const names = await tools.locator('b').allInnerTexts()
  expect(names).toEqual(['기획 전체', '소개와 재미', '세계관', '이야기와 인물', '규칙과 성장', '낱말, 잊힌 것', '레벨과 난이도', '화면과 조작', '제작 분량'])
  await page.keyboard.press('Escape')
  for (const name of names) {
    await page.getByRole('button', { name: '도구', exact: true }).click()
    await tools.filter({ hasText: name }).first().click()
    await expect(page.locator('.rail [aria-current="page"]')).toHaveText(name)
    await page.getByRole('button', { name: '문서로 돌아가기' }).click()
    await expect(page.locator('.doc')).toBeVisible()
  }
  await page.getByRole('button', { name: '만들기', exact: true }).click()
  await expect(page.locator('.rail [aria-current="page"]')).toHaveText('만들기')
  await finish(opened)
})

test('좁은 창에서는 오른쪽이 접히고, 펴도 본문을 가리지 않는다', async () => {
  const opened = await openExample('첫차 전까지')
  const { page } = opened
  const side = page.locator('.doc-side')
  await expect(side).toBeVisible()
  await page.setViewportSize({ width: 900, height: 640 })
  await expect(side).toHaveCount(0)
  await shoot(page, 'doc-narrow')
  await page.getByRole('button', { name: '관련 도구', exact: true }).click()
  await expect(side).toBeVisible()
  const [doc, aside] = await Promise.all([page.locator('.doc').boundingBox(), side.boundingBox()])
  if (!doc || !aside) throw new Error('화면에 없음')
  expect(doc.x + doc.width).toBeLessThanOrEqual(aside.x + 1)
  expect(doc.width).toBeGreaterThan(400)
  expect(await page.locator('.doc').evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0)
  await shoot(page, 'doc-narrow-open')
  await finish(opened)
})

test('목차로 다른 인물에 간 뒤 도구에 다녀오면 먼저 쓰던 인물로 튀지 않는다', async () => {
  const opened = await openExample('마지막 사전')
  const { page, root } = opened
  const [first, second] = readPlan(root).story.people
  await field(page, `${first.id}:want`).click()
  await toc(page).getByRole('button', { name: second.name, exact: true }).click()
  const before = await top(page)
  await page.getByRole('button', { name: '인물 관계도 열기' }).click()
  await page.getByRole('button', { name: '문서로 돌아가기' }).click()
  await expect(page.locator('.doc-side h2')).toHaveText(second.name)
  expect(await top(page)).toBe(before)
  await finish(opened)
})

test('한글을 조합하던 중에 도구로 가도 마지막 글자가 남는다', async () => {
  const opened = await openExample('마지막 사전')
  const { page, root } = opened
  const [person] = readPlan(root).story.people
  const want = field(page, `${person.id}:want`)
  await want.click()
  await page.keyboard.press('Meta+ArrowDown')
  const input = await page.context().newCDPSession(page)
  await input.send('Input.imeSetComposition', { text: '한', selectionStart: 1, selectionEnd: 1 })
  await expect(want).toHaveText(`${person.want}한`)
  await page.getByRole('button', { name: '인물 관계도 열기' }).click()
  await page.getByRole('button', { name: '문서로 돌아가기' }).click()
  await expect(want).toHaveText(`${person.want}한`)
  await expect(want).toBeFocused()
  await page.keyboard.type('글')
  await expect(want).toHaveText(`${person.want}한글`)
  await finish(opened)
})

test('「검토할 항목」의 글은 그 문단으로, 배치 문제는 그 도구로 간다', async () => {
  const root = makeRoot()
  const plan = JSON.parse(readFileSync('resources/examples/rpg/plan.json', 'utf8'))
  const [person] = plan.story.people
  mkdirSync(join(root, 'review'))
  writeFileSync(join(root, 'review', 'plan.json'), JSON.stringify({ ...plan, title: '검토할 기획', reviews: [{ id: 'r1', what: '인물의 목표를 다시 읽기', why: '세계의 규칙을 고쳤습니다', piece: person.id }] }))
  const { app, page } = await launch(root)
  page.setDefaultTimeout(5_000)
  await page.locator('.plan', { hasText: '검토할 기획' }).first().click()
  await page.getByRole('button', { name: /^검토할 항목/ }).click()
  await page.locator('.review', { hasText: '다시 읽기' }).click()
  await expect(page.locator('.doc-piece.sel h4')).toHaveText(person.name)
  await expect(page.locator('.doc-piece.sel')).toBeInViewport()
  await page.getByRole('button', { name: /^검토할 항목/ }).click()
  await page.locator('.review', { hasText: '레벨에 배치 안 됨' }).click()
  await expect(page.locator('main.story')).toBeVisible()
  await finish({ app, page, root })
})

test('기획에 넣은 그림이 그 항목 옆에 보이고, 누르면 크게 열린다', async () => {
  const opened = await openExample('마지막 등불')
  const { page } = opened
  const hunter = page.locator('.doc [data-part="hunter"]')
  await hunter.scrollIntoViewIfNeeded()
  await expect(hunter.locator('.doc-art img')).toBeVisible()
  await expect(page.locator('[data-part="chapter:look"] .doc-art.full img')).toHaveCount(1)
  // 앱이 고른 아이콘만 있는 규칙이나 행동에는 그림 자리를 두지 않는다.
  await expect(page.locator('[data-part="chapter:rules"] .doc-art')).toHaveCount(0)
  await hunter.locator('.doc-art button').click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.locator('img')).toBeVisible()
  // 큰 그림이 창을 넘쳐 잘리지 않는다.
  expect(await sheet.evaluate((box) => box.scrollHeight - box.clientHeight)).toBeLessThanOrEqual(0)
  await shoot(page, 'art-large')
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await shoot(page, 'art-story')
  await finish(opened)
})

test('게임에 있는 그림은 진짜 그림으로 바뀌고, 이어지지 않은 배경과 방은 그 장의 끝에 모인다', async () => {
  const opened = await openExample('마지막 등불')
  const { app, page, root } = opened
  const plan = readPlan(root)
  const game = lanternGame(plan.id)
  const art = game.assets[0].picture
  await fakeGames(app, [{ link: LINK, name: game.name, plan: plan.id }], { ok: true, game: {
    ...game,
    assets: [...game.assets, asset('sky', '밤하늘', { kind: 'background', role: null, picture: game.rooms[0].picture }), ...Array.from({ length: 14 }, (_, i) => asset(`box${i}`, `상자 ${i}`, { kind: 'prop', role: null, picture: art }))],
    rooms: [...game.rooms, room('draft', '만드는 방', { inGame: false, picture: game.rooms[0].picture })]
  } })
  await page.reload()
  await page.locator('.plan').first().click()
  const chapter = (id: string) => page.locator(`[data-part="chapter:${id}"]`)
  await expect(page.locator('.doc [data-part="hunter"] .made-tag')).toHaveText('게임에 있음')
  await expect(page.locator('.doc [data-part="ruin"] .doc-art img')).toHaveCount(1)
  await expect(chapter('world').locator('.doc-gallery')).toContainText('밤하늘')
  await expect(chapter('level').locator('.doc-gallery figure')).toHaveCount(2)
  await expect(chapter('level').locator('.doc-gallery')).toContainText('만드는 중')
  expect(await chapter('level').locator('.doc-gallery figure').first().evaluate((one) => one.clientWidth)).toBeGreaterThan(180)
  await expect(chapter('look').locator('.doc-art figcaption')).toHaveText('게임의 방 「노을 폐허」')
  const items = chapter('items').locator('.doc-gallery figure')
  await expect(items).toHaveCount(12)
  await chapter('items').getByRole('button', { name: /개 더 보기/ }).click()
  await expect(items).toHaveCount(17)
  for (const id of ['world', 'story', 'items', 'level', 'look']) {
    await chapter(id).evaluate((box) => box.scrollIntoView())
    await shoot(page, `art-game-${id}`)
    const gallery = chapter(id).locator('.doc-gallery')
    if (await gallery.count()) await gallery.scrollIntoViewIfNeeded()
    await shoot(page, `art-game-${id}-end`)
  }
  // 도구에 다녀와도 보던 자리가 밀리지 않는다.
  const before = await top(page)
  await page.locator('.doc-side .btn.pri').click()
  await page.getByRole('button', { name: '문서로 돌아가기' }).click()
  await expect.poll(() => top(page)).toBe(before)
  await finish(opened)
})
