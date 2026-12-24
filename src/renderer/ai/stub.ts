// 모습을 보려고 잠깐 쓰는 것. p2/ai-core를 받으면 지운다.
import { addPiece, addUnit } from '../../shared/edit'
import { addLink } from '../../shared/links'
import { updatePiece } from '../../shared/pieces'
import type { Plan } from '../../shared/plan'
import type { Asker, AskTarget, Candidate } from './asks'
import type { CardText } from './CandidateCard'

export const isTooEmpty = ({ intro }: Plan): boolean => !intro.who && !intro.does && !intro.but

const SAMPLES: [string, string, string, string][] = [
  ['이름표 뗀 도시락통', '바닥의 이름표를 먼저 주워 붙이고 얌전해져, 주우러 간 내가 한 장을 잃는다.', '세계의 규칙 「이름표가 붙으면 다시 얌전해진다」', '떼가 이름표를 줍는 움직임을 새로 만든다'],
  ['물 먹은 목도리', '쌓인 물건들을 한 줄로 묶어, 돌던 길이 막히기 전에 치우러 가게 한다.', '규칙 「바닥에 쌓인 물건」, 기둥 「서 있으면 쌓인다」', '쌓인 물건을 잇는 처리와 막힘 방지가 필요하다'],
  ['벨 울리는 휴대폰', '멀리서 벨을 울려 떼를 부르니, 돌던 길을 벗어나 먼저 끄러 간다.', '구간 「전광판이 꺼진다」의 소리로 방향 알기', '방향이 들리는 벨과 소리 끈 사람용 표시가 든다']
]
const stopped = new Set<string>()
export const stubAsker: Asker = {
  ask: async ({ id }) => {
    await new Promise((done) => setTimeout(done, 1500))
    if (stopped.has(id)) return { status: 'stopped' }
    return { status: 'ok', candidates: SAMPLES.map(([name, line, basis, cost]) => ({ texts: [{ field: 'name', label: '이름', text: name }, { field: 'line', label: '한 줄', text: line }], basis, cost, links: [] })) }
  },
  stop: (id) => stopped.add(id)
}

export function putCandidate(plan: Plan, target: AskTarget, card: Candidate, texts: CardText[]): { plan: Plan; id: string | null } | null {
  const values = Object.fromEntries(texts.map((one) => [one.field, one.text]))
  if (target.do === 'intro' || target.do === 'pillar') return { plan: { ...plan, intro: { ...plan.intro, pillar: values.line } }, id: null }
  if (target.do === 'fill') return { plan: updatePiece(plan, target.kind, target.id, values), id: target.id }
  const made = target.kind === 'unit' ? addUnit(plan, target.shape ?? 'free', target.after ?? null, values) : addPiece(plan, target.kind, values, target.setId)
  return { plan: card.links.reduce((now, id) => addLink(now, made.id, id), made.plan), id: made.id }
}
