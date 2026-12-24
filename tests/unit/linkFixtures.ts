import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { PNG } from 'pngjs'
import type { GameAsset, GameReading, GameRoom } from '../../src/shared/game'

// 게임 폴더와 aixel 라이브러리를 흉내 낸다. 진짜 두 앱이 쓰는 파일의 모양만 최소로 적는다.

export const tempFolder = (name: string): string => mkdtempSync(join(tmpdir(), `planner-${name}-`))

export function write(root: string, path: string, content: unknown): void {
  const file = join(root, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, Buffer.isBuffer(content) || typeof content === 'string' ? content : JSON.stringify(content))
}

type Box = [left: number, top: number, right: number, bottom: number]

/** 투명한 바탕에 네모 하나를 칠한 그림. */
export function png(width: number, height: number, [left, top, right, bottom]: Box = [0, 0, width, height], color = [200, 80, 40, 255]): Buffer {
  const image = new PNG({ width, height })
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) image.data.set(color, (y * width + x) * 4)
  return PNG.sync.write(image)
}

export const HERO = '11111111-1111-4111-8111-111111111111'
export const SPEAR = '22222222-2222-4222-8222-222222222222'
export const GAME_ID = 'game-1'

export function writeCharacter(game: string, folder: string, assetId: string | null, info: object, body: Box = [10, 6, 30, 48]): void {
  const dir = `assets/characters/${folder}`
  write(game, `${dir}/asset.json`, { version: 1, kind: 'character', motions: { 기준그림: { frameWidth: 64, frameHeight: 48 } }, ...info })
  write(game, `${dir}/기준그림.png`, png(128, 48, body))
  if (assetId) write(game, `${dir}/.workbench-registration`, { version: 1, source: { type: 'asset-tool', assetId } })
}

export function writeRoom(game: string, folder: string, layout: object, name = folder): void {
  write(game, `assets/characters/${folder}/asset.json`, { version: 1, kind: 'map', displayName: name, motions: {} })
  write(game, `assets/characters/${folder}/map.json`, layout)
  write(game, `assets/characters/${folder}/map-preview.png`, png(40, 20))
}

/** 주인공, 창병, 방 하나가 든 게임. */
export function makeGame(): string {
  const game = tempFolder('game')
  write(game, 'project.godot', '[application]\nconfig/name="시험 게임" ; 이름\nrun/main_scene="res://generated/rooms/ruin/published.tscn"\n\n[display]\nwindow/size/viewport_width=960\nwindow/size/viewport_height=540\n')
  write(game, '.workbench/settings.json', { characterDir: 'assets/characters', view: 'side' })
  write(game, '.workbench/game-id.json', { version: 1, id: GAME_ID })
  write(game, 'art/make/_game.json', { version: 1, view: 'side' })
  writeCharacter(game, 'hero', HERO, { displayName: '사냥꾼', role: 'player', gameScale: 2 })
  writeCharacter(game, 'spear', SPEAR, { displayName: '창병', role: 'enemy' })
  writeRoom(game, 'ruin', {
    actors: [{ asset: 'hero', tag: 'player' }, { asset: 'spear', tag: 'enemy' }, { asset: 'spear', tag: 'spawn', spawn: { list: ['spear', 'spear'], gapMs: 500 } }],
    exits: [{ id: 'e1', link: { room: 'tower', exit: 'w' }, moreLinks: [{ room: 'gate', exit: 'w' }] }, { id: 'e2' }]
  }, '노을 폐허')
  return game
}

export function writeAsset(library: string, assetId: string, meta: object, draft?: object): void {
  write(library, `assets/${assetId}/meta.json`, { schemaVersion: 1, assetId, kind: 'character', name: '이름', profile: null, ...meta })
  if (draft) write(library, `assets/${assetId}/stages/04-touch/draft.json`, { document: draft })
}

export function makeLibrary(): string {
  const library = tempFolder('library')
  write(library, 'library.json', { schemaVersion: 1, libraryId: 'library-1', name: '시험' })
  write(library, `profiles/${GAME_ID}.json`, { gameId: GAME_ID })
  return library
}

// ── 이미 읽은 것 ──

export const asset = (values: Partial<GameAsset> & { name: string }): GameAsset => {
  const assetId = values.assetId === undefined ? `asset-${values.name}` : values.assetId
  return { id: assetId ?? `game:${values.name}`, assetId, kind: 'character', role: null, where: 'game', isForGame: true, folder: values.name, plannedAs: null, picture: null, height: null, ...values }
}
export const room = (values: Partial<GameRoom> & { folder: string }): GameRoom => ({ name: values.folder, inGame: true, picture: null, foes: [], leads: [], ...values })
export const reading = (values: Partial<GameReading> = {}): GameReading => ({
  folder: '/games/lantern', name: '등불', id: GAME_ID, library: '/library', isInLibrary: true, screen: { width: 960, height: 540, isDefault: false },
  view: { value: 'side', isDefault: false }, isCoded: false, assets: [], rooms: [], planned: null, problems: [], ...values
})
