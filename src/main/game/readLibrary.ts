import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { z } from 'zod'
import type { GameAsset } from '../../shared/game'
import { foldersIn, JsonReader, kindOf, stampOf, word } from './files'

// aixel 라이브러리에서 에셋의 이름, 종류, 어느 게임과 어느 조각을 위해 만들었는지를 읽는다.

const libraryFile = z.looseObject({ libraryId: z.string() })
const metaFile = z.looseObject({
  assetId: z.string(), kind: z.string(), name: z.string(), createdAt: word,
  profile: z.looseObject({ gameId: z.string() }).nullish().catch(null),
  plannedAs: z.looseObject({ id: z.string(), piece: z.string() }).nullish().catch(null)
})

interface LibraryReading {
  root: string | null
  knowsGame: boolean
  assets: (GameAsset & { assetId: string })[]
  /** 에셋마다 만들기 시작한 때. */
  createdAt: Map<string, string>
  problems: string[]
}

export function readLibrary(root: string | null, gameId: string | null): LibraryReading {
  const nothing: LibraryReading = { root: null, knowsGame: false, assets: [], createdAt: new Map(), problems: [] }
  if (root === null) return nothing
  const json = new JsonReader(root)
  if (!isAbsolute(root) || !json.read(join(root, 'library.json'), libraryFile)) return { ...nothing, problems: [`aixel 라이브러리가 아닙니다: ${root}`] }
  const createdAt = new Map<string, string>()
  const assets = foldersIn(join(root, 'assets')).flatMap((folder) => {
    const dir = join('assets', folder)
    const meta = json.read(join(root, dir, 'meta.json'), metaFile)
    if (!meta || meta.assetId !== folder) return []
    if (meta.createdAt) createdAt.set(folder, meta.createdAt)
    const stamp = pictureStages(join(root, dir)).flatMap((stage) => stampOf(stage) ?? []).join('/')
    return [{
      id: folder, assetId: folder, name: meta.name, kind: kindOf(meta.kind), role: null, where: 'library' as const, folder: null, height: null,
      isForGame: gameId !== null && meta.profile?.gameId === gameId,
      plannedAs: meta.plannedAs ? { id: meta.plannedAs.id, piece: meta.plannedAs.piece } : null,
      picture: stamp ? { from: 'library' as const, path: dir, frame: null, stamp } : null
    }]
  })
  return { root, knowsGame: gameId !== null && existsSync(join(root, 'profiles', `${gameId}.json`)), assets, createdAt, problems: json.problems }
}

/** 에셋의 지금 모습이 들었을 문서들. 가장 나중 단계가 먼저다. 관절, 부위, 방향, 동작은 기준 그림이 아니라 뺀다. */
export function pictureStages(assetDir: string): string[] {
  const stages = foldersIn(join(assetDir, 'stages')).filter((name) => /^0[1-5]-/.test(name) && name !== '05-joints')
  return stages.reverse().flatMap((name) => ['draft.json', 'candidates.json'].map((file) => join(assetDir, 'stages', name, file)))
}
