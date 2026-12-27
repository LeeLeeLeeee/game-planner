import type { DoorOpens, GameLink, View } from './plan'

// 이은 게임과 aixel 라이브러리에서 읽은 것의 모양. 파일에서 본 사실만 담고, 기획과 견주는 것은 match.ts가 한다.

export type { GameLink }

/** 그림 하나를 가리키는 표. 내용은 `gamePicture`로 받는다. `stamp`가 바뀌면 그림이 바뀐 것이다. */
export interface GamePicture {
  from: 'game' | 'library'
  /** 게임 폴더나 라이브러리 안의 경로. */
  path: string
  /** 여러 컷이 한 줄로 든 그림이면 첫 컷의 크기. */
  frame: { width: number; height: number } | null
  stamp: string
}

/** 만들기 시작한 때와 게임에 마지막으로 넣은 때. */
export interface MadeDates { from: string; to: string }

export type AssetKind = 'character' | 'item' | 'prop' | 'effect' | 'material' | 'tileset' | 'wall' | 'door' | 'background' | 'other'
export type AssetRole = 'player' | 'enemy' | 'boss'

export interface GameAsset {
  /** 화면에서 가리키는 이름. aixel에서 온 것은 assetId, 아니면 `game:<폴더>`다. */
  id: string
  /** null이면 aixel에서 만든 것이 아니라 조각에 이을 수 없다. */
  assetId: string | null
  name: string
  /** 게임에 등록한 뒤에도 보관함에서 읽은 원본 이름을 따로 보인다. */
  aixelName?: string
  kind: AssetKind
  /** 게임에서 맡은 역할. 게임에 없거나 안 정했으면 null. */
  role: AssetRole | null
  /** game: 게임에 있음. library: aixel에서 만드는 중이고 게임에는 아직 없음. */
  where: 'game' | 'library'
  /** 이 게임의 것: 게임에 있거나, 이 게임의 색과 크기로 만드는 중이다. 라이브러리 하나를 여러 게임이 함께 쓰기도 한다. */
  isForGame: boolean
  /** 게임 안의 폴더 이름. */
  folder: string | null
  /** 기획판에서 보낸 요청으로 만들었으면 그 기획과 조각. */
  plannedAs: { id: string; piece: string } | null
  picture: GamePicture | null
  /** 게임 주인공의 그려진 키(게임 화면의 픽셀). 주인공이 아니거나 잴 수 없으면 null. */
  height: number | null
  /** 두 날짜가 모두 남아 있는 것만. */
  dates?: MadeDates
}

export interface GameRoom {
  /** 방 폴더 이름. */
  folder: string
  name: string
  /** false면 Workbench에서 만드는 중이고 게임에는 아직 없다. */
  inGame: boolean
  picture: GamePicture | null
  /** 놓인 적과 보스: 에셋의 폴더 이름과 마릿수. 배치를 못 읽었으면 null. */
  foes: { folder: string; count: number }[] | null
  /** 문으로 갈 수 있는 방의 폴더 이름. 배치를 못 읽었으면 null. */
  leads: string[] | null
  dates?: MadeDates
}

export interface GameReading {
  folder: string
  name: string
  id: string | null
  /** 읽은 aixel 라이브러리. 아직 안 골랐거나 못 읽으면 null이다. 못 읽은 까닭은 problems에 있다. */
  library: string | null
  /** 라이브러리가 이 게임을 안다. 그래야 새 에셋에 게임의 색과 크기가 저절로 들어간다. */
  isInLibrary: boolean
  /** `isDefault`: 게임 파일에 적혀 있지 않아 기본값으로 읽음. */
  screen: { width: number; height: number; isDefault: boolean }
  view: { value: View; isDefault: boolean }
  /** 시작 장면을 코드로 짠 게임. 방에 놓지 않은 적과 방의 차례는 파일로 알 수 없다. */
  isCoded: boolean
  assets: GameAsset[]
  rooms: GameRoom[]
  /** Workbench가 남긴 표시: 어느 기획의 어느 조각이 어느 방인지. */
  planned: { plan: string; rooms: Record<string, string> } | null
  /** 읽지 못한 것. 화면에 그대로 보일 말. */
  problems: string[]
}

export type GameResult = { ok: true; game: GameReading } | { ok: false; reason: string }

/** 이을 수 있는 게임 하나. Workbench의 게임 목록에서 온다. */
export interface KnownGame {
  link: GameLink
  name: string
  /** 이 게임을 만든 기획의 id. */
  plan: string | null
}

// ── 두 앱에 보내는 요청 ──
export interface NewAssetRequest {
  library: string
  screen: 'new-asset'
  kind: 'character' | 'item' | 'prop' | 'effect'
  name: string
  request: string
  gameId?: string
  plan: { id: string; piece: string }
}
export interface OpenAssetRequest {
  library: string
  screen: 'asset'
  assetId: string
}
export type AixelRequest = NewAssetRequest | OpenAssetRequest

export interface NewGameRequest {
  screen: 'new-game'
  folder: string
  name: string
  size: [number, number]
  view: View
  genre?: string
  /** 주인공 키(게임 화면의 픽셀). Workbench가 만들 수 있는 가장 가까운 키를 보이고 사람이 고른다. */
  heroHeight?: number
  plan: { id: string }
}
/** `item`은 기획의 조각. `asset`은 그 조각에 이은 aixel 에셋(assetId). 갈 곳과 연출은 글이고, 진짜 자리와 소품은 Workbench에서 고른다. */
export interface RoomGoal { item: string; name: string; count: number; destination: string; action: string; asset?: string }
/** 도형은 [왼쪽, 위, 너비, 높이]. 발판인지 바닥인지 장식인지는 Workbench에서 고른다. */
export interface RoomSketch { size: [number, number]; blocks: [number, number, number, number][] }
export interface NewRoomsRequest {
  screen: 'new-rooms'
  folder: string
  plan: { id: string }
  /**
   * `at`은 게임 지도에서 방의 왼쪽 위(픽셀). `room`은 사람이 손으로 이은, 이미 있는 방의 폴더 이름이다.
   * `room`이 있거나 이 기획에서 이미 만든 방은 다시 만들지 않는다. 목표와 스케치는 Workbench가 지난번에 받은 것과 견주어
   * 바뀐 것만 보인다. 요청에 든 방에 없으면 기획에서 뺀 것으로 읽으므로, 이웃이라 끼운 방에도 있는 대로 모두 적는다.
   */
  rooms: { piece: string; name: string; size?: [number, number]; at?: [number, number]; start?: boolean; room?: string; goal?: RoomGoal; sketch?: RoomSketch }[]
  /** 양 끝은 `rooms`의 piece이고, a에서 b로 갈 때 잠긴다. 요청에 든 방 사이의 문은 모두 적는다. */
  doors: { a: string; b: string; need?: { id: string; name: string }; opens?: DoorOpens }[]
}
export type WorkbenchRequest = NewGameRequest | NewRoomsRequest | { screen: 'game'; folder: string; room?: string }

/** opened: 떠 있는 창에 넘김. started: 앱을 띄움. 두 앱 모두 채워 놓기만 하고, 만드는 것은 사람이 거기서 누른다. */
export type OpenAppResult = { status: 'opened' | 'started'; message: string } | { status: 'failed'; reason: string }
