import { createHash, randomBytes } from 'node:crypto'
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export const jsonBytes = (data: unknown): Buffer => Buffer.from(JSON.stringify(data, null, 2) + '\n', 'utf8')

export const hashOf = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')

/** 임시 파일에 다 쓴 다음 이름을 바꿔 넣는다. 쓰다가 멈춰도 원래 파일은 온전하다. */
export function writeFileAtomic(file: string, bytes: Buffer): void {
  mkdirSync(dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  try {
    const handle = openSync(temporary, 'wx')
    try {
      writeFileSync(handle, bytes)
      fsyncSync(handle)
    } finally {
      closeSync(handle)
    }
    renameSync(temporary, file)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}

/** 적은 말에서 폴더 이름을 짓는다. 글자와 숫자가 하나도 없으면 `fallback`. */
export function folderName(text: string, fallback: string): string {
  const words = text.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '')
  return [...words].slice(0, 24).join('').replace(/-+$/, '') || fallback
}
