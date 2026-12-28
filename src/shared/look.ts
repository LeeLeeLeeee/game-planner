import { addPiece, type Added } from './edit'
import { addLink } from './links'
import { musicUnits } from './music'
import { active, activePieces, pieceName, type PieceRef } from './pieces'
import type { Action, Hud, HudShape, Music, Plan, SystemKind } from './plan'

// 화면과 조작 화면: 화면 크기의 단계, 키의 이름과 겹침, 화면에 늘 보이는 것, 음악의 자리.

type Size = { width: number; height: number }

// ── 화면 크기 ──

export const SCREEN_SHAPES = [
  { id: 'wide', name: '가로형', sizes: [[320, 180], [384, 216], [480, 270], [640, 360], [960, 540], [1280, 720], [1920, 1080]] },
  { id: 'classic', name: '4:3 비율', sizes: [[256, 192], [320, 240], [400, 300], [512, 384], [640, 480], [800, 600], [1024, 768]] },
  { id: 'tall', name: '세로형', sizes: [[180, 320], [216, 384], [270, 480], [360, 640], [540, 960], [720, 1280]] }
] as const
export type ScreenShape = (typeof SCREEN_SHAPES)[number]

/** 가로와 세로의 비가 가장 가까운 모양. */
export function shapeOf({ width, height }: Size): ScreenShape {
  const gap = ({ sizes: [[w, h]] }: ScreenShape): number => Math.abs(Math.log(width / height / (w / h)))
  return SCREEN_SHAPES.reduce<ScreenShape>((best, shape) => (gap(shape) < gap(best) ? shape : best), SCREEN_SHAPES[0])
}

/** 지금 크기에서 `steps` 단계 크거나 작은 크기. 손으로 적은 크기면 가장 가까운 단계에서 센다. */
export function stepSize(now: Size, steps: number, shape: ScreenShape = shapeOf(now)): Size {
  const gaps = shape.sizes.map(([, height]) => Math.abs(Math.log(height / now.height)))
  const at = Math.max(0, Math.min(shape.sizes.length - 1, gaps.indexOf(Math.min(...gaps)) + steps))
  const [width, height] = shape.sizes[at]
  return { width, height }
}

/** 흔한 모니터(세로로 긴 게임은 전화기)에 꽉 차게 키우는 배수. 정수가 아니면 점의 크기가 고르지 않다. */
export function enlarged({ width, height }: Size): { times: number; isEven: boolean; on: string } {
  const isTall = height > width
  const [w, h] = isTall ? [1080, 1920] : [1920, 1080]
  const times = Math.min(w / width, h / height)
  return { times: Math.round(times * 100) / 100, isEven: times >= 1 && Number.isInteger(times), on: isTall ? '휴대폰' : '모니터' }
}

/** 주인공 키(점)와 화면 높이의 백분율. */
export const heroPixels = (height: number, percent: number): number => Math.max(1, Math.round((height * percent) / 100))
export const heroPercentOf = (height: number, pixels: number): number => Math.round((pixels / height) * 1000) / 10

// ── 조작 ──

export type Device = 'key' | 'pad'
/** 키 하나: 부르는 이름과 너비(보통 키가 1). */
export type KeyCap = readonly [name: string, width?: number]

export const KEY_ROWS: readonly (readonly KeyCap[])[] = [
  [['Esc'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0']],
  [['Tab', 1.4], ['Q'], ['W'], ['E'], ['R'], ['T'], ['Y'], ['U'], ['I'], ['O'], ['P']],
  [['A'], ['S'], ['D'], ['F'], ['G'], ['H'], ['J'], ['K'], ['L'], ['Enter', 1.8]],
  [['Shift', 1.8], ['Z'], ['X'], ['C'], ['V'], ['B'], ['N'], ['M']],
  [['Ctrl', 1.4], ['Alt', 1.2], ['Space', 5]]
]
/** 한 번에 쓰는 네 키. 그림에서는 한 자리다. */
export const KEY_GROUPS = new Map([['방향키', ['↑', '←', '↓', '→']], ['WASD', ['W', 'A', 'S', 'D']]])
export const MOUSE_SPOTS = ['마우스 왼쪽', '마우스 휠', '마우스 오른쪽', '마우스 움직이기'] as const
export const PAD_SPOTS = ['LT', 'LB', 'RT', 'RB', '왼쪽 스틱', '십자키', 'Select', 'Start', 'Y', 'X', 'B', 'A', '오른쪽 스틱'] as const

const KNOWN: Record<Device, string[]> = {
  key: [...KEY_ROWS.flat().map(([name]) => name), ...KEY_GROUPS.keys(), ...MOUSE_SPOTS],
  pad: [...PAD_SPOTS]
}
const plain = (text: string): string => text.toLowerCase().replaceAll(/\s/g, '')
const ALIASES: Record<string, string> = {
  스페이스: 'Space', 스페이스바: 'Space', 엔터: 'Enter', 시프트: 'Shift', 화살표: '방향키', 왼쪽클릭: '마우스 왼쪽', 좌클릭: '마우스 왼쪽', 클릭: '마우스 왼쪽', 오른쪽클릭: '마우스 오른쪽', 우클릭: '마우스 오른쪽', 휠: '마우스 휠', 마우스: '마우스 움직이기'
}

/** 손으로 적은 키 이름이 그림의 어느 자리인지. 그림에 없는 키면 null. */
export function spotOf(device: Device, text: string | null): string | null {
  if (!text) return null
  const name = plain(text)
  return KNOWN[device].find((one) => plain(one) === name) ?? (device === 'key' && Object.hasOwn(ALIASES, name) ? ALIASES[name] : null)
}

/** 자리마다 하는 일. 그림에 없는 이름은 `elsewhere`에 든다. */
export function placedActions(plan: Plan, device: Device): { at: Map<string, Action[]>; elsewhere: Action[]; loose: Action[] } {
  const at = new Map<string, Action[]>()
  const [elsewhere, loose]: Action[][] = [[], []]
  for (const action of active(plan.look.actions)) {
    const spot = spotOf(device, action[device])
    if (spot) at.set(spot, [...(at.get(spot) ?? []), action])
    else if (action[device]) elsewhere.push(action)
    else loose.push(action)
  }
  return { at, elsewhere, loose }
}

export interface KeyClash { device: Device; spot: string; actions: Action[]; text: string }

/** 기기별로 같은 버튼을 쓰는 행동들. WASD와 W처럼 묶음에 든 키도 겹친 것으로 본다. */
export function keyClashes(plan: Plan, device?: Device): KeyClash[] {
  if (!device) return [...keyClashes(plan, 'key'), ...keyClashes(plan, 'pad')]
  const { at, elsewhere } = placedActions(plan, device)
  // 그림에 없는 버튼은 처음 적은 표기로 묶되, 각 행동의 원문은 그대로 둔다.
  const labels = new Map<string, string>()
  for (const action of elsewhere) {
    const label = action[device] ?? ''
    const name = plain(label)
    if (!name) continue
    const spot = labels.get(name) ?? label
    labels.set(name, spot)
    at.set(spot, [...(at.get(spot) ?? []), action])
  }
  return [...at].flatMap(([spot, actions]): KeyClash[] => {
    const inside = (KEY_GROUPS.get(spot) ?? []).flatMap((key) => at.get(key) ?? [])
    const all = device === 'key' ? [...actions, ...inside] : actions
    if (all.length < 2) return []
    const text = `${device === 'pad' ? '패드 ' : ''}${spot}: ${all.map((one) => one.name || '이름 없음').join(', ')}`
    return [{ device, spot, actions: all, text }]
  })
}

// ── 화면에 늘 보이는 것 ──

const HUD_OF: Partial<Record<SystemKind, HudShape>> = { fight: 'bar', resource: 'number', time: 'text', growth: 'bar', lose: 'icons', win: 'text' }
export const HUD_LABELS: Record<HudShape, string> = { bar: '게이지', number: '숫자', icons: '아이콘', text: '텍스트', map: '미니맵' }

/** 끌어 놓은 자리(0~100). 가장자리와 가운데에 가까우면 거기에 붙는다. */
export function snapSpot(x: number, y: number): { x: number; y: number } {
  const snap = (value: number): number => {
    const kept = Math.max(0, Math.min(100, value))
    return [0, 50, 100].find((line) => Math.abs(line - kept) <= 6) ?? Math.round(kept * 10) / 10
  }
  return { x: snap(x), y: snap(y) }
}

/** 규칙이나 아이템을 화면에 놓는다. 이름과 모습을 그것에서 가져오고 서로 잇는다. */
export function putOnScreen(plan: Plan, from: string, x: number, y: number): Added {
  const ref = activePieces(plan).get(from)
  if (!ref) return { plan, id: '' }
  const shape = ref.kind === 'system' ? HUD_OF[ref.piece.kind] : undefined
  const added = addPiece(plan, 'hud', { name: pieceName(ref), shape: shape ?? 'number', ...snapSpot(x, y) })
  return { plan: addLink(added.plan, from, added.id), id: added.id }
}

/** 화면에 놓을 만한 것 가운데 아직 안 놓은 것: 규칙과 자원. */
export function offScreen(plan: Plan): PieceRef[] {
  const shown = new Set(active(plan.look.hud).map((one) => one.id))
  const isShown = (id: string): boolean => plan.links.some((link) => (link.a === id && shown.has(link.b)) || (link.b === id && shown.has(link.a)))
  return [...activePieces(plan).values()].filter((ref) => ref.kind === 'system' && ref.piece.name && !isShown(ref.piece.id))
}

/** 같은 구석에 놓인 것들은 한 줄씩 비켜 놓는다. 저장하지 않고 그릴 때만 쓴다. */
export function hudRows(list: Hud[], heights: number[]): Map<string, number> {
  const rows = new Map<string, number>()
  const edges = new Map<string, number>()
  list.forEach(({ id, x, y }, i) => {
    const key = `${x},${y}`
    const height = heights[i] ?? 0
    // 위쪽은 윗변부터 아래로, 아래쪽은 아랫변부터 위로 쌓는다.
    const direction = y > 50 ? -1 : 1
    const start = height * (y > 50 ? 1 - y / 100 : -y / 100)
    const edge = edges.get(key) ?? start
    rows.set(id, edge - start)
    edges.set(key, edge + direction * (height + 6))
  })
  return rows
}

// ── 음악 ──

export function musicPlaces(music: Music, pieces: Map<string, PieceRef>): string {
  return musicUnits(music).flatMap((id) => {
    const place = pieces.get(id)
    return place?.kind === 'unit' ? [pieceName(place)] : []
  }).join(', ')
}

export function musicText(music: Music, pieces: Map<string, PieceRef>): string {
  const { name, tempo, line } = music
  return [musicPlaces(music, pieces), name || '이름 없음', `${tempo} BPM`, line].filter(Boolean).join(' · ')
}

export const TEMPO = { min: 30, max: 240 }
export const tempoPlace = (tempo: number): number => Math.max(0, Math.min(1, (tempo - TEMPO.min) / (TEMPO.max - TEMPO.min)))
export const tempoAt = (place: number): number => Math.round(TEMPO.min + Math.max(0, Math.min(1, place)) * (TEMPO.max - TEMPO.min))

/** 가까운 빠르기끼리 겹치지 않게 줄을 나눈다. `width`는 이름표가 차지하는 너비(0~1). */
export function tempoRows(list: Pick<Music, 'id' | 'tempo'>[], width: number): Map<string, number> {
  const ends: number[] = []
  const rows = new Map<string, number>()
  for (const one of [...list].sort((a, b) => a.tempo - b.tempo)) {
    const at = tempoPlace(one.tempo)
    const free = ends.findIndex((end) => end <= at)
    const row = free < 0 ? ends.length : free
    ends[row] = at + width
    rows.set(one.id, row)
  }
  return rows
}
