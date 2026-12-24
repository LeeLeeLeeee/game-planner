import { existsSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import type { GameLink, KnownGame } from '../../shared/game'
import { folderName } from '../files'
import { JsonReader } from './files'

// Workbench의 게임 목록. 읽기만 한다.

const word = z.string().nullish().catch(null)
const configFile = z.looseObject({ games: z.array(z.looseObject({ id: z.string(), path: z.string(), name: z.string(), displayName: word, aixelLibrary: word })) })
const identityFile = z.looseObject({ id: z.string() })
const plannedFile = z.looseObject({ version: z.literal(1), plan: z.string() })

export class GameList {
  /** `config`는 Workbench의 설정 파일. */
  constructor(private readonly config: string) {}

  list(): KnownGame[] {
    const json = new JsonReader(dirname(this.config))
    const games = json.read(this.config, configFile)?.games ?? []
    return games.filter((game) => existsSync(join(game.path, 'project.godot'))).map((game) => ({
      link: { folder: game.path, id: game.id, library: game.aixelLibrary ?? null },
      name: game.displayName ?? game.name,
      plan: json.read(join(game.path, '.workbench/planned.json'), plannedFile)?.plan ?? null
    }))
  }

  /** 폴더만 아는 게임에 Workbench가 아는 ID와 라이브러리를 채운다. 사람이 고른 것은 그대로 둔다. */
  complete(link: GameLink): GameLink {
    const known = this.list().find((game) => realOf(game.link.folder) === realOf(link.folder))?.link
    return { ...link, id: link.id ?? known?.id ?? null, library: link.library ?? known?.library ?? null }
  }

  has(folder: string): boolean {
    return this.list().some((game) => realOf(game.link.folder) === realOf(folder))
  }

  /** 사람이 고른 폴더. */
  linkTo(folder: string): GameLink {
    const id = new JsonReader(folder).read(join(folder, '.workbench/game-id.json'), identityFile)?.id ?? null
    return this.complete({ folder, id, library: null })
  }

  /** 새 게임이 들어갈, 아직 없는 폴더. 이미 있는 게임들 옆에 둔다. */
  newFolder(title: string): string {
    const first = this.list()[0]
    const beside = first ? dirname(first.link.folder) : join(homedir(), 'agent-lab', 'games')
    const name = folderName(title, '새-게임')
    for (let i = 1; ; i++) {
      const folder = join(beside, i === 1 ? name : `${name}-${i}`)
      if (!existsSync(folder)) return folder
    }
  }
}

function realOf(folder: string): string {
  try {
    return realpathSync(folder)
  } catch {
    return folder
  }
}
