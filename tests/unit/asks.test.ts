import { describe, expect, it } from 'vitest'
import type { IdeaRequest, IdeaResult } from '../../src/shared/api'
import type { Idea, IdeaTarget } from '../../src/shared/ideas'
import { blankPlan } from '../../src/shared/blank'
import { Asks } from '../../src/renderer/ai/asks'

const law: IdeaTarget = { do: 'add', kind: 'law' }
const idea = (id: string): Idea => ({ id, parts: [{ field: 'text', label: '규칙', text: `규칙 ${id}` }], basis: '', uses: [], cost: '' })

function setUp() {
  const asked: { request: IdeaRequest; answer: (result: IdeaResult) => void }[] = []
  const stopped: string[] = []
  const plan = blankPlan({ first: 'play', text: '민다', genres: [] }, new Date())
  const asks = new Asks({
    askIdeas: (request) => new Promise((answer) => asked.push({ request, answer })),
    stopIdeas: async (id) => { stopped.push(id) }
  }, () => plan)
  return { asks, asked, stopped }
}

describe('후보 들고 있기', () => {
  it('다른 자리를 열어도 만들던 후보는 그 자리에 남는다', async () => {
    const { asks, asked } = setUp()
    const { key } = asks.open(law, 'board')
    const running = asks.start(key)
    asks.open({ do: 'pillar' }, 'board')
    asked[0].answer({ status: 'ok', ideas: [idea('a'), idea('b')] })
    await running
    expect(asks.getView().open).toBe('pillar')
    expect(asks.open(law, 'board').cards).toHaveLength(2)
    expect(asked).toHaveLength(1)
  })

  it('다른 셋을 부를 때 보인 것을 넘기고, 실패하면 보이던 후보가 남는다', async () => {
    const { asks, asked } = setUp()
    const { key } = asks.open(law, 'board')
    const first = asks.start(key)
    asked[0].answer({ status: 'ok', ideas: [idea('a'), idea('b')] })
    await first
    asks.take(key, 'a')
    const second = asks.start(key)
    expect(asked[1].request.shown).toEqual(['규칙 a', '규칙 b'])
    asked[1].answer({ status: 'failed', problem: 'limit', reason: '한도에 닿음' })
    await second
    expect(asks.getView().asks.get(key)).toMatchObject({ running: null, error: '한도에 닿음', cards: [{ id: 'b' }] })
  })

  it('멈춘 뒤에 온 답은 버리고, 한 자리에서 두 번 겹쳐 부르지 않는다', async () => {
    const { asks, asked, stopped } = setUp()
    const { key } = asks.open(law, 'board')
    const running = asks.start(key)
    void asks.start(key)
    expect(asked).toHaveLength(1)
    asks.stop(key)
    expect(stopped).toEqual([asked[0].request.id])
    asked[0].answer({ status: 'ok', ideas: [idea('a')] })
    await running
    expect(asks.getView().asks.get(key)).toMatchObject({ running: null, cards: null, error: null })
  })
})
