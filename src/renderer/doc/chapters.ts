import { active, type PieceKind, type PieceRef } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import { SCREENS } from '../../shared/screens'

/** 문서의 장. 장마다 같은 이름의 도구가 있다. */
export const CHAPTERS = ['intro', 'world', 'story', 'rules', 'items', 'level', 'look', 'amount'] as const satisfies readonly (typeof SCREENS)[number][]
export type Chapter = (typeof CHAPTERS)[number]

const refs = <K extends PieceKind>(kind: K, list: Extract<PieceRef, { kind: K }>['piece'][]): PieceRef[] =>
  // 종류와 목록은 부르는 곳에서 짝지어 넘기지만, 하나씩 묶으면 TypeScript가 그 짝을 잃는다.
  active(list as { out: boolean }[]).map((piece) => ({ kind, piece, set: null }) as unknown as PieceRef)

const isNamed = ({ kind, piece }: PieceRef): boolean => Boolean(kind === 'loop' ? piece.act : kind === 'scene' ? piece.title : kind === 'law' || kind === 'seed' ? piece.text : piece.name)

/** 장에 적힌 조각을 문서에 나오는 차례로. 목차의 소제목이 된다. */
export function chapterPieces(plan: Plan, chapter: Chapter): PieceRef[] {
  const { intro, world, story, rules, level, look, make } = plan
  const all = {
    intro: () => [...refs('loop', intro.loops), ...refs('similar', intro.similar)],
    world: () => [...refs('law', world.laws), ...refs('place', world.places), ...refs('side', world.sides), ...refs('past', world.past)],
    story: () => [...(plan.folded.includes('story') ? [] : [...refs('scene', story.scenes), ...refs('seed', story.seeds)]), ...refs('person', story.people)],
    rules: () => [...refs('system', rules.systems), ...refs('step', rules.steps)],
    items: () => plan.sets.flatMap((set) => refs(set.role, set.items)),
    level: () => [...refs('unit', level.units), ...refs('day', level.day)],
    look: () => [...refs('action', look.actions), ...refs('hud', look.hud), ...refs('music', look.music)],
    amount: () => refs('work', make.work)
  }[chapter]()
  return all.filter(isNamed)
}
