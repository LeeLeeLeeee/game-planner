import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type PlanChanged, type PlannerApi } from '../shared/api'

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
  onChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, change: PlanChanged): void => listener(change)
    ipcRenderer.on(IPC.changed, handler)
    return () => ipcRenderer.removeListener(IPC.changed, handler)
  }
}

contextBridge.exposeInMainWorld('planner', api)
