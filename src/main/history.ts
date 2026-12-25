import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { hashOf, jsonBytes, writeFileAtomic } from './files'

// 되돌리기 기록. 기획 폴더의 `.history/`에 고칠 때마다의 파일을 통째로 쌓으므로 앱을 껐다 켜도 되돌릴 수 있다.

/** 남겨 두는 상태의 수. 넘으면 오래된 것부터 지운다. */
export const HISTORY_LIMIT = 200

const historySchema = z.object({
  /** 지금 파일이 몇째 상태인가. */
  at: z.number().int().min(0),
  states: z.array(z.object({ file: z.string(), hash: z.string(), label: z.string() })).min(1)
}).refine(({ at, states }) => at < states.length)
export type History = z.infer<typeof historySchema>

const folderOf = (planFolder: string): string => join(planFolder, '.history')
const indexOf = (planFolder: string): string => join(folderOf(planFolder), 'index.json')

/** 쌓아 둔 기록. 없거나 깨졌으면 null이고, 그러면 지금 파일부터 새로 쌓는다. */
export function readHistory(planFolder: string): History | null {
  try {
    return historySchema.parse(JSON.parse(readFileSync(indexOf(planFolder), 'utf8')))
  } catch {
    return null
  }
}

/** 지금 상태 뒤에 새 상태를 쌓는다. 되돌린 뒤라면 다시 하기는 사라진다. `replace`면 지금 상태를 갈아 끼운다. */
export function pushState(planFolder: string, history: History | null, bytes: Buffer, label: string, replace = false): History {
  const hash = hashOf(bytes)
  const old = history?.states ?? []
  const kept = old.slice(0, history ? history.at + (replace ? 0 : 1) : 0)
  const file = `${Date.now().toString(36)}-${hash.slice(0, 8)}.json`
  const states = [...kept, { file, hash, label }].slice(-HISTORY_LIMIT)
  writeFileAtomic(join(folderOf(planFolder), file), bytes)
  const next = { at: states.length - 1, states }
  writeIndex(planFolder, next)
  const inUse = new Set(states.map((state) => state.file))
  for (const state of old) if (!inUse.has(state.file)) rmSync(join(folderOf(planFolder), state.file), { force: true })
  return next
}

export function moveTo(planFolder: string, history: History, at: number): History {
  const next = { ...history, at }
  writeIndex(planFolder, next)
  return next
}

/** 쌓아 둔 상태의 파일 내용. 쌓을 때와 달라졌으면 쓰지 않는다. */
export function stateBytes(planFolder: string, history: History, at: number): Buffer {
  const { file, hash } = history.states[at]
  const bytes = readFileSync(join(folderOf(planFolder), file))
  if (hashOf(bytes) !== hash) throw new Error('되돌리기 기록 파일이 변경되어 사용할 수 없습니다.')
  return bytes
}

const writeIndex = (planFolder: string, history: History): void => writeFileAtomic(indexOf(planFolder), jsonBytes(history))
