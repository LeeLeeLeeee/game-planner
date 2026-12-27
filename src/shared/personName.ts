import { gainPairs } from './gains'
import { josa } from './korean'
import { activePieces, changeLists, type PieceKind } from './pieces'
import type { Plan } from './plan'

const sentences = new Intl.Segmenter('ko', { granularity: 'sentence' })
const pairs = [['은', '는'], ['이', '가'], ['을', '를'], ['과', '와'], ['으로', '로'], ['아', '야'], ['이랑', '랑']]
const particles = [...pairs.flat(), '의', '도', '만', '에게', '에게서', '에게는', '한테', '한테서', '께', '께서', '처럼', '보다', '부터', '까지', '조차', '마저']

type Hit = { key: string; where: PieceKind | '소개' | '배경' | '첫 장면' | '관계'; before: string; after: string }

/** 원문 한 문장씩 고른다. 서랍, 인물 이름, 그림 경로와 연결 ID는 건드리지 않는다. */
export function nameChanges(plan: Plan, from: string, to: string, chosen = new Set<string>()) {
  const hits = new Map<string, Hit>()
  if (!from || !to || from === to) return { hits: [], next: plan }
  const literal = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const word = String.raw`[\p{L}\p{M}\p{N}_]`
  const pattern = new RegExp(`(?<!${word})${literal}(${particles.join('|')})?(?!${word})`, 'gu')
  const replace = (_: string, suffix = ''): string => {
    const pair = pairs.find((one) => one.includes(suffix))
    return pair ? josa(to, pair[0], pair[1]) : to + suffix
  }

  const pieces = activePieces(plan)
  const { idOf } = gainPairs(plan, pieces)
  const scan = <T extends object>(source: T, where: Hit['where'], id: string, fields: string[]): T => {
    const result = { ...source }
    for (const [field, value] of Object.entries(source)) {
      if (!fields.includes(field) || typeof value !== 'string' || !value.includes(from)) continue
      const text = Array.from(sentences.segment(value), ({ segment, index }) => {
        const after = segment.replace(pattern, replace)
        if (after === segment) return segment
        // 같은 것으로 연결한 성장과 아이템의 이름은 함께 고친다.
        const key = JSON.stringify([field === 'name' ? idOf(id) : id, field, index, segment])
        hits.set(key, { key, where, before: segment, after })
        return chosen.has(key) ? after : segment
      }).join('')
      if (text !== value) Object.assign(result, { [field]: text })
    }
    return result
  }

  const fields = ['line', 'title', 'text', 'why', 'want', 'can', 'act', 'gain', 'change', 'same', 'different', 'lose']
  const next = changeLists(plan, (kind, list) => list.map((piece) =>
    piece.out ? piece : scan(piece, kind, piece.id, kind === 'person' ? fields : [...fields, 'name'])))
  next.intro = scan(next.intro, '소개', 'intro', ['who', 'does', 'but', 'pillar', 'audience', 'unknown', 'test', 'tested'])
  next.story = scan(next.story, '배경', 'story', ['backdrop'])
  next.look = scan(next.look, '첫 장면', 'look', ['line'])
  next.links = plan.links.map((link) =>
    pieces.has(link.a) && pieces.has(link.b) ? scan(link, '관계', link.id, link.flow === 'both' ? ['note', 'reverseNote'] : ['note']) : link)
  return { hits: [...hits.values()], next }
}
