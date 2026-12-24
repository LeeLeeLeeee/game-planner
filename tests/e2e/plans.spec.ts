import { expect, test } from '@playwright/test'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PlanChanged } from '../../src/shared/api'
import { fakeCalls, nextAnswer } from '../fakeClaude'
import { fakeDir, launch, makeRoot } from './launch'

declare global {
  interface Window { heard: PlanChanged[] }
}

test('기획을 만들어 고치고, 껐다 켜서 되돌리고, 밖에서 고친 것을 듣는다', async () => {
  const root = makeRoot()
  const first = await launch(root)
  await expect(first.page.locator('#root')).not.toBeEmpty()
  expect(await first.page.evaluate(() => 'require' in window)).toBe(false)
  const folder = await first.page.evaluate(async () => {
    const made = await window.planner.createExample('hunt')
    if (!made.ok) throw new Error(made.reason)
    const { folder, plan, revision } = made.state
    const answer = await window.planner.save({ folder, plan: { ...plan, title: '새 제목' }, revision, label: '제목 고치기' })
    if (answer.status !== 'ok') throw new Error(answer.status)
    return folder
  })
  await first.app.close()

  const second = await launch(root)
  const undone = await second.page.evaluate(async (name) => {
    window.heard = []
    window.planner.onChanged((change) => window.heard.push(change))
    const opened = await window.planner.open(name)
    if (!opened.ok) throw new Error(opened.reason)
    const answer = await window.planner.undo(name, opened.state.revision)
    if (answer.status !== 'ok') throw new Error(answer.status)
    return { before: opened.state.plan.title, undo: opened.state.undo, after: answer.state.plan.title }
  }, folder)
  expect(undone).toEqual({ before: '새 제목', undo: '제목 고치기', after: '첫차 전까지' })

  const file = join(root, folder, 'plan.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), title: '에이전트가 고침' }))
  await expect.poll(() => second.page.evaluate(() => window.heard.map(({ result }) => (result.ok ? result.state.plan.title : result.reason))), { timeout: 10_000 }).toEqual(['에이전트가 고침'])
  await second.app.close()
  rmSync(root, { recursive: true, force: true })
})

test('화면이 저장하느라 닫기를 한 번 멈춰도, 저장한 뒤 앱까지 꺼진다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  // 크로미움은 사람이 한 번이라도 누른 화면에서만 beforeunload로 닫기를 멈출 수 있게 한다.
  await page.locator('body').click()
  await page.evaluate(() => {
    let isSaved = false
    window.addEventListener('beforeunload', (event) => {
      if (isSaved) return
      event.preventDefault()
      isSaved = true
      setTimeout(() => window.close(), 200)
    })
  })
  const closed = app.waitForEvent('close', { timeout: 10_000 })
  await app.evaluate(({ app: main }) => main.quit())
  await closed
  rmSync(root, { recursive: true, force: true })
})

test('AI 후보를 받고, 만드는 중에 멈춘다', async () => {
  const root = makeRoot()
  const { app, page } = await launch(root)
  const ask = (id: string) => page.evaluate(async (request) => {
    const made = await window.planner.createExample('shop')
    if (!made.ok) throw new Error(made.reason)
    return window.planner.askIdeas({ id: request, plan: made.state.plan, target: { do: 'add', kind: 'law' }, shown: [] })
  }, id)
  const got = await ask('a')
  expect(got.status === 'ok' && got.ideas.length).toBe(3)

  nextAnswer(fakeDir(root), 'ok', 20_000)
  const slow = ask('b')
  await expect.poll(() => fakeCalls(fakeDir(root)).length).toBe(2)
  await page.evaluate(() => window.planner.stopIdeas('b'))
  expect(await slow).toEqual({ status: 'stopped' })
  await app.close()
  rmSync(root, { recursive: true, force: true })
})
