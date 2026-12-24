import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** 시험은 언제나 임시 폴더의 기획만 만진다. */
export const makeRoot = (): string => mkdtempSync(join(tmpdir(), 'game-plans-e2e-'))

export async function launch(root: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: ['.', `--user-data-dir=${join(root, '.user-data')}`],
    env: { ...(process.env as Record<string, string>), GAME_PLANS_ROOT: root, QUIET_WINDOW: '1' }
  })
  return { app, page: await app.firstWindow() }
}
