import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { askClaude } from '../../src/main/askClaude'
import { findClaude } from '../../src/main/findClaude'
import { IdeaDesk } from '../../src/main/ideas'
import type { IdeaRequest } from '../../src/shared/api'
import { fakeCalls, fakeClaudeEnv, nextAnswer, type FakeMode } from '../fakeClaude'
import { example } from './examples'

let dir: string
let env: NodeJS.ProcessEnv
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'fake-claude-'))
  env = { PATH: process.env.PATH, ...fakeClaudeEnv(dir) }
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

const request = (more: Partial<IdeaRequest> = {}): IdeaRequest => ({ id: 'a', plan: example('hunt'), target: { do: 'add', kind: 'person' }, shown: [], ...more })
const asked = () => vi.waitFor(() => expect(fakeCalls(dir)).toHaveLength(1), 5000)

it('후보 셋을 받고, 없는 번호는 버린다', async () => {
  const result = await new IdeaDesk(env).ask(request())
  if (result.status !== 'ok') throw new Error(JSON.stringify(result))
  expect(result.ideas).toHaveLength(3)
  expect(result.ideas[0].uses).toHaveLength(1)
})

it('도구 없이, 빈 폴더에서, 부모 세션과 API 열쇠를 빼고 부른다', async () => {
  await new IdeaDesk({ ...env, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'x', ANTHROPIC_API_KEY: 'x', CLAUDE_CONFIG_DIR: '/tmp/x' }).ask(request())
  const [{ args, cwd, env: names, text }] = fakeCalls(dir)
  expect(args[args.indexOf('--tools') + 1]).toBe('')
  expect(args[args.indexOf('--model') + 1]).toBe('claude-opus-5-6')
  expect(cwd).toContain('game-planner-ai-')
  expect(names).toContain('CLAUDE_CONFIG_DIR')
  expect(names).not.toEqual(expect.arrayContaining(['CLAUDECODE']))
  expect(names.filter((name) => /SESSION|ANTHROPIC/.test(name))).toEqual([])
  expect(text).toContain('첫차 전까지')
})

it.each<[FakeMode, string]>([['login', '로그인'], ['limit', '한도'], ['network', '인터넷'], ['other', '잠시 뒤'], ['weird', '쓸 만한'], ['empty', '쓸 만한']])('%s: 까닭을 우리말로 알린다', async (mode, said) => {
  nextAnswer(dir, mode)
  const result = await new IdeaDesk(env).ask(request())
  expect(result).toMatchObject({ status: 'failed', problem: mode === 'weird' || mode === 'empty' ? 'answer' : mode, reason: expect.stringContaining(said) })
})

it('겹치는 후보를 거르면 있는 만큼 보인다', async () => {
  nextAnswer(dir, 'few')
  expect(await new IdeaDesk(env).ask(request())).toMatchObject({ status: 'ok', ideas: [{}] })
})

it('claude가 없으면 설치를 알린다', async () => {
  expect(await new IdeaDesk({ ...env, GAME_PLANNER_CLAUDE: join(dir, 'none') }).ask(request())).toMatchObject({ problem: 'missing' })
})

it('하나를 멈춰도 다른 것은 끝까지 간다', async () => {
  nextAnswer(dir, 'ok', 1500)
  const desk = new IdeaDesk(env)
  const first = desk.ask(request())
  await asked()
  const second = desk.ask(request({ id: 'b', target: { do: 'pillar' } }))
  const before = performance.now()
  desk.stop('a')
  expect(await first).toEqual({ status: 'stopped' })
  expect(performance.now() - before).toBeLessThan(500)
  expect(await second).toMatchObject({ status: 'ok' })
})

it('시간이 지나면 멈추고 알린다', async () => {
  nextAnswer(dir, 'ok', 5000)
  const answer = await askClaude({ text: '', schema: {}, signal: new AbortController().signal, env, timeoutMs: 300 })
  expect(answer).toEqual({ status: 'failed', problem: 'timeout' })
})

it('PATH에 있는 claude를 찾는다', async () => {
  symlinkSync(env.GAME_PLANNER_CLAUDE!, join(dir, 'claude'))
  expect(await findClaude({ PATH: `/none:${dir}` })).toMatchObject({ path: join(dir, 'claude') })
})
