import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IdeaProblem } from '../shared/api'
import { findClaude } from './findClaude'

const MODEL = 'claude-opus-5-6'
const EFFORT = 'low'
const TIMEOUT_MS = 90_000
/** 멈추라고 해도 이만큼 안에 끝나지 않으면 강제로 끝낸다. */
const KILL_MS = 3000

export type ClaudeAnswer = { status: 'ok'; answer: unknown } | { status: 'stopped' } | { status: 'failed'; problem: IdeaProblem }

export interface AskOptions {
  text: string
  schema: object
  signal: AbortSignal
  env?: NodeJS.ProcessEnv
  timeoutMs?: number
}

/**
 * `claude -p`에 한 번 묻는다. 도구, 설정, MCP를 모두 빼서 글을 읽고 답하는 것밖에 하지 못한다. 작업 폴더는 빈 임시 폴더다.
 * 멈추거나 시간이 지나면 claude가 끝나기를 기다리지 않고 곧바로 답한다.
 */
export async function askClaude({ text, schema, signal, env = process.env, timeoutMs = TIMEOUT_MS }: AskOptions): Promise<ClaudeAnswer> {
  // 처음에는 로그인 셸을 묻느라 몇 초 걸릴 수 있다. 그동안에도 멈출 수 있다.
  const aborted = new Promise<'aborted'>((resolve) => signal.addEventListener('abort', () => resolve('aborted'), { once: true }))
  const claude = await Promise.race([findClaude(env), aborted])
  if (claude === 'aborted' || signal.aborted) return { status: 'stopped' }
  if (!claude) return { status: 'failed', problem: 'missing' }
  const cwd = mkdtempSync(join(tmpdir(), 'game-planner-ai-'))
  const args = [
    '-p', '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
    '--setting-sources', '', '--no-session-persistence', '--disable-slash-commands',
    '--model', env.GAME_PLANNER_MODEL || MODEL, '--effort', env.GAME_PLANNER_EFFORT || EFFORT
  ]
  return new Promise((resolve) => {
    const child = spawn(claude.path, args, { cwd, env: claudeEnv(env, claude.searchPath), stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    let errors = ''
    let killer: NodeJS.Timeout | undefined
    const settle = (answer: ClaudeAnswer): void => {
      clearTimeout(timer)
      signal.removeEventListener('abort', stop)
      resolve(answer)
    }
    const giveUp = (answer: ClaudeAnswer): void => {
      child.kill('SIGTERM')
      killer = setTimeout(() => child.kill('SIGKILL'), KILL_MS)
      settle(answer)
    }
    const stop = (): void => giveUp({ status: 'stopped' })
    const timer = setTimeout(() => giveUp({ status: 'failed', problem: 'timeout' }), timeoutMs)
    signal.addEventListener('abort', stop)

    child.stdout.setEncoding('utf8').on('data', (chunk: string) => { out += chunk })
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => { errors += chunk })
    child.on('error', (error) => {
      console.error('claude를 돌리지 못했습니다:', error)
      rmSync(cwd, { recursive: true, force: true })
      settle({ status: 'failed', problem: 'missing' })
    })
    child.on('close', () => {
      clearTimeout(killer)
      rmSync(cwd, { recursive: true, force: true })
      settle(readOutput(out, errors))
    })
    // 글을 다 읽기 전에 claude가 끝나면 나는 오류다. 까닭은 close에서 읽는다.
    child.stdin.on('error', () => {})
    child.stdin.end(text)
  })
}

/**
 * 부모 Claude Code 세션의 변수를 모두 빼고, 로그인을 가리키는 것만 남긴다.
 * API 열쇠도 뺀다. 있으면 구독이 아니라 따로 돈이 나가는 쪽으로 불린다.
 */
function claudeEnv(env: NodeJS.ProcessEnv, searchPath: string): NodeJS.ProcessEnv {
  const kept = Object.entries(env).filter(([name]) => {
    if (name === 'CLAUDE_CONFIG_DIR' || name === 'CLAUDE_CODE_OAUTH_TOKEN') return true
    return !/^(CLAUDE|ANTHROPIC_|AI_AGENT$)/.test(name)
  })
  // 인터넷이 없을 때 오래 다시 걸지 않고 까닭을 알려 주게 한다.
  return { ...Object.fromEntries(kept), PATH: searchPath, CLAUDE_CODE_MAX_RETRIES: '2' }
}

function readOutput(out: string, errors: string): ClaudeAnswer {
  let result: unknown
  try {
    result = JSON.parse(out)
  } catch {
    console.error('claude의 답을 읽지 못했습니다:', (errors || out).slice(0, 2000))
    return { status: 'failed', problem: problemOf(errors || out) ?? 'answer' }
  }
  if (typeof result !== 'object' || result === null) return { status: 'failed', problem: 'answer' }
  const isError = 'is_error' in result && result.is_error === true
  if (!isError && 'structured_output' in result && result.structured_output) return { status: 'ok', answer: result.structured_output }
  const said = ['api_error', 'api_error_status', 'result'].map((key) => String((result as Record<string, unknown>)[key] ?? '')).join(' ')
  console.error('claude가 답하지 못했습니다:', said.slice(0, 2000))
  return { status: 'failed', problem: problemOf(said) ?? (isError ? 'other' : 'answer') }
}

function problemOf(said: string): IdeaProblem | null {
  if (/no_credential|not logged in|\/login|authentication|oauth|\b401\b/i.test(said)) return 'login'
  if (/usage limit|hit your|limit reached|rate.?limit|\b429\b/i.test(said)) return 'limit'
  if (/connection_failed|connection (error|refused)|unable to connect|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|network/i.test(said)) return 'network'
  return null
}
