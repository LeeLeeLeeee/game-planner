import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeClaudeEnv } from '../fakeClaude'

/** 시험은 언제나 임시 폴더의 기획만 만진다. */
export const makeRoot = (): string => mkdtempSync(join(tmpdir(), 'game-plans-e2e-'))

/** 가짜 claude의 답을 정하고 받은 글을 보는 폴더. nextAnswer와 fakeCalls에 넘긴다. */
export const fakeDir = (root: string): string => join(root, '.fake-claude')

/** 시험에서는 언제나 가짜 claude를 쓴다. 진짜 AI를 부르지 않는다. 사용자의 게임 목록도 읽지 않는다. */
export async function launch(root: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: ['.', `--user-data-dir=${join(root, '.user-data')}`],
    env: { ...(process.env as Record<string, string>), GAME_PLANS_ROOT: root, WB_USER_DATA: join(root, '.workbench-data'), QUIET_WINDOW: '1', ...fakeClaudeEnv(fakeDir(root)) }
  })
  return { app, page: await app.firstWindow() }
}

/** 문서로 열린 기획에서 「기획 전체」 도구로 간다. */
export async function toBoard(page: Page): Promise<void> {
  await page.getByRole('button', { name: '도구', exact: true }).click()
  await page.locator('.tool-row', { hasText: '기획 전체' }).click()
}
