import { describe, expect, it } from 'vitest'
import type { PlanState, SaveRequest, WriteResult } from '../../src/shared/api'
import { planSchema, type Plan } from '../../src/shared/plan'
import { PlanSession } from '../../src/renderer/plan/session'

const plan = (title: string): Plan => planSchema.parse({ format: 1, id: 'p', title })
const state = (title: string, revision: string): PlanState => ({ folder: 'f', plan: plan(title), revision, undo: null, redo: null })
const rename = (title: string) => (before: Plan): Plan => ({ ...before, title })

/** 저장 요청을 붙잡아 두고 시험이 정한 때에 답한다. */
function heldFiles() {
  const saves: { request: SaveRequest; answer: (result: WriteResult) => void }[] = []
  return {
    saves,
    files: {
      save: (request: SaveRequest) => new Promise<WriteResult>((answer) => saves.push({ request, answer })),
      undo: async (): Promise<WriteResult> => ({ status: 'ok', state: state('되돌림', 'r-undo') }),
      redo: async (): Promise<WriteResult> => ({ status: 'ok', state: state('다시', 'r-redo') })
    }
  }
}
const tick = () => new Promise((done) => setTimeout(done, 0))

describe('PlanSession', () => {
  it('바로 보이고, 앞의 저장이 끝난 revision으로 다음 것을 보낸다', async () => {
    const { saves, files } = heldFiles()
    const session = new PlanSession(state('처음', 'r0'), files)
    session.edit(rename('하나'), '이름')
    session.edit(rename('둘'), '이름')
    expect(session.getView().plan.title).toBe('둘')
    expect(saves).toHaveLength(1)
    saves[0].answer({ status: 'ok', state: state('하나', 'r1') })
    await tick()
    expect(saves[1].request).toMatchObject({ revision: 'r1', plan: { title: '둘' } })
    saves[1].answer({ status: 'ok', state: state('둘', 'r2') })
    await tick()
    expect(session.getView()).toMatchObject({ plan: { title: '둘' }, saving: false })
  })

  it('보내는 중인 것은 두고 기다리는 같은 group만 합친다', async () => {
    const { saves, files } = heldFiles()
    const session = new PlanSession(state('처음', 'r0'), files)
    for (const title of ['가', '나', '다']) session.edit(rename(title), '긴장', 'tension')
    saves[0].answer({ status: 'ok', state: state('가', 'r1') })
    await tick()
    saves[1].answer({ status: 'ok', state: state('다', 'r2') })
    await tick()
    expect(saves.map((save) => save.request.plan.title)).toEqual(['가', '다'])
  })

  it('저장하지 않은 것이 없으면 밖에서 바뀐 것을 받는다', () => {
    const session = new PlanSession(state('처음', 'r0'), heldFiles().files)
    session.receive({ folder: 'f', result: { ok: true, state: state('밖', 'r9') } })
    expect(session.getView()).toMatchObject({ plan: { title: '밖' }, conflict: null })
  })

  it('저장하지 않은 것이 있으면 덮지 않고, 내 것으로 덮으면 밖의 revision으로 쓴다', async () => {
    const { saves, files } = heldFiles()
    const session = new PlanSession(state('처음', 'r0'), files)
    session.edit(rename('내 것'), '이름')
    saves[0].answer({ status: 'conflict', now: state('밖', 'r9') })
    await tick()
    expect(session.getView()).toMatchObject({ plan: { title: '내 것' }, conflict: { plan: { title: '밖' } } })
    void session.keepMine()
    await tick()
    expect(saves[1].request).toMatchObject({ revision: 'r9', plan: { title: '내 것' } })
  })

  it('저장에 실패하면 고친 것을 남기고 다시 보낼 수 있다', async () => {
    const { saves, files } = heldFiles()
    const session = new PlanSession(state('처음', 'r0'), files)
    session.edit(rename('내 것'), '이름')
    saves[0].answer({ status: 'failed', reason: '자리가 없음' })
    await tick()
    expect(session.getView()).toMatchObject({ plan: { title: '내 것' }, error: '자리가 없음' })
    void session.flush()
    expect(saves).toHaveLength(2)
  })

  it('되돌리기는 기다리던 저장을 끝낸 뒤에 한다', async () => {
    const { saves, files } = heldFiles()
    const session = new PlanSession(state('처음', 'r0'), files)
    session.edit(rename('하나'), '이름')
    const undone = session.undo()
    expect(session.getView().plan.title).toBe('하나')
    saves[0].answer({ status: 'ok', state: state('하나', 'r1') })
    await undone
    expect(session.getView().plan.title).toBe('되돌림')
  })
})
