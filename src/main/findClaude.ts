import { execFile } from 'node:child_process'
import { accessSync, constants, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'

// `claude` 찾기. Dock에서 연 앱의 PATH는 짧으므로(/usr/bin:/bin…) 로그인 셸의 PATH를 한 번 묻고, 흔한 설치 폴더도 본다.

const MARK = '__PLANNER_PATH__'

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** nvm의 node 폴더들. 새 판이 먼저다. */
function nvmDirs(home: string): string[] {
  const root = join(home, '.nvm', 'versions', 'node')
  try {
    return readdirSync(root).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((version) => join(root, version, 'bin'))
  } catch {
    return []
  }
}

const usualDirs = (home: string): string[] => [
  join(home, '.local', 'bin'), join(home, '.claude', 'local'), '/opt/homebrew/bin', '/usr/local/bin', ...nvmDirs(home),
  join(home, '.volta', 'bin'), join(home, '.bun', 'bin'), join(home, '.npm-global', 'bin')
]

let shellPath: Promise<string> | null = null

/** 로그인 셸의 PATH. 5초 안에 못 읽으면 빈 글. */
function loginShellPath(): Promise<string> {
  shellPath ??= new Promise((resolve) => {
    execFile(process.env.SHELL || '/bin/zsh', ['-ilc', `printf '${MARK}%s${MARK}' "$PATH"`], { timeout: 5000, encoding: 'utf8' }, (_error, stdout) => {
      resolve(new RegExp(`${MARK}(.*?)${MARK}`, 's').exec(stdout ?? '')?.[1] ?? '')
    })
  })
  return shellPath
}

export interface FoundClaude {
  path: string
  /** claude를 돌릴 PATH. npm으로 깐 claude는 옆에 있는 node가 있어야 돈다. */
  searchPath: string
}

/** 환경 변수 GAME_PLANNER_CLAUDE가 있으면 그 파일만 쓴다. */
export async function findClaude(env: NodeJS.ProcessEnv, home: string = homedir()): Promise<FoundClaude | null> {
  const own = env.PATH ?? ''
  const found = (path: string, searchPath: string): FoundClaude => ({ path, searchPath: [searchPath, dirname(path)].join(delimiter) })
  if (env.GAME_PLANNER_CLAUDE) return isExecutable(env.GAME_PLANNER_CLAUDE) ? found(env.GAME_PLANNER_CLAUDE, own) : null
  const lookIn = (dirs: string[]): string | undefined => dirs.filter(Boolean).map((dir) => join(dir, 'claude')).find(isExecutable)
  const near = lookIn(own.split(delimiter))
  if (near) return found(near, own)
  const wide = [...own.split(delimiter), ...(await loginShellPath()).split(delimiter), ...usualDirs(home)].filter(Boolean)
  const far = lookIn(wide)
  return far ? found(far, wide.join(delimiter)) : null
}
