import { app, BrowserWindow, ipcMain } from 'electron'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { IPC, type IdeaRequest, type NewPlan, type PlanChanged, type SaveRequest } from '../shared/api'
import { IdeaDesk } from './ideas'
import { PlanStore } from './planStore'
import { quietWindow } from './quietWindow'
import { watchPlans } from './watchPlans'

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
    for (const window of BrowserWindow.getAllWindows()) for (const change of changes) window.webContents.send(IPC.changed, change)
  }
  const watcher = watchPlans(root, () => {
    // 보는 사이에 파일이 사라질 수 있다. 다음에 다시 본다.
    try { tellChanges() } catch (error) { console.error('기획 폴더를 보지 못했습니다:', error) }
  })
  app.on('will-quit', () => watcher.close())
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
