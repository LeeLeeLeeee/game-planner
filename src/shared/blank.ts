import type { NewPlan } from './api'
import { genreInfo } from './genres'
import { newId } from './id'
import { PLAN_FORMAT, planSchema, type ItemSet, type Plan } from './plan'
import { fillShapes, SEASONS_OF_YEAR } from './shapes'

/** 떠올린 것 하나와 장르만 든 새 기획. */
export function blankPlan({ first, text, genres }: NewPlan, now: Date): Plan {
  const info = genreInfo(genres[0])
  const idea = text.trim()
  const loops = [['몇 초', first === 'play' ? idea : ''], ['한 판', ''], ['며칠', '']].map(([tag, act]) => ({ id: newId('loop'), tag, act }))
  const items = startingSet('item', info.words.item, [['닿는 거리', ['바로 옆', '몇 걸음', '멀리']], ['언제 좋나', ['처음', '중간', '끝']]])
  const foes = startingSet('foe', info.words.foe, [['어떻게 다가오나', ['곧장', '돌아서', '기다림']], ['얼마나 버거운가', ['가볍게', '반쯤', '겨우']]])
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
    look: { line: first === 'picture' ? idea : '', actions: [{ id: newId('action'), name: first === 'play' ? idea : '', key: '방향키' }] },
    make: {
      amounts: [
        amount('주인공', 5, 'people'), amount(info.words.foe, 3, foes.id), amount(info.words.item, 1, items.id),
        amount(info.words.unit, 2, 'units'), amount('배경과 소품', 0.5), amount('소리', 0.5)
      ]
    }
  })
  return fillShapes(plan, [], SEASONS_OF_YEAR)
}

function startingSet(role: ItemSet['role'], name: string, axes: [string, string[]][]): Pick<ItemSet, 'id' | 'name' | 'role' | 'axes' | 'x' | 'y'> {
  const made = axes.map(([axis, options]) => ({ id: newId('axis'), name: axis, options: options.map((option) => ({ id: newId('option'), name: option })) }))
  return { id: newId('set'), name, role, axes: made, x: made[0].id, y: made[1].id }
}
