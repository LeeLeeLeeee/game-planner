import type { NewPlan } from './api'
import { genreInfo } from './genres'
import { DAYS_EACH, genreAxes } from './grid'
import { newId } from './id'
import { PLAN_FORMAT, planSchema, type Genre, type ItemSet, type Plan } from './plan'
import { fillShapes, SEASONS_OF_YEAR } from './shapes'

export const LOOP_TAGS = ['몇 초', '한 판', '며칠']
export const FIRST_KEY = '방향키'
export const START_DAYS = { people: 5, units: 2, manual: 0.5 }

/** 떠올린 것 하나와 장르만 든 새 기획. */
export function blankPlan({ first, text, genres }: NewPlan, now: Date): Plan {
  const info = genreInfo(genres[0])
  const idea = text.trim()
  const loops = LOOP_TAGS.map((tag) => ({ id: newId('loop'), tag, act: '' }))
  const items = startingSet('item', genres[0], info.words.item)
  const foes = startingSet('foe', genres[0], info.words.foe)
  const amount = (name: string, daysEach: number, counts: string | null = null): object => ({ id: newId('amount'), name, daysEach, counts, count: counts ? null : 0 })
  const isWritten = { story: first === 'story' && idea, people: first === 'person' && idea }
  const plan = planSchema.parse({
    format: PLAN_FORMAT,
    id: newId('plan'),
    createdAt: now.toISOString(),
    genres,
    first: { kind: first, text: idea },
    words: { ...info.words },
    tensionWords: info.tensionWords,
    folded: info.folded.filter((area) => !(area === 'story' && isWritten.story) && !(area === 'people' && isWritten.people)),
    intro: {
      center: info.center,
      loops,
      does: first === 'play' ? idea : '',
      who: first === 'person' ? idea : '',
      similar: first === 'similar' && idea ? [{ id: newId('similar'), name: idea }] : []
    },
    world: { laws: first === 'world' && idea ? [{ id: newId('law'), text: idea }] : [] },
    story: {
      scenes: isWritten.story ? [{ id: newId('scene'), kind: 'peak', title: idea }] : [],
      people: isWritten.people ? [{ id: newId('person'), name: idea, icon: 'person', color: '#eb8058', x: 30, y: 45 }] : []
    },
    sets: [items, foes],
    level: { shapes: [info.shape] },
    look: { line: first === 'picture' ? idea : '', actions: [{ id: newId('action'), name: '', key: FIRST_KEY }] },
    make: {
      amounts: [
        amount('주인공', START_DAYS.people, 'people'), amount(info.words.foe, DAYS_EACH.foe, foes.id), amount(info.words.item, DAYS_EACH.item, items.id),
        amount(info.words.unit, START_DAYS.units, 'units'), amount('배경과 소품', START_DAYS.manual), amount('소리', START_DAYS.manual)
      ]
    }
  })
  return fillShapes(plan, [], SEASONS_OF_YEAR)
}

function startingSet(role: ItemSet['role'], genre: Genre | undefined, name: string): Pick<ItemSet, 'id' | 'name' | 'role' | 'axes' | 'x' | 'y'> {
  return { id: newId('set'), name, role, ...genreAxes(genre, role) }
}
