import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type PlannerApi } from '../shared/api'

/** 주 프로세스가 보내는 알림을 듣는다. 돌려준 함수를 부르면 그만 듣는다. */
function listen<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, value: T): void => listener(value)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: PlannerApi = {
  list: () => ipcRenderer.invoke(IPC.list),
  create: (input) => ipcRenderer.invoke(IPC.create, input),
  examples: () => ipcRenderer.invoke(IPC.examples),
  createExample: (id) => ipcRenderer.invoke(IPC.createExample, id),
  open: (folder) => ipcRenderer.invoke(IPC.open, folder),
  save: (request) => ipcRenderer.invoke(IPC.save, request),
  undo: (folder, revision) => ipcRenderer.invoke(IPC.undo, folder, revision),
  redo: (folder, revision) => ipcRenderer.invoke(IPC.redo, folder, revision),
  picture: (folder, path) => ipcRenderer.invoke(IPC.picture, folder, path),
  askIdeas: (request) => ipcRenderer.invoke(IPC.askIdeas, request),
  stopIdeas: (id) => ipcRenderer.invoke(IPC.stopIdeas, id),
  games: () => ipcRenderer.invoke(IPC.games),
  pickGame: () => ipcRenderer.invoke(IPC.pickGame),
  pickLibrary: () => ipcRenderer.invoke(IPC.pickLibrary),
  readGame: (link) => ipcRenderer.invoke(IPC.readGame, link),
  gamePicture: (link, picture) => ipcRenderer.invoke(IPC.gamePicture, link, picture),
  newGameFolder: (title) => ipcRenderer.invoke(IPC.newGameFolder, title),
  openAixel: (request) => ipcRenderer.invoke(IPC.openAixel, request),
  openWorkbench: (request) => ipcRenderer.invoke(IPC.openWorkbench, request),
  saveText: (name, text) => ipcRenderer.invoke(IPC.saveText, name, text),
  copyText: (text) => ipcRenderer.invoke(IPC.copyText, text),
  onGameChanged: (listener) => listen(IPC.gameChanged, listener),
  onGamesChanged: (listener) => listen(IPC.gamesChanged, listener),
  onChanged: (listener) => listen(IPC.changed, listener)
}

contextBridge.exposeInMainWorld('planner', api)
