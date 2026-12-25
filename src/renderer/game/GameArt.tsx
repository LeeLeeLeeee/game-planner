import { useEffect, useState, type ReactNode } from 'react'
import type { GamePicture } from '../../shared/game'
import type { Made } from '../../shared/match'
import { useGame, useMade } from './context'

const loaded = new Map<string, Promise<string | null>>()

/** 게임이나 aixel에 있는 진짜 그림. 읽을 수 없으면 `fallback`을 보인다. */
export function GameArt({ picture, height, className = '', fallback = null }: { picture: GamePicture; height?: number; className?: string; fallback?: ReactNode }) {
  const { link } = useGame()
  const [shown, setShown] = useState<{ key: string; url: string | null } | null>(null)
  const key = link ? JSON.stringify([link.folder, link.library, picture]) : ''

  useEffect(() => {
    if (!link) return
    let live = true
    const asked = loaded.get(key) ?? window.planner.gamePicture(link, picture).catch(() => null)
    loaded.set(key, asked)
    void asked.then((url) => {
      if (live) setShown({ key, url })
    })
    return () => {
      live = false
    }
    // key에 link와 picture가 모두 들어 있다.
  }, [key])

  // 그림이 바뀌면 새것이 올 때까지 앞의 그림을 둔다. 게임이 고쳐질 때마다 깜박이지 않는다.
  if (!shown) return <span className="picture-space" style={{ height }} />
  if (!shown.url) return fallback
  return <img className={`picture ${className}`} src={shown.url} alt="" draggable={false} style={{ height }} />
}

export const madeLabel = (made: Made): string => {
  if (made.state === 'none') return '제작 전'
  if (made.state === 'noArt') return '그림 없이 씀'
  if (made.state === 'inGame') return '게임에 있음'
  return made.room ? 'Workbench에서 만드는 중' : 'aixel에서 만드는 중'
}

/** 조각이 만들어졌으면 그 표시. `dot`은 이름표가 들어갈 자리가 없는 곳에 쓴다. */
export function MadeTag({ id, dot = false }: { id: string; dot?: boolean }) {
  const made = useMade(id)
  if (made?.state !== 'making' && made?.state !== 'inGame') return null
  const label = madeLabel(made)
  if (dot) return <i className={`made-dot ${made.state}`} role="img" aria-label={label} title={label} />
  return <small className={`made-tag ${made.state}`}>{label}</small>
}
