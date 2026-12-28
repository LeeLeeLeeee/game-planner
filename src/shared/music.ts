import type { Music, Plan } from './plan'

export function musicUnits({ unit, moreUnits }: Music): string[] {
  return [...new Set([...(unit ? [unit] : []), ...(moreUnits ?? [])])]
}

/** 옛 앱에 보일 첫 구간은 서랍 밖에서 고른다. 한 곳만 남으면 추가 필드도 없앤다. */
function withPlaces(song: Music, places: string[], plan: Plan): Music {
  const first = places.find((id) => plan.level.units.some((unit) => unit.id === id && !unit.out)) ?? places[0] ?? null
  const rest = places.filter((id) => id !== first)
  const next = { ...song, unit: first }
  if (rest.length) next.moreUnits = rest
  else delete next.moreUnits
  return next
}

/** 서랍에 넣은 구간과의 연결은 남기고, 완전히 지운 구간만 뺀다. */
export function updateMusicUnit(plan: Plan, id: string, discard = false): Plan {
  const music = plan.look.music.map((song) => {
    if (!discard && !song.moreUnits) return song
    const places = musicUnits(song)
    if (!places.includes(id)) return song
    return withPlaces(song, discard ? places.filter((one) => one !== id) : places, plan)
  })
  return { ...plan, look: { ...plan.look, music } }
}

/** 한 구간의 곡만 바꾼다. 한 곳에만 쓰는 곡을 끌 때는 예전처럼 옮긴다. */
export function setMusicAt(plan: Plan, song: string, unit: string, action: 'on' | 'off' | 'drop'): Plan {
  const music = plan.look.music.map((one) => {
    if (one.id !== song && action === 'off') return one
    const places = musicUnits(one)
    if (one.id !== song || action === 'off') {
      return places.includes(unit) ? withPlaces(one, places.filter((id) => id !== unit), plan) : one
    }
    if (places.includes(unit)) return one
    if (action === 'drop' && places.length === 1) return withPlaces(one, [unit], plan)
    return withPlaces(one, [...places, unit], plan)
  })
  return { ...plan, look: { ...plan.look, music } }
}
