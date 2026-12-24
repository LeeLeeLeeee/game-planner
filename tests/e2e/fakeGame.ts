import type { ElectronApplication } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../../src/shared/api'
import type { GameAsset, GamePicture, GameReading, GameRoom, GameResult, KnownGame } from '../../src/shared/game'

// 화면만 보는 시험이라 게임 폴더를 읽는 대신 정한 답을 준다. 다른 앱은 열지 않고 요청만 모은다.

const PICTURES = join(process.cwd(), 'resources/examples/lantern/pictures')

export const LINK = { folder: '/games/lantern', id: 'g1', library: '/library' }
const picture = (path: string): GamePicture => ({ from: 'game', path, frame: null, stamp: '1' })

export const asset = (assetId: string, name: string, values: Partial<GameAsset> = {}): GameAsset => ({
  id: assetId, assetId, name, kind: 'character', role: 'enemy', where: 'game', isForGame: true, folder: `aixel_${assetId}`, plannedAs: null, picture: null, height: null, ...values
})
export const room = (folder: string, name: string, values: Partial<GameRoom> = {}): GameRoom => ({ folder, name, inGame: true, picture: null, foes: [], leads: [], ...values })

export function lanternGame(planId: string): GameReading {
  return {
    folder: LINK.folder, name: '마지막 등불', id: 'g1', library: '/library', isInLibrary: true,
    screen: { width: 960, height: 540, isDefault: false }, view: { value: 'side', isDefault: false }, isCoded: false,
    assets: [
      asset('hero', '사냥꾼', { role: 'player', picture: picture('hero.png'), height: 84, plannedAs: { id: planId, piece: 'hunter' } }),
      asset('spear', '창병', { picture: picture('spear.png'), plannedAs: { id: planId, piece: 'spear' } }),
      asset('shield', '방패병', { picture: picture('shield.png') }),
      asset('soot', '그을음', { where: 'library', role: null, folder: null, plannedAs: { id: planId, piece: 'soot' } }),
      asset('chest', '상자', { kind: 'prop', role: null, picture: picture('p1.png') }),
      asset('lever', '레버', { kind: 'prop', role: null, picture: picture('p2.png') }),
      asset('other', '다른 것', { where: 'library', role: null, folder: null }),
      { ...asset('stone', '돌 재질', { kind: 'material', role: null }), assetId: null, id: 'game:stone' }
    ],
    rooms: [
      room('ruin', '노을 폐허', { picture: picture('room-ruin.png'), foes: [{ folder: 'aixel_spear', count: 1 }, { folder: 'aixel_shield', count: 1 }] }),
      room('well', '우물', { picture: picture('room-ruin.png') })
    ],
    planned: { plan: planId, rooms: { ruin: 'ruin' } },
    problems: []
  }
}

/** 주 프로세스의 답을 바꿔 끼운다. 화면을 열기 전에 부른다. */
export async function fakeGames(app: ElectronApplication, games: KnownGame[], result: GameResult): Promise<void> {
  const files = ['hero.png', 'spear.png', 'shield.png', 'p1.png', 'p2.png', 'room-ruin.png']
  const urls = Object.fromEntries(files.map((name) => [name, `data:image/png;base64,${readFileSync(join(PICTURES, name)).toString('base64')}`]))
  await app.evaluate(({ ipcMain }, { ipc, list, first, images }) => {
    const sent: unknown[] = []
    const state = Object.assign(globalThis, { fakeGame: { sent, answer: { status: 'opened', message: '열었습니다' } as unknown } }).fakeGame
    const answer = (channel: string, reply: (...args: never[]) => unknown): void => {
      ipcMain.removeHandler(channel)
      ipcMain.handle(channel, (_event, ...args) => reply(...(args as never[])))
    }
    answer(ipc.games, () => list)
    answer(ipc.readGame, () => first)
    answer(ipc.gamePicture, (_link: unknown, picture: { path: string }) => images[picture.path] ?? null)
    answer(ipc.newGameFolder, (title: string) => `/games/${title}`)
    answer(ipc.pickGame, () => null)
    for (const channel of [ipc.openAixel, ipc.openWorkbench]) {
      answer(channel, (request: unknown) => {
        sent.push(request)
        return state.answer
      })
    }
  }, { ipc: IPC, list: games, first: result, images: urls })
}

interface FakeState { fakeGame: { sent: unknown[]; answer: unknown } }

/** 다른 앱에 보낸 요청들. */
export const sentRequests = (app: ElectronApplication): Promise<unknown[]> => app.evaluate(() => (globalThis as unknown as FakeState).fakeGame.sent)

/** 다음부터 앱 열기를 실패시킨다. */
export const failOpening = (app: ElectronApplication, reason: string): Promise<void> =>
  app.evaluate((_electron, why) => { (globalThis as unknown as FakeState).fakeGame.answer = { status: 'failed', reason: why } }, reason)

/** 주 프로세스가 화면에 알린다. */
export const tell = (app: ElectronApplication, channel: string, value: unknown): Promise<void> =>
  app.evaluate(({ BrowserWindow }, message) => BrowserWindow.getAllWindows()[0].webContents.send(message.channel, message.value), { channel, value })
