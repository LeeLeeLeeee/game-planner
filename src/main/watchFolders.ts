import { watch, type FSWatcher } from 'node:fs'

/** fs.watch는 macOS가 바쁘면 신호를 잃는다. 그래서 신호가 없어도 이만큼마다 한 번 본다. */
const CHECK_MS = 3000
/** 여러 번 나누어 쓰는 편집기를 기다린다. */
const SETTLE_MS = 100

/** `roots` 아래가 바뀐 듯하면 `look`을 부른다. 무엇이 바뀌었는지는 `look`이 스스로 가린다. 아직 없는 폴더는 때마다 보는 것으로만 안다. */
export function watchFolders(roots: string[], look: () => void, isNoise: (file: string) => boolean = () => false): { close(): void } {
  let waiting: NodeJS.Timeout | undefined
  const onSignal = (_event: string, file: string | null): void => {
    if (file !== null && isNoise(file)) return
    clearTimeout(waiting)
    waiting = setTimeout(look, SETTLE_MS)
  }
  const watchers = roots.flatMap((root): FSWatcher[] => {
    try {
      const watcher = watch(root, { recursive: true, persistent: false }, onSignal)
      watcher.on('error', (error) => console.error(`${root}의 신호를 받지 못합니다. 3초마다 보는 것은 계속합니다:`, error))
      return [watcher]
    } catch {
      return []
    }
  })
  const timer = setInterval(look, CHECK_MS).unref()
  return {
    close() {
      clearTimeout(waiting)
      clearInterval(timer)
      for (const watcher of watchers) watcher.close()
    }
  }
}
