import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { doneCount, updateAmount } from '../../src/shared/make'
import { HISTORY_LIMIT } from '../../src/main/history'
import { PlanStore } from '../../src/main/planStore'
import type { OpenResult, PlanState, WriteResult } from '../../src/shared/api'
import { EXAMPLES, EXAMPLES_DIR } from './examples'

let root: string
let store: PlanStore
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'game-plans-'))
  store = new PlanStore(root, EXAMPLES_DIR)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const opened = (result: OpenResult): PlanState => {
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
const written = (result: WriteResult): PlanState => {
  if (result.status !== 'ok') throw new Error(JSON.stringify(result))
  return result.state
}
const newPlan = (text = '우산으로 빗방울을 튕긴다'): PlanState => opened(store.create({ first: 'play', text, genres: ['sidescroller'] }))
const retitle = (state: PlanState, title: string, group?: string): PlanState =>
  written(store.save({ folder: state.folder, plan: { ...state.plan, title }, revision: state.revision, label: `제목을 ${title}로`, group }))
const fileOf = (folder: string): string => join(root, folder, 'plan.json')
const onDisk = (folder: string) => JSON.parse(readFileSync(fileOf(folder), 'utf8'))
const editOutside = (folder: string, values: object): void => writeFileSync(fileOf(folder), JSON.stringify({ ...onDisk(folder), ...values }))

describe('만들고 열기', () => {
  it.each([1, 2])('이름을 다 채운 기획의 저장된 완료 수 %i개를 유지하고 총수를 늘려도 되살리지 않는다', (done) => {
    const { folder, plan } = opened(store.createExample('hunt'))
    const amounts = plan.make.amounts.map(one => one.id === 'item' ? { ...one, doneIds: ['t3'], doneUnnamed: 1, done } : one)
    editOutside(folder, { make: { ...plan.make, amounts } })
    const before = readFileSync(fileOf(folder), 'utf8')
    const loaded = opened(store.open(folder)).plan
    expect(readFileSync(fileOf(folder), 'utf8')).toBe(before)
    const more = updateAmount(loaded, 'item', { count: 9 })
    const tools = more.make.amounts.find(one => one.id === 'item')!
    expect(tools.doneIds).toEqual(['t3'])
    expect(doneCount(more, tools)).toBe(done)
  })

  it('적은 말로 폴더를 짓고, 겹치면 번호를 붙이고, 제목이 바뀌어도 폴더는 그대로다', () => {
    const first = newPlan()
    expect(first.folder).toBe('우산으로-빗방울을-튕긴다')
    expect(newPlan().folder).toBe('우산으로-빗방울을-튕긴다-2')
    expect(newPlan('  ../.. ').folder).toBe('기획')
    expect(retitle(first, '비 오는 날').folder).toBe(first.folder)
    expect(store.list()[0]).toMatchObject({ ok: true, title: '비 오는 날', shape: 'stages', line: '우산으로 빗방울을 튕긴다' })
  })

  it('보기 게임은 사본으로 열리고 그림도 따라온다', () => {
    expect(store.examples().map((one) => one.id).sort()).toEqual([...EXAMPLES].sort())
    const one = opened(store.createExample('lantern'))
    const two = opened(store.createExample('lantern'))
    const { who, does, but } = one.plan.intro
    const line = [who, does, but].join(' ')
    expect(store.examples().find((example) => example.id === 'lantern')?.line).toBe(line)
    expect(store.list().find((entry) => entry.folder === one.folder)).toMatchObject({ line })
    expect(two.folder).not.toBe(one.folder)
    expect(two.plan.id).not.toBe(one.plan.id)
    expect(store.picture(one.folder, 'pictures/hero.png')).toMatch(/^data:image\/png;base64,/)
    expect(store.createExample('../hunt').ok).toBe(false)
  })

  it('그림은 기획 폴더 안의 것만 내준다', () => {
    const { folder } = newPlan()
    writeFileSync(join(root, 'secret.png'), 'x')
    expect(store.picture(folder, '../secret.png')).toBeNull()
    expect(store.picture(folder, 'plan.json')).toBeNull()
    expect(store.picture('..', 'secret.png')).toBeNull()
  })
})

describe('저장과 되돌리기', () => {
  it('앱을 껐다 켜도 되돌리고 다시 한다', () => {
    let state = retitle(retitle(newPlan(), '하나'), '둘')
    store = new PlanStore(root, EXAMPLES_DIR)
    state = opened(store.open(state.folder))
    expect(state).toMatchObject({ undo: '제목을 둘로', redo: null })
    state = written(store.undo(state.folder, state.revision))
    expect(onDisk(state.folder).title).toBe('하나')
    expect(state).toMatchObject({ undo: '제목을 하나로', redo: '제목을 둘로' })
    state = written(store.undo(state.folder, state.revision))
    expect(state).toMatchObject({ undo: null, plan: { title: '' } })
    expect(written(store.undo(state.folder, state.revision)).revision).toBe(state.revision)
    state = written(store.redo(state.folder, state.revision))
    expect(state.plan.title).toBe('하나')
    state = retitle(state, '셋')
    expect(state).toMatchObject({ undo: '제목을 셋로', redo: null })
  })

  it('이어지는 고치기는 한 번에 되돌리고, 바뀐 것이 없으면 쌓지 않는다', () => {
    let state = retitle(newPlan(), '처음')
    for (const title of ['ㅂ', '비', '비 오']) state = retitle(state, title, 'title-1')
    expect(retitle(state, '비 오').revision).toBe(state.revision)
    state = written(store.undo(state.folder, state.revision))
    expect(state.plan.title).toBe('처음')
  })

  it('기록은 한도까지만 남고 안 쓰는 파일은 지워진다', () => {
    let state = newPlan()
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) state = retitle(state, `제목 ${i}`)
    expect(readdirSync(join(root, state.folder, '.history'))).toHaveLength(HISTORY_LIMIT + 1)
    expect(state.undo).not.toBeNull()
  }, 30_000)

  it('모르는 칸은 저장과 되돌리기를 거쳐도 남는다', () => {
    const { folder } = newPlan()
    editOutside(folder, { later: { kept: true } })
    const state = retitle(opened(store.open(folder)), '새 제목')
    expect(onDisk(folder).later).toEqual({ kept: true })
    written(store.undo(folder, state.revision))
    expect(onDisk(folder).later).toEqual({ kept: true })
  })

  it('형식에 안 맞는 기획은 쓰지 않는다', () => {
    const state = newPlan()
    const plan = { ...state.plan, tensionWords: 'loud' as 'fight' }
    expect(store.save({ folder: state.folder, plan, revision: state.revision, label: '' })).toMatchObject({ status: 'failed', reason: expect.stringContaining('tensionWords') })
    expect(opened(store.open(state.folder)).revision).toBe(state.revision)
  })
})

describe('밖에서 바뀐 것', () => {
  it('앱이 쓴 것은 알리지 않고 밖에서 고친 것만 한 번 알린다', () => {
    const { folder } = retitle(newPlan(), '내 제목')
    expect(store.changes()).toEqual([])
    editOutside(folder, { title: '에이전트 제목' })
    store.list()
    expect(store.changes()).toMatchObject([{ folder, result: { ok: true, state: { plan: { title: '에이전트 제목' }, undo: '외부에서 수정' } } }])
    expect(store.changes()).toEqual([])
  })

  it('그사이 밖에서 바뀌었으면 쓰지 않고, 덮은 뒤에도 밖의 것으로 되돌릴 수 있다', () => {
    const state = newPlan()
    editOutside(state.folder, { title: '에이전트 제목' })
    const request = { folder: state.folder, plan: { ...state.plan, title: '내 제목' }, revision: state.revision, label: '제목' }
    const answer = store.save(request)
    if (answer.status !== 'conflict') throw new Error(answer.status)
    expect(answer.now.plan.title).toBe('에이전트 제목')
    expect(onDisk(state.folder).title).toBe('에이전트 제목')
    const mine = written(store.save({ ...request, revision: answer.now.revision }))
    expect(onDisk(state.folder).title).toBe('내 제목')
    expect(written(store.undo(state.folder, mine.revision)).plan.title).toBe('에이전트 제목')
  })

  it('못 읽는 파일은 까닭을 말하고 저장도 되돌리기도 덮지 않는다', () => {
    const state = retitle(newPlan(), '하나')
    for (const broken of ['{ "format": 1,', JSON.stringify({ ...onDisk(state.folder), format: 99 })]) {
      writeFileSync(fileOf(state.folder), broken)
      expect(store.changes()).toMatchObject([{ folder: state.folder, result: { ok: false } }])
      expect(store.list()).toMatchObject([{ ok: false, folder: state.folder }])
      expect(store.save({ folder: state.folder, plan: state.plan, revision: state.revision, label: '' }).status).toBe('failed')
      expect(store.undo(state.folder, state.revision).status).toBe('failed')
      expect(readFileSync(fileOf(state.folder), 'utf8')).toBe(broken)
    }
  })

  it('생기거나 없어진 기획을 알린다', () => {
    const { folder } = newPlan()
    mkdirSync(join(root, '새것'))
    writeFileSync(fileOf('새것'), readFileSync(fileOf(folder)))
    rmSync(join(root, folder), { recursive: true })
    expect(store.changes().map(({ folder: name, result }) => [name, result.ok])).toEqual([[folder, false], ['새것', true]])
    expect(store.changes()).toEqual([])
  })

  it('기록만 쓰고 멈췄거나 기록이 깨져도 지금 파일은 그대로 열린다', () => {
    const before = newPlan()
    const file = readFileSync(fileOf(before.folder))
    retitle(before, '하나')
    writeFileSync(fileOf(before.folder), file)
    expect(opened(store.open(before.folder))).toMatchObject({ undo: null, redo: '제목을 하나로', plan: { title: '' } })
    writeFileSync(join(root, before.folder, '.history', 'index.json'), 'x')
    expect(opened(store.open(before.folder))).toMatchObject({ undo: null, redo: null, revision: before.revision })
  })
})
