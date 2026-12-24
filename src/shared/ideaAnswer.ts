import { z } from 'zod'
import { newId } from './id'
import { IDEA_COUNT, keyOf, type IdeaPrompt } from './ideaPrompt'
import { ideaText, type Idea, type IdeaPart, type IdeaTarget } from './ideas'
import { allPieces, pieceName } from './pieces'
import type { Plan } from './plan'

const answerShape = z.object({ candidates: z.array(z.unknown()) })
const candidateShape = z.looseObject({ basis: z.string(), uses: z.array(z.number()).default([]), cost: z.string() })
const NAME_FIELDS = ['name', 'title']

/**
 * AI의 답에서 쓸 만한 후보만 남긴다. 빈 칸이 있거나, 목록에 없는 말을 골랐거나, 이미 있는 것, 거절한 것, 앞서 보인 것과 겹치면 뺀다.
 * 없는 조각의 번호는 버린다. 답의 모양이 아예 다르면 null.
 */
export function readIdeas(answer: unknown, plan: Plan, target: IdeaTarget, prompt: IdeaPrompt, shown: string[] = []): Idea[] | null {
  const parsed = answerShape.safeParse(answer)
  if (!parsed.success) return null
  const self = target.do === 'fill' ? target.piece : null
  const names = new Set(allPieces(plan).filter((ref) => ref.piece.id !== self).map((ref) => plain(pieceName(ref))))
  const used = new Set([...shown, ...plan.declined.map((one) => one.text), ...allPieces(plan).flatMap(({ piece }) => ('line' in piece ? [piece.line] : []))].map(plain))
  const ideas: Idea[] = []
  for (const candidate of parsed.data.candidates) {
    const idea = readOne(candidate, prompt, self)
    if (!idea) continue
    const main = idea.parts.filter((part) => !part.options)
    const isNamed = main.some((part) => NAME_FIELDS.includes(part.field) || part.field === 'text')
    const isTaken = (isNamed && names.has(plain(main[0].text))) || used.has(plain(ideaText(idea))) || main.some((part) => used.has(plain(part.text)))
    if (isTaken) continue
    ideas.push(idea)
    main.forEach((part) => used.add(plain(part.text)))
  }
  return ideas.slice(0, IDEA_COUNT)
}

function readOne(candidate: unknown, { fields, ids }: IdeaPrompt, self: string | null): Idea | null {
  const parsed = candidateShape.safeParse(candidate)
  if (!parsed.success) return null
  const parts: IdeaPart[] = []
  for (const [i, { field, label, values }] of fields.entries()) {
    const text = oneLine(parsed.data[keyOf(field, i)])
    if (!text || (values && !Object.hasOwn(values, text))) return null
    parts.push({ field, label, text, ...(values && { options: Object.keys(values) }) })
  }
  const uses = [...new Set(parsed.data.uses.flatMap((number) => ids.get(number) ?? []))].filter((id) => id !== self)
  return { id: newId('idea'), parts, basis: withoutNumbers(oneLine(parsed.data.basis)), uses, cost: withoutNumbers(oneLine(parsed.data.cost)) }
}

const oneLine = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
/** 말과 달리 번호는 화면에서 아무 뜻이 없다. */
const withoutNumbers = (text: string): string => text.replace(/\s*\[\d+\]\s*/g, ' ').trim()
/** 띄어쓰기와 문장 부호만 다른 것은 같은 것으로 본다. */
const plain = (text: string): string => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
