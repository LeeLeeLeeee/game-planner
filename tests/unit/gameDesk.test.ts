import { rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameDesk } from '../../src/main/game/desk'
import { GameList } from '../../src/main/game/games'
import { GAME_ID, makeGame, makeLibrary, tempFolder, write, writeAsset } from './linkFixtures'

const WAIT = { timeout: 8000, interval: 50 }
let desk: GameDesk | undefined
afterEach(() => desk?.close())

function config(...games: object[]): string {
  const folder = tempFolder('workbench')
  write(folder, 'config.json', { games })
  return folder
}
const listOf = (folder: string): GameList => new GameList(join(folder, 'config.json'))

describe('Workbench의 게임 목록', () => {
  it('이름, 라이브러리, 이어진 기획을 읽고 없어진 게임은 뺀다', () => {
    const game = makeGame()
    write(game, '.workbench/planned.json', { version: 1, plan: 'plan-1', rooms: {} })
    const list = listOf(config({ id: 'w1', path: game, name: 'game', displayName: '등불', aixelLibrary: '/lib' }, { id: 'w2', path: '/없는/게임', name: 'x' }))
    expect(list.list()).toEqual([{ link: { folder: game, id: 'w1', library: '/lib' }, name: '등불', plan: 'plan-1' }])
    expect([list.has(game), list.has('/없는/게임')]).toEqual([true, false])
  })

  it('목록이 없으면 비어 있다', () => {
    expect(listOf(tempFolder('nothing')).list()).toEqual([])
  })

  it('고른 폴더에 Workbench가 아는 라이브러리를 채우고, 모르는 게임은 자기 ID만 채운다', () => {
    const game = makeGame()
    expect(listOf(config({ id: GAME_ID, path: game, name: 'game', aixelLibrary: '/lib' })).linkTo(game)).toEqual({ folder: game, id: GAME_ID, library: '/lib' })
    expect(listOf(config()).linkTo(game)).toEqual({ folder: game, id: GAME_ID, library: null })
  })

  it('새 게임 폴더는 있는 게임 옆의 비어 있는 이름이다', () => {
    const game = makeGame()
    const list = listOf(config({ id: 'w1', path: game, name: 'game' }))
    const name = `등불-${Date.now()}`
    const first = join(dirname(game), name)
    expect(list.newFolder(`${name}!`)).toBe(first)
    write(first, 'x', '')
    expect(list.newFolder(name)).toBe(`${first}-2`)
    rmSync(first, { recursive: true })
    expect(list.newFolder('!!')).toMatch(/새-게임(-\d+)?$/)
  })
})

describe('지켜보기', () => {
  it('게임이나 라이브러리가 바뀌면 다시 읽어 알리고, 상관없는 파일에는 조용하다', async () => {
    const [game, library, folder] = [makeGame(), makeLibrary(), config()]
    const tell = { game: vi.fn(), games: vi.fn() }
    desk = new GameDesk(listOf(folder), folder, tell)
    const link = { folder: game, id: null, library }
    expect(desk.read(link).ok).toBe(true)

    write(game, 'scripts/player.gd', 'extends Node')
    write(game, '.godot/cache.json', {})
    await new Promise((done) => setTimeout(done, 500))
    expect(tell.game).not.toHaveBeenCalled()

    writeAsset(library, 'new-1', { name: '방패병', plannedAs: { id: 'plan-1', piece: 'shield' } })
    await vi.waitFor(() => expect(tell.game).toHaveBeenCalled(), WAIT)
    expect(tell.game.mock.lastCall?.[0]).toMatchObject({ link, result: { ok: true, game: { assets: expect.arrayContaining([expect.objectContaining({ name: '방패병' })]) } } })
    expect(tell.games).not.toHaveBeenCalled()
  }, 15_000)

  it('Workbench에서 만든 새 게임이 목록에 들어오면 알린다', async () => {
    const folder = config()
    const tell = { game: vi.fn(), games: vi.fn() }
    desk = new GameDesk(listOf(folder), folder, tell)
    const game = makeGame()
    write(game, '.workbench/planned.json', { version: 1, plan: 'plan-1', rooms: {} })
    write(folder, 'config.json', { games: [{ id: 'w1', path: game, name: 'game' }] })
    await vi.waitFor(() => expect(tell.games).toHaveBeenCalledWith([expect.objectContaining({ plan: 'plan-1' })]), WAIT)
  }, 15_000)
})
