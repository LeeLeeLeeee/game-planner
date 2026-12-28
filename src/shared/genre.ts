import { genreInfo } from './genres'
import { regenreAxes } from './grid'
import { active } from './pieces'
import type { Genre, Plan } from './plan'
import { SEASONS_OF_YEAR, setShapes } from './shapes'

// 옛 파일에서 따로 지은 이름이 다음 장르의 기본 이름과 겹치면, 그다음 전환을 위해 표시한다.
function renameDefault<T extends { name: string; customName?: boolean }>(row: T, from: string, to: string): T {
  if (row.customName || from === to) return row
  if (row.name === from) return { ...row, name: to }
  return row.name === to ? { ...row, customName: true } : row
}

/**
 * 주된 장르를 바꾼다. 레벨의 모양, 부르는 이름, 접어 둔 영역이 바뀌고 적은 내용은 그대로다.
 * 전에 쓰던 장르로 돌아가면 그때의 모양과 이름을 되살린다. null은 「아직 모름」.
 */
export function changeGenre(plan: Plan, genre: Genre | null): Plan {
  const old = plan.genres[0] ?? null
  if (genre === old) return plan
  const info = genreInfo(genre)
  const genreMemory = {
    ...plan.genreMemory,
    [old ?? 'none']: {
      words: plan.words,
      setNames: Object.fromEntries(plan.sets.map((set) => [set.id, set.name])),
      folded: plan.folded,
      shapes: plan.level.shapes,
      tensionWords: plan.tensionWords,
      center: plan.intro.center
    }
  }
  const genres = genre ? [genre, ...plan.genres.filter((other) => other !== genre && other !== old)] : []
  const before = plan.genreMemory[genre ?? 'none']
  const previous = genreInfo(old).words
  const words = before?.words ?? { ...info.words }
  const changes = new Map([['units', { from: plan.words.unit, to: words.unit }]])
  const firstOf = { item: plan.sets.find((set) => set.role === 'item'), foe: plan.sets.find((set) => set.role === 'foe') }
  const sets = plan.sets.map((original) => {
    const set = regenreAxes(original, old, genre)
    const { role, id } = set
    if (set.customName || firstOf[role]?.id !== id) return set
    const from = previous[role]
    const to = before?.setNames[id] ?? words[role]
    changes.set(id, { from, to })
    return renameDefault(set, from, to)
  })
  const amounts = plan.make.amounts.map((row) => {
    const change = row.counts && changes.get(row.counts)
    return change ? renameDefault(row, change.from, change.to) : row
  })
  const base = { ...plan, genres, genreMemory, words, sets, make: { ...plan.make, amounts } }
  if (before) {
    const { folded, tensionWords, center } = before
    return setShapes({ ...base, folded, tensionWords, intro: { ...plan.intro, center } }, before.shapes)
  }
  const changed: Plan = {
    ...base,
    tensionWords: info.tensionWords,
    folded: foldedFor(plan, genre),
    intro: { ...plan.intro, center: info.center }
  }
  return setShapes(changed, [info.shape], SEASONS_OF_YEAR)
}

/** 장르가 접어 두는 영역. 이미 적은 것이 있는 영역은 접지 않는다. */
function foldedFor(plan: Plan, genre: Genre | null): Plan['folded'] {
  const written = { story: active(plan.story.scenes).length > 0, people: active(plan.story.people).length > 0 }
  return genreInfo(genre).folded.filter((area) => !(area === 'story' && written.story) && !(area === 'people' && written.people))
}

/** 다른 장르를 섞거나 뺀다. 이름과 모양은 바뀌지 않는다. 주된 장르에는 쓰지 않는다. */
export function toggleMixedGenre(plan: Plan, genre: Genre): Plan {
  if (plan.genres[0] === genre) return plan
  if (!plan.genres.length) return changeGenre(plan, genre)
  const genres = plan.genres.includes(genre) ? plan.genres.filter((other) => other !== genre) : [...plan.genres, genre]
  return { ...plan, genres }
}
