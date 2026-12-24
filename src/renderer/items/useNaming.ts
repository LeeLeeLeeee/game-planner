import { useState } from 'react'

/** 막 더한 기준, 칸, 목록의 이름을 바로 적게 한다. 조각이 아니라서 plan의 focus를 쓰지 않는다. */
export function useNaming(): { start: (id: string) => void; tokenOf: (id: string) => number } {
  const [naming, setNaming] = useState({ id: '', token: 0 })
  return {
    start: (id) => setNaming((before) => ({ id, token: before.token + 1 })),
    tokenOf: (id) => (naming.id === id ? naming.token : 0)
  }
}
