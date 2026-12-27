import { mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { gamePicture } from '../../src/main/game/pictures'
import { pictureDirs, readGame } from '../../src/main/game/readGame'
import type { GameLink, GamePicture, GameReading } from '../../src/shared/game'
import { GAME_ID, HERO, makeGame, makeLibrary, png, SPEAR, tempFolder, write, writeAsset, writeCharacter } from './linkFixtures'

const linkTo = (folder: string, library: string | null = null): GameLink => ({ folder, id: null, library })
function read(folder: string, library: string | null = null): GameReading {
  const result = readGame(linkTo(folder, library))
  if (!result.ok) throw new Error(result.reason)
  return result.game
}
function pictureOf(folder: string, picture: GamePicture | null, library: string | null = null): PNG | null {
  if (!picture) return null
  const url = gamePicture(linkTo(folder, library), picture, pictureDirs(folder))
  return url === null ? null : PNG.sync.read(Buffer.from(url.replace('data:image/png;base64,', ''), 'base64'))
}
const pixel = (image: PNG | null, x: number, y: number): number[] => (image ? [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)] : [])

describe('게임 폴더 읽기', () => {
  it('이름, 화면, 보는 방향, 에셋, 방을 읽는다', () => {
    const game = read(makeGame())
    expect(game).toMatchObject({
      name: '시험 게임', id: GAME_ID, library: null, isInLibrary: false, isCoded: false, planned: null,
      screen: { width: 960, height: 540, isDefault: false }, view: { value: 'side', isDefault: false }
    })
    // 키는 첫 컷에 그려진 높이(42) × 게임에서 키운 배수(2).
    expect(game.assets).toMatchObject([
      { id: HERO, name: '사냥꾼', kind: 'character', role: 'player', folder: 'hero', height: 84, isForGame: true },
      { id: SPEAR, name: '창병', role: 'enemy', height: null }
    ])
    expect(game.rooms).toMatchObject([{ folder: 'ruin', name: '노을 폐허', inGame: true, foes: [{ folder: 'spear', count: 3 }], leads: ['tower', 'gate'] }])
  })

  it('만들기 시작한 때와 게임에 넣은 때를 읽고, 한쪽만 남아 있으면 적지 않는다', () => {
    const folder = makeGame()
    const library = makeLibrary()
    const [started, imported] = ['2026-12-01T03:00:00.000Z', '2026-12-04T03:00:00.000Z']
    expect(read(folder).assets.every((asset) => !('dates' in asset))).toBe(true)
    writeAsset(library, HERO, { createdAt: started })
    write(folder, `.workbench/aixel-imports/${HERO}/registered-v2.json`, { updatedAt: imported })
    write(folder, `.workbench/aixel-imports/${SPEAR}/registered-v2.json`, { updatedAt: imported })
    write(folder, 'art/make/ruin/spec.json', { kind: 'map', createdAt: started })
    write(folder, 'art/make/ruin/room-versions/index.json', { inGame: 1, versions: [{ version: 1, savedAt: imported }, { version: 2, savedAt: '2026-12-20T03:00:00.000Z' }] })
    const game = read(folder, library)
    expect(game.assets.map((asset) => asset.dates)).toEqual([{ from: started, to: imported }, undefined])
    expect(game.rooms[0].dates).toEqual({ from: started, to: imported })
    expect(game.problems).toEqual([])
  })

  it('적혀 있지 않은 화면과 방향은 기본값이라고 한다', () => {
    const folder = tempFolder('plain')
    write(folder, 'project.godot', '[application]\n')
    expect(read(folder)).toMatchObject({ screen: { width: 480, height: 270, isDefault: true }, view: { value: 'side', isDefault: true }, isCoded: false, assets: [], rooms: [] })
  })

  it('픽셀 화면을 키워 보이는 게임은 키우기 전의 크기로 읽는다', () => {
    const folder = tempFolder('pixel')
    const project = (extra: string): string => `[display]\nwindow/size/viewport_width=1920\nwindow/size/viewport_height=1080\n[workbench_pixel_screen]\nenabled=true\n${extra}`
    write(folder, 'project.godot', project(''))
    expect(read(folder).screen).toMatchObject({ width: 480, height: 270 })
    write(folder, 'project.godot', project('own_size=true\n'))
    expect(read(folder).screen).toMatchObject({ width: 1920, height: 1080 })
  })

  it('시작 장면을 직접 짠 게임을 알아본다', () => {
    const folder = tempFolder('coded')
    write(folder, 'project.godot', '[application]\nrun/main_scene="res://scenes/run.tscn"\n')
    expect(read(folder).isCoded).toBe(true)
  })

  it('아직 게임에 넣지 않은 방과 Workbench가 남긴 표시를 읽는다', () => {
    const folder = makeGame()
    write(folder, 'art/make/tower/spec.json', { kind: 'map' })
    write(folder, 'art/make/tower/_display.json', { name: '파수탑' })
    write(folder, 'art/make/tower/05-map/placement.json', { actors: [], exits: [{ id: 'w', link: { room: 'ruin', exit: 'e1' } }] })
    write(folder, 'art/make/ruin/spec.json', { kind: 'map' })
    write(folder, 'art/make/sword/spec.json', { kind: 'item' })
    write(folder, '.workbench/planned.json', { version: 1, plan: 'plan-1', rooms: { t: 'tower' } })
    const game = read(folder)
    expect(game.rooms.map(({ folder: name, inGame }) => [name, inGame])).toEqual([['ruin', true], ['tower', false]])
    expect(game.rooms[1]).toMatchObject({ name: '파수탑', foes: [], leads: ['ruin'] })
    expect(game.planned).toEqual({ version: 1, plan: 'plan-1', rooms: { t: 'tower' } })
  })

  it('옛 이전 기록으로도 aixel의 에셋을 알아본다', () => {
    const folder = makeGame()
    writeCharacter(folder, 'old', null, { displayName: '옛 적' })
    write(folder, 'art/make/old/aixel-managed.json', { version: 1, managedBy: 'aixel', assetId: 'old-id', registeredDir: 'assets/characters/old' })
    writeCharacter(folder, 'hand', null, { displayName: '직접 넣은 것' })
    const ids = Object.fromEntries(read(folder).assets.map((one) => [one.name, [one.id, one.assetId]]))
    expect(ids).toMatchObject({ '옛 적': ['old-id', 'old-id'], '직접 넣은 것': ['game:hand', null] })
  })

  it('깨진 파일은 알리고 나머지를 읽는다', () => {
    const folder = makeGame()
    write(folder, 'assets/characters/spear/asset.json', '{ 깨짐')
    const game = read(folder)
    expect(game.assets.map((one) => one.name)).toEqual(['사냥꾼'])
    expect(game.problems).toContain('읽지 못한 파일이 있습니다: assets/characters/spear/asset.json')
  })

  it('게임이 아닌 폴더는 까닭을 말한다', () => {
    expect(readGame(linkTo(tempFolder('empty')))).toMatchObject({ ok: false, reason: expect.stringContaining('project.godot') })
    expect(readGame(linkTo('/없는/폴더'))).toMatchObject({ ok: false, reason: expect.stringContaining('없습니다') })
  })
})

describe('라이브러리 읽기', () => {
  it('만드는 중인 에셋을 더하고, 게임에 있는 에셋에는 aixel 이름과 기획 조각도 붙인다', () => {
    const [folder, library] = [makeGame(), makeLibrary()]
    writeAsset(library, HERO, { name: '사냥꾼 원본', plannedAs: { id: 'plan-1', piece: 'hunter' } })
    writeAsset(library, 'new-1', { name: '방패병', profile: { gameId: GAME_ID, version: 1 }, plannedAs: { id: 'plan-1', piece: 'shield' } })
    writeAsset(library, 'other', { name: '남의 것', profile: { gameId: 'game-2', version: 1 } })
    const game = read(folder, library)
    expect(game).toMatchObject({ library, isInLibrary: true })
    expect(game.assets).toHaveLength(4)
    expect(game.assets).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: '사냥꾼', aixelName: '사냥꾼 원본', where: 'game', plannedAs: { id: 'plan-1', piece: 'hunter' } }),
      expect.objectContaining({ name: '방패병', where: 'library', folder: null, isForGame: true, plannedAs: { id: 'plan-1', piece: 'shield' } }),
      expect.objectContaining({ name: '남의 것', where: 'library', isForGame: false, plannedAs: null })
    ]))
  })

  it('다시 읽으면 바뀐 원본 이름이 보이고, 원본을 못 읽어도 등록 이름은 남는다', () => {
    const [folder, library] = [makeGame(), makeLibrary()]
    writeAsset(library, HERO, { name: '첫 그림' })
    expect(read(folder, library).assets[0].aixelName).toBe('첫 그림')
    writeAsset(library, HERO, { name: '둘째 그림' })
    expect(read(folder, library).assets[0]).toMatchObject({ aixelName: '둘째 그림', name: '사냥꾼' })
    write(library, `assets/${HERO}/meta.json`, '{')
    const hero = read(folder, library).assets[0]
    expect(hero.aixelName).toBeUndefined()
    expect(hero.name).toBe('사냥꾼')
  })

  it('라이브러리를 안 골랐으면 게임만 읽고, 아닌 폴더면 까닭도 적는다', () => {
    const folder = makeGame()
    for (const [library, problems] of [[null, 0], [tempFolder('not-library'), 1]] as const) {
      const game = read(folder, library)
      expect(game).toMatchObject({ library: null, isInLibrary: false })
      expect(game.assets).toHaveLength(2)
      expect(game.problems).toHaveLength(problems)
    }
  })
})

describe('그림', () => {
  it('첫 컷만 남기고 둘레의 빈 곳을 잘라 낸다', () => {
    const folder = makeGame()
    expect(pictureOf(folder, read(folder).assets[0].picture)).toMatchObject({ width: 20, height: 42 })
  })

  it('방의 그림은 빈 곳이 많아도 방 전체를 보인다', () => {
    const folder = makeGame()
    write(folder, 'assets/characters/ruin/map-preview.png', png(960, 544, [0, 512, 960, 544]))
    expect(pictureOf(folder, read(folder).rooms[0].picture)).toMatchObject({ width: 960, height: 544 })
  })

  it('큰 그림은 비율을 지켜 줄인다', () => {
    const folder = makeGame()
    write(folder, 'assets/characters/ruin/map-preview.png', png(2048, 1024))
    expect(pictureOf(folder, read(folder).rooms[0].picture)).toMatchObject({ width: 512, height: 256 })
  })

  it('정해진 폴더 밖의 그림은 보이지 않는다', () => {
    const folder = makeGame()
    const outside = tempFolder('outside')
    write(outside, 'secret.png', png(4, 4))
    write(folder, 'secret.png', png(4, 4))
    write(folder, 'assets/characters/note.txt', 'x')
    symlinkSync(join(outside, 'secret.png'), join(folder, 'assets/characters/link.png'))
    const at = (path: string, from: 'game' | 'library' = 'game'): GamePicture => ({ from, path, frame: null, stamp: '1' })
    for (const path of ['secret.png', '../secret.png', join(outside, 'secret.png'), 'assets/characters/../../secret.png', 'assets/characters/link.png', 'assets/characters/note.txt']) {
      expect(pictureOf(folder, at(path)), path).toBeNull()
    }
    const library = makeLibrary()
    write(library, 'profiles/x/stages/04-touch/draft.json', {})
    for (const path of ['profiles/x', '../', 'assets']) expect(pictureOf(folder, at(path, 'library'), library), path).toBeNull()
  })

  it('설정이 게임 밖을 가리키면 따르지 않는다', () => {
    const folder = makeGame()
    write(folder, '.workbench/settings.json', { characterDir: '../..' })
    expect(pictureDirs(folder)[0]).toBe('assets/characters')
  })
})

describe('만드는 중인 그림', () => {
  const RED = 'a'.repeat(64)
  const BLUE = 'b'.repeat(64)
  const blob = (hash: string) => ({ hash, ext: 'png' })
  function drawn(draft: object): PNG | null {
    const [folder, library] = [makeGame(), makeLibrary()]
    writeAsset(library, 'draft-1', {}, draft)
    write(library, `assets/draft-1/blobs/${RED}.png`, png(4, 4, [0, 0, 4, 4], [255, 0, 0, 255]))
    write(library, `assets/draft-1/blobs/${BLUE}.png`, png(2, 2, [0, 0, 2, 2], [0, 0, 255, 255]))
    const found = read(folder, library).assets.find((one) => one.id === 'draft-1')
    return pictureOf(folder, found?.picture ?? null, library)
  }

  it('픽셀 문서의 보이는 레이어를 아래부터 겹친다', () => {
    const image = drawn({
      width: 8, height: 8, frames: [{ id: 'f1' }, { id: 'f2' }],
      layers: [
        { visible: true, cels: { f1: { image: blob(RED), x: 1, y: 1 } } },
        { visible: true, cels: { f1: { image: blob(BLUE), x: 1, y: 1 }, f2: { image: blob(RED), x: 4, y: 4 } } },
        { visible: false, cels: { f1: { image: blob(RED), x: 0, y: 0 } } }
      ]
    })
    expect(image).toMatchObject({ width: 4, height: 4 })
    expect(pixel(image, 0, 0)).toEqual([0, 0, 255, 255])
    expect(pixel(image, 3, 3)).toEqual([255, 0, 0, 255])
  })

  it('그림 그리기 문서의 조각을 제자리에 놓는다', () => {
    const image = drawn({ canvas: { width: 512, height: 256 }, layers: [{ visible: true, tiles: [{ x: 0, y: 0, png: blob(RED) }, { x: 1, y: 0, png: blob(BLUE) }] }] })
    expect(image).toMatchObject({ width: 258, height: 4 })
  })

  it('3D 문서는 첫 방향의 첫 컷을 쓴다', () => {
    expect(drawn({ render: { pictureSet: { directions: [{ frames: [{ blob: blob(BLUE) }] }] } } })).toMatchObject({ width: 2, height: 2 })
  })

  it('그림 파일이 없으면 비워 둔다', () => {
    expect(drawn({ width: 8, height: 8, frames: [{ id: 'f1' }], layers: [{ cels: { f1: { image: blob('c'.repeat(64)), x: 0, y: 0 } } }] })).toBeNull()
  })
})

it('게임 폴더가 읽는 사이에 없어져도 멈추지 않는다', () => {
  const folder = makeGame()
  const [hero] = read(folder).assets
  rmSync(join(folder, 'assets'), { recursive: true })
  mkdirSync(join(folder, 'assets'))
  expect(pictureOf(folder, hero.picture)).toBeNull()
  expect(read(folder)).toMatchObject({ assets: [], rooms: [] })
})
