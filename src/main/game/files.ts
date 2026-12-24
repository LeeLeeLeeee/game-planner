import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { z } from 'zod'
import type { AssetKind } from '../../shared/game'

// 게임 폴더와 aixel 라이브러리를 읽는 데 함께 쓰는 것. 이 폴더(src/main/game)의 코드는 두 곳에 아무것도 쓰지 않는다.

/** 없어도 되는 글. 형식이 달라도 파일 전체를 버리지 않는다. */
export const word = z.string().optional().catch(undefined)
export const frameSize = z.looseObject({ frameWidth: z.number().int().positive(), frameHeight: z.number().int().positive() })
/** 이펙트 묶음의 effect.json. 게임과 라이브러리의 exports가 같은 모양이다. */
export const effectFile = z.looseObject({ name: word, layers: z.array(z.looseObject({ sheet: frameSize.extend({ file: z.string() }).optional().catch(undefined) })).catch([]) })

const KINDS: readonly string[] = ['character', 'item', 'prop', 'effect', 'material', 'tileset', 'wall', 'door', 'background'] satisfies AssetKind[]
export const kindOf = (kind: string | undefined): AssetKind => (kind !== undefined && KINDS.includes(kind) ? (kind as AssetKind) : 'other')

/** 폴더 안의 폴더 이름들. 점으로 시작하는 것은 뺀다. 폴더가 없으면 비어 있다. */
export function foldersIn(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name).sort()
  } catch {
    return []
  }
}

export function stampOf(file: string): string | null {
  try {
    const stat = statSync(file)
    return stat.isFile() ? `${stat.mtimeMs}-${stat.size}` : null
  } catch {
    return null
  }
}

/** `root` 안에 있는 진짜 경로. 바로가기를 따라갔더니 밖이거나 없으면 null. */
export function realInside(root: string, path: string): string | null {
  try {
    const base = realpathSync(root)
    const file = realpathSync(join(base, path))
    return file.startsWith(base + sep) ? file : null
  } catch {
    return null
  }
}

/** JSON을 읽는 이. 없는 파일은 조용히 null이고, 있는데 못 읽는 파일은 `problems`에 적는다. */
export class JsonReader {
  readonly problems: string[] = []

  constructor(private readonly root: string) {}

  read<T>(file: string, schema: z.ZodType<T>): T | null {
    let text: string
    try {
      text = readFileSync(file, 'utf8')
    } catch (error) {
      const isMissing = error instanceof Error && 'code' in error && (error.code === 'ENOENT' || error.code === 'ENOTDIR')
      if (!isMissing) this.report(file)
      return null
    }
    try {
      const parsed = schema.safeParse(JSON.parse(text))
      if (parsed.success) return parsed.data
    } catch { /* 깨진 JSON도 형식이 다른 것과 똑같이 알린다. */ }
    this.report(file)
    return null
  }

  private report(file: string): void {
    this.problems.push(`읽지 못한 파일이 있습니다: ${relative(this.root, file)}`)
  }
}
