import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parsePlan, type Plan } from '../../src/shared/plan'

export const EXAMPLES = ['hunt', 'rpg', 'shop', 'lantern'] as const
export const EXAMPLES_DIR = join(import.meta.dirname, '../../resources/examples')

/** 보기 게임 하나. 시험마다 새로 읽는다. */
export function example(id: (typeof EXAMPLES)[number]): Plan {
  const result = parsePlan(JSON.parse(readFileSync(join(EXAMPLES_DIR, id, 'plan.json'), 'utf8')))
  if (!result.ok) throw new Error(`${id}: ${result.reason}`)
  return result.plan
}
