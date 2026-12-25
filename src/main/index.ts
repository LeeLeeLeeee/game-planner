import { app, BrowserWindow, clipboard, dialog, ipcMain, type OpenDialogOptions } from 'electron'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { IPC, type IdeaRequest, type NewPlan, type Picked, type PlanChanged, type SaveRequest } from '../shared/api'
import type { AixelRequest, GameLink, GamePicture, OpenAppResult, WorkbenchRequest } from '../shared/game'
import { folderName, writeFileAtomic } from './files'
import { GameDesk } from './game/desk'
import { GameList } from './game/games'
import { libraryProblem } from './game/readLibrary'
import { IdeaDesk } from './ideas'
import { AppOpener } from './openApp'
import { PlanStore } from './planStore'
import { reasonOf } from './problems'
import { quietWindow } from './quietWindow'
import { watchFolders } from './watchFolders'

app.setName('게임 기획판')
const quiet = quietWindow(process.env)
if (quiet.activationPolicy && process.platform === 'darwin') app.setActivationPolicy(quiet.activationPolicy)

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 640,
    title: '게임 기획판',
    backgroundColor: '#15181d',
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true },
    ...quiet.windowOptions
  })
  if (quiet.quiet) {
    window.setIgnoreMouseEvents(true)
    window.showInactive()
  }
  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
}

function servePlans(): void {
  const root = process.env.GAME_PLANS_ROOT || join(homedir(), 'agent-lab', 'game-plans')
  const store = new PlanStore(root, join(app.getAppPath(), 'resources', 'examples'))
  ipcMain.handle(IPC.list, () => store.list())
  ipcMain.handle(IPC.create, (_event, input: NewPlan) => store.create(input))
  ipcMain.handle(IPC.examples, () => store.examples())
  ipcMain.handle(IPC.createExample, (_event, id: string) => store.createExample(id))
  ipcMain.handle(IPC.open, (_event, folder: string) => store.open(folder))
  ipcMain.handle(IPC.save, (_event, request: SaveRequest) => store.save(request))
  ipcMain.handle(IPC.undo, (_event, folder: string, revision: string) => store.undo(folder, revision))
  ipcMain.handle(IPC.redo, (_event, folder: string, revision: string) => store.redo(folder, revision))
  ipcMain.handle(IPC.picture, (_event, folder: string, path: string) => store.picture(folder, path))
  const tellChanges = (): void => {
    const changes: PlanChanged[] = store.changes()
    for (const change of changes) tellWindows(IPC.changed, change)
  }
  const watcher = watchFolders([root], () => {
    // 보는 사이에 파일이 사라질 수 있다. 다음에 다시 본다.
    try { tellChanges() } catch (error) { console.error('기획 폴더를 보지 못했습니다:', error) }
  })
  app.on('will-quit', () => watcher.close())
}

function tellWindows(channel: string, value: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, value)
}

function serveGames(): void {
  // Workbench와 같은 환경 변수를 본다. 시험에서 임시 설정을 함께 쓴다.
  const workbench = process.env.WB_USER_DATA || join(app.getPath('appData'), 'game-workbench')
  const games = new GameList(join(workbench, 'config.json'))
  const desk = new GameDesk(games, workbench, {
    game: (change) => tellWindows(IPC.gameChanged, change),
    games: (list) => tellWindows(IPC.gamesChanged, list)
  })
  const opener = new AppOpener(app.getAppPath(), app.getPath('logs'))
  ipcMain.handle(IPC.games, () => games.list())
  ipcMain.handle(IPC.pickGame, async (): Promise<Picked<GameLink> | null> => {
    const folder = await pickFolder({ title: '연결할 게임 폴더 고르기', message: '이 기획으로 만들고 있는 게임의 폴더를 고르세요.' })
    if (folder === null) return null
    if (!existsSync(join(folder, 'project.godot'))) return { ok: false, reason: 'Godot 게임 폴더가 아닙니다. project.godot이 있는 폴더를 골라 주세요.' }
    return { ok: true, picked: games.linkTo(folder) }
  })
  ipcMain.handle(IPC.pickLibrary, async (): Promise<Picked<string> | null> => {
    const folder = await pickFolder({ title: 'aixel 라이브러리 고르기', message: '이 게임의 그림을 만드는 aixel 라이브러리 폴더를 고르세요.' })
    if (folder === null) return null
    const reason = libraryProblem(folder)
    return reason === null ? { ok: true, picked: folder } : { ok: false, reason }
  })
  ipcMain.handle(IPC.readGame, (_event, link: GameLink) => desk.read(link))
  ipcMain.handle(IPC.gamePicture, (_event, link: GameLink, picture: GamePicture) => desk.picture(link, picture))
  ipcMain.handle(IPC.newGameFolder, (_event, title: string) => games.newFolder(title))
  ipcMain.handle(IPC.openAixel, (_event, request: AixelRequest) => opener.aixel(request))
  ipcMain.handle(IPC.openWorkbench, (_event, request: WorkbenchRequest): Promise<OpenAppResult> | OpenAppResult => {
    // Workbench는 목록에 없는 게임을 열지 않는데, 그 거절은 여기로 돌아오지 않는다.
    if (request.screen !== 'new-game' && !games.has(request.folder)) return { status: 'failed', reason: 'Workbench의 목록에 없는 게임입니다. Workbench에서 이 게임 폴더를 먼저 추가해 주세요.' }
    return opener.workbench(request)
  })
  app.on('will-quit', () => desk.close())
}

async function pickFolder(options: OpenDialogOptions): Promise<string | null> {
  const { canceled, filePaths } = await dialog.showOpenDialog({ ...options, properties: ['openDirectory'] })
  return canceled ? null : filePaths[0] ?? null
}

function serveText(): void {
  ipcMain.handle(IPC.saveText, async (_event, name: string, text: string): Promise<Picked<string> | null> => {
    const defaultPath = join(app.getPath('documents'), `${folderName(name, '기획')}.md`)
    const { canceled, filePath } = await dialog.showSaveDialog({ title: '기획서 저장', defaultPath, filters: [{ name: 'Markdown', extensions: ['md'] }] })
    if (canceled || !filePath) return null
    try {
      writeFileAtomic(filePath, Buffer.from(text, 'utf8'))
      return { ok: true, picked: filePath }
    } catch (error) {
      return { ok: false, reason: `저장하지 못했습니다. ${reasonOf(error)}` }
    }
  })
  ipcMain.handle(IPC.copyText, (_event, text: string) => clipboard.writeText(text))
}

function serveIdeas(): void {
  const desk = new IdeaDesk()
  ipcMain.handle(IPC.askIdeas, (_event, request: IdeaRequest) => desk.ask(request))
  ipcMain.handle(IPC.stopIdeas, (_event, id: string) => desk.stop(id))
  app.on('will-quit', () => desk.stopAll())
}

void app.whenReady().then(() => {
  servePlans()
  serveIdeas()
  serveGames()
  serveText()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// 끄라고 해도 화면이 적던 글을 저장하느라 한 번 멈춘다. 저장을 마치고 창이 스스로 닫히면 그때 이어서 끈다.
let quitting = false
app.on('before-quit', () => { quitting = true })

app.on('window-all-closed', () => {
  if (quitting || process.platform !== 'darwin') app.quit()
})
