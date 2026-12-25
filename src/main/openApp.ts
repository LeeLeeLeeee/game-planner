import { spawn } from 'node:child_process'
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import type { AixelRequest, OpenAppResult, WorkbenchRequest } from '../shared/game'

/**
 * aixel과 Workbench를 연다. 두 앱은 환경 변수에 담긴 요청(JSON)을 받는다.
 * 1. 넘기기 실행(`…_HANDOFF=1`)이 떠 있는 앱에 요청을 주고 0으로 끝난다. 떠 있는 앱이 없으면 3으로 끝난다.
 * 2. 그러면 `npm run dev`로 앱을 띄운다. 새 창이 그 요청을 연다.
 * 넘긴 요청을 앱이 거절해도 0으로 끝난다. 까닭은 그 앱의 창에 나온다.
 */
interface OtherApp {
  name: string
  /** 「를」을 붙인 이름. 영어 이름은 글자만 보고 받침을 알 수 없다. */
  object: string
  /** package.json의 이름. 다른 폴더를 앱으로 잘못 여는 것을 막는다. */
  packageName: string
  variable: string
  /** 앱 폴더를 바꾸는 환경 변수. */
  folderVariable: string
  /** 이 저장소와 나란히 있을 때의 자리. */
  beside: string
}
const AIXEL: OtherApp = { name: 'aixel', object: 'aixel을', packageName: 'aixel', variable: 'AIXEL_OPEN', folderVariable: 'GAME_PLANNER_AIXEL', beside: 'aixel' }
const WORKBENCH: OtherApp = { name: 'Workbench', object: 'Workbench를', packageName: 'game-workbench', variable: 'GW_OPEN', folderVariable: 'GAME_PLANNER_WORKBENCH', beside: 'game-workbench/app' }

const NOBODY = 3
const HANDOFF_MS = 20_000
const START_MS = 120_000
/** electron-vite가 창을 띄우기 직전에 적는 말. */
const STARTED = 'starting electron app'

export class AppOpener {
  /** `appPath`는 기획판의 폴더, `logs`는 앱을 띄운 기록을 남길 폴더. */
  constructor(private readonly appPath: string, private readonly logs: string) {}

  aixel(request: AixelRequest): Promise<OpenAppResult> {
    return this.open(AIXEL, request)
  }

  workbench(request: WorkbenchRequest): Promise<OpenAppResult> {
    return this.open(WORKBENCH, request)
  }

  private async open(app: OtherApp, request: { screen: string }): Promise<OpenAppResult> {
    const root = this.find(app)
    if (!root) return { status: 'failed', reason: `${app.name} 앱 폴더를 찾지 못했습니다. 환경 변수 ${app.folderVariable}에 폴더 경로를 지정해 주세요.` }
    const bin = read(join(root, 'node_modules/electron/path.txt')).trim()
    const electron = join(root, 'node_modules/electron/dist', bin)
    if (!bin || !existsSync(electron)) return { status: 'failed', reason: `${app.name} 폴더에 Electron이 없습니다. ${root}에서 npm install을 먼저 실행해 주세요.` }
    const env = envFor(app, request)
    // 빌드한 앱이 이 요청을 모르는 옛것이면 넘겨도 아무 말 없이 버린다. 그때는 소스에서 새로 띄운다.
    const built = read(join(root, 'out/main/index.js'))
    if (built.includes(`${app.variable}_HANDOFF`) && built.includes(request.screen)) {
      const code = await handOver(electron, root, { ...env, [`${app.variable}_HANDOFF`]: '1' })
      if (code === 0) return { status: 'opened', message: `${app.name} 창에서 열었습니다.` }
      if (code !== NOBODY) console.warn(`${app.name}에 넘기지 못해 새로 띄웁니다. 끝 코드 ${code}`)
    }
    const problem = await start(app, root, env, join(this.logs, `${app.packageName}.log`))
    return problem ? { status: 'failed', reason: problem } : { status: 'started', message: `${app.object} 실행하는 중입니다. 창이 뜨면 해당 화면이 열립니다.` }
  }

  private find(app: OtherApp): string | null {
    const chosen = process.env[app.folderVariable]
    const folders = chosen ? [chosen] : [join(this.appPath, '..', app.beside), join(homedir(), 'agent-lab', app.beside)]
    return folders.map((folder) => resolve(folder)).find((folder) => isPackage(folder, app.packageName)) ?? null
  }
}

function read(file: string): string {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

function isPackage(folder: string, name: string): boolean {
  try {
    const json: unknown = JSON.parse(read(join(folder, 'package.json')))
    return typeof json === 'object' && json !== null && 'name' in json && json.name === name
  } catch {
    return false
  }
}

/** 기획판의 Electron 설정(개발 서버 주소 따위)이 다른 앱에 넘어가면 안 된다. */
function envFor(app: OtherApp, request: object): NodeJS.ProcessEnv {
  const own = Object.entries(process.env).filter(([key]) => !key.startsWith('ELECTRON_') && key !== 'NODE_ENV_ELECTRON_VITE')
  return { ...Object.fromEntries(own), [app.variable]: JSON.stringify(request) }
}

function handOver(electron: string, root: string, env: NodeJS.ProcessEnv): Promise<number | null> {
  return new Promise((done) => {
    const child = spawn(electron, [root], { cwd: root, env, stdio: 'ignore' })
    const timer = setTimeout(() => child.kill(), HANDOFF_MS)
    const finish = (code: number | null): void => {
      clearTimeout(timer)
      done(code)
    }
    child.once('error', () => finish(null))
    child.once('exit', finish)
  })
}

/** 앱을 띄우고 창이 뜰 때까지 기다린다. 띄우지 못했으면 까닭을 돌려준다. */
function start(app: OtherApp, root: string, env: NodeJS.ProcessEnv, log: string): Promise<string | null> {
  mkdirSync(dirname(log), { recursive: true })
  const out = openSync(log, 'a')
  const from = fstatSync(out).size
  const written = (): string => Buffer.from(read(log)).subarray(from).toString('utf8')
  return new Promise((done) => {
    const child = spawn('npm', ['run', 'dev'], { cwd: root, env, detached: true, stdio: ['ignore', out, out] })
    closeSync(out)
    const finish = (problem: string | null): void => {
      clearInterval(poll)
      clearTimeout(timer)
      child.unref()
      done(problem)
    }
    const poll = setInterval(() => { if (written().includes(STARTED)) finish(null) }, 300)
    // 아직 빌드하는 중일 수 있으므로 끄지 않고 띄우는 중이라고만 한다.
    const timer = setTimeout(() => finish(null), START_MS)
    child.once('error', (error) => finish(`${app.object} 실행하지 못했습니다. ${error.message}`))
    child.once('exit', () => {
      if (written().includes(STARTED)) return finish(null)
      finish(`${app.object} 실행하지 못했습니다. 로그를 확인해 주세요: ${log}`)
    })
  })
}
