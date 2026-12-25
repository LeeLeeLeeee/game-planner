import { chmodSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppOpener } from '../../src/main/openApp'
import type { AixelRequest } from '../../src/shared/game'
import { tempFolder, write } from './linkFixtures'

// 진짜 앱 대신 같은 약속으로 답하는 짧은 스크립트를 띄운다.

const request: AixelRequest = { library: '/library', screen: 'new-asset', kind: 'character', name: "창병 '둘'", request: '', plan: { id: 'plan-1', piece: 'spear' } }

function script(root: string, path: string, body: string): void {
  write(root, path, `#!/bin/sh\n${body}\n`)
  chmodSync(join(root, path), 0o755)
}

function fakeApp(options: { handoff: number; built?: string; dev?: string }): { root: string; opener: AppOpener; got(name: string): string } {
  const root = tempFolder('app')
  write(root, 'package.json', { name: 'aixel', scripts: { dev: 'sh dev.sh' } })
  write(root, 'node_modules/electron/path.txt', 'electron')
  write(root, 'out/main/index.js', options.built ?? 'AIXEL_OPEN_HANDOFF new-asset')
  script(root, 'node_modules/electron/dist/electron', `printf '%s' "$AIXEL_OPEN" > handed; printf '%s' "$AIXEL_OPEN_HANDOFF" > flag; exit ${options.handoff}`)
  script(root, 'dev.sh', options.dev ?? `printf '%s' "$AIXEL_OPEN" > started; env > env; echo 'starting electron app...'`)
  vi.stubEnv('GAME_PLANNER_AIXEL', root)
  vi.stubEnv('ELECTRON_RENDERER_URL', 'http://localhost:5173')
  const got = (name: string): string => (existsSync(join(root, name)) ? readFileSync(join(root, name), 'utf8') : '')
  return { root, opener: new AppOpener('/planner', tempFolder('logs')), got }
}
afterEach(() => vi.unstubAllEnvs())

describe('다른 앱 열기', () => {
  it('떠 있는 앱에 요청을 넘긴다', async () => {
    const { opener, got } = fakeApp({ handoff: 0 })
    expect(await opener.aixel(request)).toMatchObject({ status: 'opened' })
    expect(JSON.parse(got('handed'))).toEqual(request)
    expect(got('flag')).toBe('1')
    expect(got('started')).toBe('')
  })

  it('떠 있는 앱이 없으면 요청을 담아 새로 띄운다', async () => {
    const { opener, got } = fakeApp({ handoff: 3 })
    expect(await opener.aixel(request)).toEqual({ status: 'started', message: expect.stringContaining('aixel을 실행하는 중') })
    expect(JSON.parse(got('started'))).toEqual(request)
    expect(got('env')).not.toMatch(/ELECTRON_RENDERER_URL|AIXEL_OPEN_HANDOFF/)
  })

  it('빌드한 앱이 이 요청을 모르면 넘기지 않고 새로 띄운다', async () => {
    const { opener, got } = fakeApp({ handoff: 0, built: 'AIXEL_OPEN_HANDOFF' })
    expect(await opener.aixel(request)).toMatchObject({ status: 'started' })
    expect(got('handed')).toBe('')
  })

  it('띄우지 못하면 기록이 있는 곳을 알린다', async () => {
    const { opener } = fakeApp({ handoff: 3, dev: 'exit 1' })
    expect(await opener.aixel(request)).toMatchObject({ status: 'failed', reason: expect.stringContaining('aixel.log') })
  })

  it('앱이 없거나 설치하지 않았으면 까닭을 말한다', async () => {
    const { root, opener } = fakeApp({ handoff: 0 })
    write(root, 'node_modules/electron/path.txt', '없음')
    expect(await opener.aixel(request)).toMatchObject({ status: 'failed', reason: expect.stringContaining('npm install') })
    write(root, 'package.json', { name: '다른 앱' })
    expect(await opener.aixel(request)).toMatchObject({ status: 'failed', reason: expect.stringContaining('GAME_PLANNER_AIXEL') })
  })
})
