import type { IdeaProblem, IdeaRequest, IdeaResult } from '../shared/api'
import { readIdeas } from '../shared/ideaAnswer'
import { ideaPrompt } from '../shared/ideaPrompt'
import { askClaude } from './askClaude'

const REASONS: Record<IdeaProblem, string> = {
  missing: 'Claude Code를 찾지 못했습니다. 설치한 뒤 다시 시도해 주세요.',
  login: 'Claude에 로그인되어 있지 않습니다. 터미널에서 claude를 열어 로그인한 뒤 다시 시도해 주세요.',
  limit: 'Claude 구독 사용 한도에 도달했습니다. 한도가 초기화된 뒤 다시 시도해 주세요.',
  timeout: '90초 동안 응답이 없어 중지했습니다. 다시 시도해 주세요.',
  network: 'Claude에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  answer: '쓸 만한 후보를 받지 못했습니다. 다시 시도하면 다른 답이 나올 수 있습니다.',
  other: 'Claude가 응답하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
}
const failed = (problem: IdeaProblem): IdeaResult => ({ status: 'failed', problem, reason: REASONS[problem] })

/** 돌고 있는 후보 부르기들. */
export class IdeaDesk {
  private readonly running = new Map<string, AbortController>()

  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  async ask({ id, plan, target, shown }: IdeaRequest): Promise<IdeaResult> {
    const prompt = ideaPrompt(plan, target, shown)
    if (!prompt.fields.length) return { status: 'failed', problem: 'other', reason: '후보를 넣을 항목이 기획에서 빠졌습니다.' }
    const controller = new AbortController()
    this.running.set(id, controller)
    try {
      const reply = await askClaude({ text: prompt.text, schema: prompt.schema, signal: controller.signal, env: this.env })
      if (reply.status === 'stopped') return reply
      if (reply.status === 'failed') return failed(reply.problem)
      const ideas = readIdeas(reply.answer, plan, target, prompt, shown)
      return ideas?.length ? { status: 'ok', ideas } : failed('answer')
    } catch (error) {
      console.error('AI 후보를 받다 난 오류:', error)
      return failed('other')
    } finally {
      this.running.delete(id)
    }
  }

  stop(id: string): void {
    this.running.get(id)?.abort()
  }

  stopAll(): void {
    for (const id of this.running.keys()) this.stop(id)
  }
}
