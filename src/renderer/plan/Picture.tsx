import { useEffect, useState } from 'react'
import { usePlan } from './context'

const loaded = new Map<string, Promise<string | null>>()

/** 기획 폴더 안의 그림. 읽을 수 없으면 아무것도 보이지 않는다. */
export function Picture({ path, height, className = '' }: { path: string; height?: number; className?: string }) {
  const { folder } = usePlan()
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    const key = `${folder}/${path}`
    const asked = loaded.get(key) ?? window.planner.picture(folder, path).catch(() => null)
    loaded.set(key, asked)
    void asked.then((found) => {
      if (live) setUrl(found)
    })
    return () => {
      live = false
    }
  }, [folder, path])

  if (!url) return <span className="picture-space" style={{ height }} />
  return <img className={`picture ${className}`} src={url} alt="" draggable={false} style={{ height }} />
}
