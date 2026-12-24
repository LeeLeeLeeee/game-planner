import { readFileSync, statSync } from 'node:fs'
import { basename, join, sep } from 'node:path'
import { PNG } from 'pngjs'
import { z } from 'zod'
import type { GameLink, GamePicture } from '../../shared/game'
import { effectFile, JsonReader, realInside } from './files'
import { pictureStages } from './readLibrary'

// 게임과 라이브러리의 그림을 화면에 보일 PNG로. 첫 컷만 남기고 둘레의 빈 곳을 잘라 낸다. 방은 전체를 보인다.

/** Workbench가 방 폴더마다 두는 방 전체의 그림. */
export const ROOM_PICTURE = 'map-preview.png'

const MAX_BYTES = 32 * 1024 * 1024
/** 이보다 큰 그림(처음 디자인)은 줄여서 보낸다. */
const MAX_SIDE = 1024
const SHRUNK_SIDE = 512
/** aixel이 그림 그리기 방식의 레이어를 나누어 두는 조각의 크기. */
const PAINT_TILE = 256

interface Area { x: number; y: number; width: number; height: number }

/** `dirs`: 그림을 보여도 되는 게임 안의 폴더들(readGame의 pictureDirs). */
export function gamePicture(link: GameLink, picture: GamePicture, dirs: string[]): string | null {
  try {
    const image = picture.from === 'game' ? fromGame(link.folder, picture, dirs) : link.library && fromLibrary(link.library, picture.path)
    if (!image) return null
    const shown = basename(picture.path) === ROOM_PICTURE ? image : trim(image)
    return shown && `data:image/png;base64,${PNG.sync.write(shrink(shown)).toString('base64')}`
  } catch (error) {
    console.error('그림을 읽지 못했습니다:', picture.path, error)
    return null
  }
}

/** 첫 컷에 그려진 것의 높이. */
export function drawnHeight(file: string, { frame, stamp }: GamePicture): number | null {
  const key = `${file}@${stamp}`
  const known = heights.get(key)
  if (known !== undefined) return known
  let height: number | null = null
  try {
    height = drawnArea(firstFrame(decode(file), frame))?.height ?? null
  } catch (error) {
    console.error('그림을 재지 못했습니다:', file, error)
  }
  heights.set(key, height)
  return height
}
const heights = new Map<string, number | null>()

function fromGame(folder: string, { path, frame }: GamePicture, dirs: string[]): PNG | null {
  const file = path.toLowerCase().endsWith('.png') ? realInside(folder, path) : null
  if (!file || !dirs.some((dir) => file.startsWith(`${realInside(folder, dir)}${sep}`))) return null
  return firstFrame(decode(file), frame)
}

function decode(file: string): PNG {
  if (statSync(file).size > MAX_BYTES) throw new Error('그림 파일이 너무 큽니다.')
  return PNG.sync.read(readFileSync(file))
}

const firstFrame = (image: PNG, frame: GamePicture['frame']): PNG =>
  frame ? cut(image, { x: 0, y: 0, width: Math.min(frame.width, image.width), height: Math.min(frame.height, image.height) }) : image

function cut(image: PNG, { x, y, width, height }: Area): PNG {
  const out = new PNG({ width, height })
  PNG.bitblt(image, out, x, y, width, height, 0, 0)
  return out
}

function drawnArea({ data, width, height }: PNG): Area | null {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!data[(y * width + x) * 4 + 3]) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

function trim(image: PNG): PNG | null {
  const area = drawnArea(image)
  return area && cut(image, area)
}

/** 네모 칸마다 평균을 낸다. 투명한 점은 색에 섞지 않는다. */
function shrink(image: PNG): PNG {
  const side = Math.max(image.width, image.height)
  if (side <= MAX_SIDE) return image
  const step = Math.ceil(side / SHRUNK_SIDE)
  const out = new PNG({ width: Math.ceil(image.width / step), height: Math.ceil(image.height / step) })
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const sum = [0, 0, 0, 0]
      let count = 0
      for (let fromY = y * step; fromY < Math.min(image.height, (y + 1) * step); fromY++) {
        for (let fromX = x * step; fromX < Math.min(image.width, (x + 1) * step); fromX++) {
          const at = (fromY * image.width + fromX) * 4
          const alpha = image.data[at + 3]
          for (let part = 0; part < 3; part++) sum[part] += image.data[at + part] * alpha
          sum[3] += alpha
          count++
        }
      }
      const to = (y * out.width + x) * 4
      for (let part = 0; part < 3; part++) out.data[to + part] = sum[3] ? Math.round(sum[part] / sum[3]) : 0
      out.data[to + 3] = Math.round(sum[3] / count)
    }
  }
  return out
}

// ── aixel 라이브러리 ──

const blob = z.looseObject({ hash: z.string().regex(/^[0-9a-f]{64}$/), ext: z.literal('png') })
const placed = z.looseObject({ image: blob, x: z.number().int(), y: z.number().int() })
const size = z.number().int().positive().max(8192)
/** 픽셀, 그림 그리기, 3D 세 방식의 문서에서 그림이 든 칸만 본다. */
const draftFile = z.looseObject({
  document: z.looseObject({
    width: size.optional(), height: size.optional(), canvas: z.looseObject({ width: size, height: size }).optional().catch(undefined),
    frames: z.array(z.looseObject({ id: z.string() })).optional().catch(undefined),
    layers: z.array(z.looseObject({
      visible: z.boolean().default(true),
      cels: z.record(z.string(), placed).optional().catch(undefined),
      image: blob.optional().catch(undefined), x: z.number().int().default(0), y: z.number().int().default(0),
      tiles: z.array(z.looseObject({ x: z.number().int(), y: z.number().int(), png: blob })).optional().catch(undefined)
    })).optional().catch(undefined),
    render: z.looseObject({
      pictureSet: z.looseObject({ directions: z.array(z.looseObject({ frames: z.array(z.looseObject({ blob })) })) })
    }).nullish().catch(null)
  })
})
const candidatesFile = z.array(z.looseObject({ blob: z.string().regex(/^[0-9a-f]{64}$/) }))

interface Part { hash: string; x: number; y: number }

/** 에셋의 지금 모습. 나중 단계부터 보고, 문서로 그릴 수 없으면(값으로 만든 이펙트) 게임에 보낸 그림을 쓴다. */
function fromLibrary(library: string, path: string): PNG | null {
  const dir = realInside(library, path)
  if (!dir || !dir.startsWith(`${realInside(library, 'assets')}${sep}`)) return null
  const load = (hash: string): PNG => decode(join(dir, 'blobs', `${hash}.png`))
  for (const stage of pictureStages(dir)) {
    const found = partsOf(stage)
    if (!found?.parts.length) continue
    const images = found.parts.map((part) => ({ ...part, image: load(part.hash) }))
    const image = found.size ? new PNG(found.size) : images[0].image
    if (found.size) for (const part of images) paste(image, part.image, part.x, part.y)
    return image
  }
  return exportedEffect(library, path)
}

function partsOf(file: string): { size: { width: number; height: number } | null; parts: Part[] } | null {
  let json: unknown
  try {
    json = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
  const candidates = candidatesFile.safeParse(json)
  if (candidates.success) return { size: null, parts: candidates.data.slice(-1).map((one) => ({ hash: one.blob, x: 0, y: 0 })) }
  const draft = draftFile.safeParse(json)
  if (!draft.success) return null
  const { width, height, canvas, frames, layers = [], render } = draft.data.document
  const rendered = render?.pictureSet.directions[0]?.frames[0]
  if (rendered) return { size: null, parts: [{ hash: rendered.blob.hash, x: 0, y: 0 }] }
  const first = frames?.[0]?.id
  // 목록의 앞이 아래에 깔린다.
  const parts = layers.filter((layer) => layer.visible).flatMap(({ cels, image, x, y, tiles }): Part[] => {
    const cel = first === undefined ? undefined : cels?.[first]
    if (cel) return [{ hash: cel.image.hash, x: cel.x, y: cel.y }]
    if (image) return [{ hash: image.hash, x, y }]
    return tiles?.map((tile) => ({ hash: tile.png.hash, x: tile.x * PAINT_TILE, y: tile.y * PAINT_TILE })) ?? []
  })
  return { size: width && height ? { width, height } : canvas ?? null, parts }
}

/** 값으로 만든 이펙트는 게임에 보낼 때 그려진다. 그 묶음의 첫 컷. */
function exportedEffect(library: string, path: string): PNG | null {
  const dir = realInside(library, path.replace(/^assets/, 'exports'))
  if (!dir) return null
  const sheet = new JsonReader(library).read(join(dir, 'effect.json'), effectFile)?.layers.find((layer) => layer.sheet)?.sheet
  const file = sheet && realInside(dir, sheet.file)
  return file ? firstFrame(decode(file), { width: sheet.frameWidth, height: sheet.frameHeight }) : null
}

/** 투명한 정도에 맞춰 위에 겹쳐 그린다. 그림 밖으로 나가는 점은 버린다. */
function paste(to: PNG, from: PNG, left: number, top: number): void {
  for (let y = 0; y < from.height; y++) {
    for (let x = 0; x < from.width; x++) {
      const [toX, toY] = [left + x, top + y]
      if (toX < 0 || toY < 0 || toX >= to.width || toY >= to.height) continue
      const a = (y * from.width + x) * 4
      const b = (toY * to.width + toX) * 4
      const over = from.data[a + 3] / 255
      const under = (to.data[b + 3] / 255) * (1 - over)
      const alpha = over + under
      if (!alpha) continue
      for (let part = 0; part < 3; part++) to.data[b + part] = Math.round((from.data[a + part] * over + to.data[b + part] * under) / alpha)
      to.data[b + 3] = Math.round(alpha * 255)
    }
  }
}
