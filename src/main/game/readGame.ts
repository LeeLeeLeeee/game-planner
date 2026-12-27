import { existsSync, readFileSync } from 'node:fs'
import { basename, isAbsolute, join, normalize } from 'node:path'
import { z } from 'zod'
import type { GameAsset, GameLink, GamePicture, GameReading, GameResult, GameRoom, MadeDates } from '../../shared/game'
import type { View } from '../../shared/plan'
import { effectFile, foldersIn, frameSize, JsonReader, kindOf, stampOf, word } from './files'
import { drawnHeight, ROOM_PICTURE } from './pictures'
import { readLibrary } from './readLibrary'

// 게임 폴더에서 있는 그대로의 사실을 읽는다. 파일의 자리와 뜻은 game-workbench가 정한 것이다.

/** project.godot에 화면 크기가 없을 때 Workbench가 쓰는 크기. */
const DEFAULT_SCREEN = { width: 480, height: 270 }
const VIEWS: Record<string, View> = { side: 'side', top: 'top', 'top-down': 'top', quarter: 'angled' }

const settingsFile = z.looseObject({ characterDir: word, view: word })
const makeFile = z.looseObject({ view: word })
const identityFile = z.looseObject({ id: z.string() })
const plannedFile = z.looseObject({ version: z.literal(1), plan: z.string(), rooms: z.record(z.string(), z.string()) })
const markerFile = z.looseObject({ source: z.looseObject({ type: word, assetId: word }).optional().catch(undefined) })
const managedFile = z.looseObject({ assetId: z.string(), registeredDir: z.string() })
const assetFile = z.looseObject({
  kind: word, displayName: word, role: word,
  gameScale: z.number().positive().optional().catch(undefined),
  motions: z.record(z.string(), frameSize.optional().catch(undefined)).catch({})
})
const specFile = z.looseObject({ kind: word, createdAt: word })
const importedFile = z.looseObject({ updatedAt: word })
const versionsFile = z.looseObject({ inGame: z.number().nullish().catch(null), versions: z.array(z.looseObject({ version: z.number(), savedAt: word })).catch([]) })
const displayFile = z.looseObject({ name: word })
const linkTo = z.looseObject({ room: z.string() })
const roomFile = z.looseObject({
  actors: z.array(z.looseObject({ asset: z.string(), tag: z.string(), spawn: z.looseObject({ list: z.array(z.string()) }).optional() })).default([]),
  exits: z.array(z.looseObject({ link: linkTo.optional(), moreLinks: z.array(linkTo).optional() })).default([])
})

export function readGame(link: GameLink): GameResult {
  const { folder } = link
  if (!isAbsolute(folder) || !existsSync(folder)) return { ok: false, reason: `게임 폴더가 없습니다: ${folder}` }
  let project: string
  try {
    project = readFileSync(join(folder, 'project.godot'), 'utf8')
  } catch {
    return { ok: false, reason: `Godot 게임 폴더가 아닙니다. project.godot이 없습니다: ${folder}` }
  }
  const json = new JsonReader(folder)
  const settings = json.read(join(folder, '.workbench/settings.json'), settingsFile)
  const id = link.id ?? json.read(join(folder, '.workbench/game-id.json'), identityFile)?.id ?? null
  const { assets, rooms } = readRegistered(folder, assetDirOf(settings?.characterDir), json)
  const library = readLibrary(link.library, id)
  const originals = new Map(library.assets.map((asset) => [asset.assetId, asset]))
  const inGame = new Set(assets.map((asset) => asset.assetId))
  const game: GameReading = {
    folder,
    name: unquoted(projectValue(project, 'application', 'config/name')) || basename(folder),
    id,
    library: library.root,
    isInLibrary: library.knowsGame,
    screen: screenOf(project),
    view: viewOf(json.read(join(folder, 'art/make/_game.json'), makeFile)?.view ?? settings?.view),
    isCoded: !/^(res:\/\/generated\/rooms\/.*)?$/.test(unquoted(projectValue(project, 'application', 'run/main_scene'))),
    assets: [
      ...assets.map((asset) => {
        const original = asset.assetId ? originals.get(asset.assetId) : undefined
        return { ...asset, aixelName: original?.name, plannedAs: original?.plannedAs ?? null, ...assetDates(folder, asset.assetId, library.createdAt, json) }
      }),
      ...library.assets.filter((asset) => !inGame.has(asset.assetId))
    ],
    rooms: [...rooms.map((room) => ({ ...room, ...roomDates(folder, room.folder, json) })), ...readDraftRooms(folder, new Set(rooms.map((room) => room.folder)), json)],
    planned: json.read(join(folder, '.workbench/planned.json'), plannedFile),
    problems: []
  }
  return { ok: true, game: { ...game, problems: [...json.problems, ...library.problems] } }
}

// ── 만든 날짜 ──

/** 한쪽만 남아 있으면 며칠 걸렸는지 알 수 없으므로 적지 않는다. */
function datesOf(from: string | undefined, to: string | undefined): { dates?: MadeDates } {
  if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return {}
  return { dates: { from, to } }
}

/** aixel에서 만들기 시작한 때와, Workbench가 게임에 넣은 때. */
function assetDates(folder: string, assetId: string | null, createdAt: Map<string, string>, json: JsonReader): { dates?: MadeDates } {
  if (assetId === null) return {}
  return datesOf(createdAt.get(assetId), json.read(join(folder, '.workbench/aixel-imports', assetId, 'registered-v2.json'), importedFile)?.updatedAt)
}

/** Workbench에서 방을 시작한 때와, 게임에 든 판을 저장한 때. */
function roomDates(folder: string, name: string, json: JsonReader): { dates?: MadeDates } {
  const history = json.read(join(folder, DRAFTS, name, 'room-versions/index.json'), versionsFile)
  return datesOf(json.read(join(folder, DRAFTS, name, 'spec.json'), specFile)?.createdAt, history?.versions.find(({ version }) => version === history.inGame)?.savedAt)
}

// ── project.godot ──

/** 한 묶음(`[section]`)에 적힌 값. 적힌 그대로라 글에는 따옴표가 남아 있다. */
function projectValue(project: string, section: string, key: string): string | null {
  let current = ''
  for (const line of project.split(/\r?\n/)) {
    const header = /^\s*\[([^\]]+)\]\s*(?:;.*)?$/.exec(line)
    if (header) {
      current = header[1]
      continue
    }
    const at = line.indexOf('=')
    if (current !== section || at < 0 || line.slice(0, at).trim() !== key) continue
    return /^\s*("(?:[^"\\]|\\.)*"|[^;]*?)\s*(?:;.*)?$/.exec(line.slice(at + 1))?.[1] ?? null
  }
  return null
}

function unquoted(value: string | null): string {
  if (!value?.startsWith('"')) return value ?? ''
  try {
    return String(JSON.parse(value))
  } catch {
    return value.slice(1, -1)
  }
}

function screenOf(project: string): GameReading['screen'] {
  const size = (axis: string): number => Number(projectValue(project, 'display', `window/size/viewport_${axis}`))
  const [width, height] = [size('width'), size('height')]
  if (!(width > 0) || !(height > 0)) return { ...DEFAULT_SCREEN, isDefault: true }
  // Workbench의 픽셀 화면 애드온은 큰 창에 작은 화면을 키워 보인다. 사람이 크기를 정했으면(own_size) 적힌 그대로다.
  const isOn = (key: string): boolean => projectValue(project, 'workbench_pixel_screen', key) === 'true'
  const isEnlarged = isOn('enabled') && !isOn('own_size') && Math.min(width / DEFAULT_SCREEN.width, height / DEFAULT_SCREEN.height) >= 2
  return isEnlarged ? { ...DEFAULT_SCREEN, isDefault: false } : { width, height, isDefault: false }
}

function viewOf(view: string | undefined): GameReading['view'] {
  const known = view === undefined ? undefined : VIEWS[view]
  return { value: known ?? 'side', isDefault: known === undefined }
}

// ── 등록한 에셋과 방 ──

const EFFECTS = 'assets/effects'
const DRAFTS = 'art/make'
const DEFAULT_ASSETS = 'assets/characters'

/** 게임 밖을 가리키는 설정은 쓰지 않는다. */
function assetDirOf(characterDir: string | undefined): string {
  const dir = normalize(characterDir ?? DEFAULT_ASSETS)
  return isAbsolute(dir) || dir.startsWith('..') ? DEFAULT_ASSETS : dir
}

/** 그림을 보여도 되는 게임 안의 폴더들. */
export function pictureDirs(folder: string): string[] {
  return [assetDirOf(new JsonReader(folder).read(join(folder, '.workbench/settings.json'), settingsFile)?.characterDir), EFFECTS, DRAFTS]
}

function pictureAt(folder: string, path: string, frame: GamePicture['frame'] = null): GamePicture | null {
  const stamp = stampOf(join(folder, path))
  return stamp === null ? null : { from: 'game', path, frame, stamp }
}

function readRegistered(folder: string, assetDir: string, json: JsonReader): { assets: GameAsset[]; rooms: GameRoom[] } {
  const migrated = new Map(foldersIn(join(folder, DRAFTS)).flatMap((name): [string, string][] => {
    const lock = json.read(join(folder, DRAFTS, name, 'aixel-managed.json'), managedFile)
    return lock ? [[normalize(lock.registeredDir), lock.assetId]] : []
  }))
  const assetIdOf = (dir: string): string | null => {
    const source = json.read(join(folder, dir, '.workbench-registration'), markerFile)?.source
    return (source?.type === 'asset-tool' ? source.assetId : undefined) ?? migrated.get(dir) ?? null
  }
  const make = (dir: string, name: string, rest: Pick<GameAsset, 'name' | 'kind' | 'role' | 'picture' | 'height'>): GameAsset => {
    const assetId = assetIdOf(dir)
    return { id: assetId ?? `game:${name}`, assetId, where: 'game', isForGame: true, folder: name, plannedAs: null, ...rest }
  }

  const assets: GameAsset[] = []
  const rooms: GameRoom[] = []
  for (const name of foldersIn(join(folder, assetDir))) {
    const dir = join(assetDir, name)
    const info = json.read(join(folder, dir, 'asset.json'), assetFile)
    if (!info) continue
    if (info.kind === 'map') {
      rooms.push(roomOf(folder, name, info.displayName, true, join(dir, ROOM_PICTURE), json.read(join(folder, dir, 'map.json'), roomFile)))
      continue
    }
    const first = ['기준그림', name, 'tiles', ...Object.keys(info.motions)].find((motion) => stampOf(join(folder, dir, `${motion}.png`)))
    const size = first === undefined ? undefined : info.motions[first]
    const picture = first === undefined ? null : pictureAt(folder, join(dir, `${first}.png`), size ? { width: size.frameWidth, height: size.frameHeight } : null)
    const role = info.role === 'player' || info.role === 'enemy' || info.role === 'boss' ? info.role : null
    const height = role === 'player' && picture ? drawnHeight(join(folder, picture.path), picture) : null
    assets.push(make(dir, name, { name: info.displayName ?? name, kind: kindOf(info.kind ?? 'character'), role, picture, height: height && Math.round(height * (info.gameScale ?? 1)) }))
  }
  for (const name of foldersIn(join(folder, EFFECTS))) {
    const dir = join(EFFECTS, name)
    const effect = json.read(join(folder, dir, 'effect.json'), effectFile)
    if (!effect) continue
    const sheet = effect.layers.find((layer) => layer.sheet)?.sheet
    const picture = sheet ? pictureAt(folder, join(dir, sheet.file), { width: sheet.frameWidth, height: sheet.frameHeight }) : null
    assets.push(make(dir, name, { name: effect.name ?? name, kind: 'effect', role: null, picture, height: null }))
  }
  return { assets, rooms }
}

/** 만드는 중이고 게임에는 아직 넣지 않은 방. */
function readDraftRooms(folder: string, inGame: Set<string>, json: JsonReader): GameRoom[] {
  return foldersIn(join(folder, DRAFTS)).filter((name) => !inGame.has(name)).flatMap((name) => {
    const dir = join(DRAFTS, name)
    if (json.read(join(folder, dir, 'spec.json'), specFile)?.kind !== 'map') return []
    const title = json.read(join(folder, dir, '_display.json'), displayFile)?.name
    return [roomOf(folder, name, title, false, join(dir, ROOM_PICTURE), json.read(join(folder, dir, '05-map/placement.json'), roomFile))]
  })
}

function roomOf(folder: string, name: string, title: string | undefined, inGame: boolean, picture: string, layout: z.infer<typeof roomFile> | null): GameRoom {
  const counts = new Map<string, number>()
  const foes = layout?.actors.flatMap(({ asset, tag, spawn }) => (tag === 'spawn' ? spawn?.list ?? [asset] : tag === 'enemy' || tag === 'boss' ? [asset] : [])) ?? []
  for (const foe of foes) counts.set(foe, (counts.get(foe) ?? 0) + 1)
  return {
    folder: name, name: title ?? name, inGame, picture: pictureAt(folder, picture),
    foes: layout && [...counts].map(([asset, count]) => ({ folder: asset, count })),
    leads: layout && [...new Set(layout.exits.flatMap(({ link, moreLinks = [] }) => (link ? [link, ...moreLinks] : moreLinks).map(({ room }) => room)))]
  }
}
