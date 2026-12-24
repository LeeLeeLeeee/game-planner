import { useEffect, useState } from 'react'
import type { GamePicture } from '../../shared/game'
import { useGame } from '../game/context'

/** 읽은 그림과, 빈 곳을 뺀 그려진 자리(그림의 픽셀). */
export interface Art { url: string; width: number; height: number; left: number; top: number; right: number; bottom: number }

/** 게임의 그림을 읽고 그려진 자리를 잰다. 없거나 못 읽으면 null. */
export function useGameArt(picture: GamePicture | null): Art | null {
  const { link } = useGame()
  const [art, setArt] = useState<{ key: string; art: Art | null } | null>(null)
  const key = link && picture ? JSON.stringify([link.folder, link.library, picture]) : ''
  useEffect(() => {
    if (!link || !picture) return
    let live = true
    void window.planner.gamePicture(link, picture).then((url) => (url ? measure(url) : null)).catch(() => null).then((found) => {
      if (live) setArt({ key, art: found })
    })
    return () => {
      live = false
    }
    // key에 link와 picture가 모두 들어 있다.
  }, [key])
  return art && key ? art.art : null
}

async function measure(url: string): Promise<Art | null> {
  const image = new Image()
  image.src = url
  await image.decode()
  const { naturalWidth: width, naturalHeight: height } = image
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, width, height)
  let [left, top, right, bottom] = [width, height, 0, 0]
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue
    const x = ((i - 3) / 4) % width
    const y = Math.floor((i - 3) / 4 / width)
    left = Math.min(left, x)
    right = Math.max(right, x + 1)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y + 1)
  }
  return bottom ? { url, width, height, left, top, right, bottom } : null
}
