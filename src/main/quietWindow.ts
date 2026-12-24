import type { BrowserWindowConstructorOptions } from 'electron'

/**
 * `QUIET_WINDOW=1`(화면 시험이 켠다)이면 사용자의 초점을 빼앗지 않고 뜬다: Dock 아이콘 없이, 앞으로 나오지 않고,
 * 투명하고 누르기가 통과하는 창으로. aixel, game-workbench와 같은 이름을 쓴다.
 */
export interface QuietWindow {
  quiet: boolean
  /** 앱이 준비되기 전에 정하는 macOS 활성화 방식. null이면 그대로 둔다. */
  activationPolicy: 'accessory' | null
  /** 창을 만들 때 더하는 값. */
  windowOptions: BrowserWindowConstructorOptions
}

export function quietWindow(env: NodeJS.ProcessEnv): QuietWindow {
  if (env.QUIET_WINDOW !== '1') return { quiet: false, activationPolicy: null, windowOptions: {} }
  return { quiet: true, activationPolicy: 'accessory', windowOptions: { show: false, opacity: 0 } }
}
