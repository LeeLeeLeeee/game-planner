import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// 화면 시험과 단위 시험 모두 저장소 루트에서 돈다. Playwright는 import.meta를 모른다.
const FAKE = join(process.cwd(), 'tests/fake-claude.mjs')

export type FakeMode = 'ok' | 'few' | 'empty' | 'login' | 'limit' | 'network' | 'other' | 'weird'
export interface FakeCall { text: string; args: string[]; cwd: string; env: string[] }

/** 가짜 claude를 쓰게 하는 환경 변수. */
export const fakeClaudeEnv = (dir: string): Record<string, string> => ({ GAME_PLANNER_CLAUDE: FAKE, FAKE_CLAUDE_DIR: dir })

/** 다음부터 할 답을 정한다. */
export function nextAnswer(dir: string, mode: FakeMode, delayMs = 0): void {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'next.json'), JSON.stringify({ mode, delayMs }))
}

/** 가짜 claude가 받은 것들. 부른 차례다. */
export function fakeCalls(dir: string): FakeCall[] {
  if (!existsSync(dir)) return []
  const count = readdirSync(dir).filter((name) => name.startsWith('call-')).length
  return Array.from({ length: count }, (_, i) => JSON.parse(readFileSync(join(dir, `call-${i + 1}.json`), 'utf8')) as FakeCall)
}
