import type { GameChanged } from '../../shared/api'
import type { GameLink, GamePicture, GameResult, KnownGame } from '../../shared/game'
import { watchFolders } from '../watchFolders'
import type { GameList } from './games'
import { gamePicture } from './pictures'
import { pictureDirs, readGame } from './readGame'

/** 엔진이 스스로 쓰는 파일. 기획과 상관없고 자주 바뀐다. */
const isNoise = (file: string): boolean => /(^|\/)\.(godot|git)(\/|$)|\.import$/.test(file)

/** 화면이 보고 있는 게임 하나와 게임 목록을 지켜본다. */
export class GameDesk {
  private seen: { link: GameLink; text: string } | null = null
  private listed: string
  private watcher: { close(): void } | null = null
  private readonly listWatcher: { close(): void }

  constructor(
    private readonly games: GameList,
    configFolder: string,
    private readonly tell: { game(change: GameChanged): void; games(list: KnownGame[]): void }
  ) {
    this.listed = JSON.stringify(games.list())
    this.listWatcher = watchFolders([configFolder], () => this.lookAtList(), (file) => file !== 'config.json')
  }

  read(link: GameLink): GameResult {
    const full = this.games.complete(link)
    const result = readGame(full)
    const isSame = this.seen !== null && JSON.stringify(this.seen.link) === JSON.stringify(link)
    this.seen = { link, text: JSON.stringify(result) }
    if (!isSame) {
      this.watcher?.close()
      const roots = [full.folder, ...(full.library ? [full.library] : [])]
      this.watcher = watchFolders(roots, () => this.look(), isNoise)
    }
    return result
  }

  picture(link: GameLink, picture: GamePicture): string | null {
    return gamePicture(this.games.complete(link), picture, pictureDirs(link.folder))
  }

  close(): void {
    this.watcher?.close()
    this.listWatcher.close()
  }

  private look(): void {
    if (!this.seen) return
    const { link, text } = this.seen
    const result = readGame(this.games.complete(link))
    const now = JSON.stringify(result)
    if (now === text) return
    this.seen = { link, text: now }
    this.tell.game({ link, result })
  }

  private lookAtList(): void {
    const list = this.games.list()
    const now = JSON.stringify(list)
    if (now === this.listed) return
    this.listed = now
    this.tell.games(list)
  }
}

