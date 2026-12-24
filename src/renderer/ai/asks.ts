import type { PieceKind } from '../../shared/pieces'
import type { Plan, Shape } from '../../shared/plan'
import type { Screen } from '../plan/context'

// 임시 형식: p2/ai-core의 형식이 오면 그것으로 바꾼다.
export type AskTarget =
  | { do: 'add'; kind: PieceKind; setId?: string; after?: string | null; shape?: Shape }
  | { do: 'fill'; kind: PieceKind; id: string }
  | { do: 'intro' }
  | { do: 'pillar' }
export interface Candidate {
  texts: { field: string; label: string; text: string }[]
  basis: string
  cost: string
  links: string[]
}
export type AskAnswer = { status: 'ok'; candidates: Candidate[] } | { status: 'failed'; reason: string } | { status: 'stopped' }
export interface Asker {
  ask(request: { id: string; target: AskTarget; plan: Plan; seen: Candidate[] }): Promise<AskAnswer>
  stop(id: string): void
}

export const keyOf = (target: AskTarget): string => {
  if (target.do === 'add') return `add:${target.setId ?? target.kind}`
  return target.do === 'fill' ? `fill:${target.id}` : target.do
}

/** 한 자리에서 부른 후보. 다른 것을 골라도, 띠를 닫아도 그 자리에 남는다. */
export interface Ask {
  key: string
  target: AskTarget
  /** 부른 화면. 그 화면에서만 띠가 보인다. */
  screen: Screen
  /** 돌고 있는 부르기의 id와 시작한 때. */
  running: { id: string; since: number } | null
  /** 아직 고르지도 거절하지도 않은 후보. null이면 받은 적이 없다. */
  cards: Candidate[] | null
  /** 이 자리에서 이미 보인 것. 다른 셋을 부를 때 함께 보낸다. */
  seen: Candidate[]
  error: string | null
}

export interface AsksView {
  asks: ReadonlyMap<string, Ask>
  open: string | null
}

/** 부른 후보를 자리마다 들고 있는다. 기획 파일에는 고른 것만 들어간다. React를 모른다. */
export class Asks {
  private readonly asker: Asker
  private readonly plan: () => Plan
  private view: AsksView = { asks: new Map(), open: null }
  private readonly listeners = new Set<() => void>()

  constructor(asker: Asker, plan: () => Plan) {
    this.asker = asker
    this.plan = plan
  }

  getView = (): AsksView => this.view

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** 띠를 연다. 전에 받아 둔 것이 있으면 다시 부르지 않고 그것을 보인다. */
  open(target: AskTarget, screen: Screen): Ask {
    const key = keyOf(target)
    const old = this.view.asks.get(key)
    const ask: Ask = old ? { ...old, target, screen } : { key, target, screen, running: null, cards: null, seen: [], error: null }
    this.set({ asks: new Map(this.view.asks).set(key, ask), open: key })
    return ask
  }

  close = (): void => this.set({ open: null })

  /** 부른다. 보이던 후보는 새 답이 올 때까지 남겨, 멈추거나 실패하면 다시 보인다. */
  async start(key: string): Promise<void> {
    const ask = this.view.asks.get(key)
    if (!ask || ask.running) return
    const id = crypto.randomUUID()
    this.change(key, { running: { id, since: Date.now() }, error: null })
    const answer = await this.asker.ask({ id, target: ask.target, plan: this.plan(), seen: ask.seen })
      .catch((error: unknown): AskAnswer => ({ status: 'failed', reason: error instanceof Error ? error.message : String(error) }))
    // 멈춘 뒤에 온 답은 버린다.
    if (this.view.asks.get(key)?.running?.id !== id) return
    if (answer.status === 'ok') this.change(key, { running: null, cards: answer.candidates, seen: [...ask.seen, ...answer.candidates] })
    else this.change(key, { running: null, error: answer.status === 'failed' ? answer.reason : null })
  }

  stop(key: string): void {
    const running = this.view.asks.get(key)?.running
    if (!running) return
    this.change(key, { running: null })
    this.asker.stop(running.id)
  }

  /** 골랐거나 거절한 후보를 띠에서 뺀다. */
  take(key: string, card: Candidate): void {
    const cards = this.view.asks.get(key)?.cards
    if (cards) this.change(key, { cards: cards.filter((one) => one !== card) })
  }

  forget(key: string): void {
    this.stop(key)
    const asks = new Map(this.view.asks)
    asks.delete(key)
    this.set({ asks, open: this.view.open === key ? null : this.view.open })
  }

  /** 기획을 닫을 때 돌고 있는 것을 모두 멈춘다. */
  stopAll(): void {
    for (const key of this.view.asks.keys()) this.stop(key)
  }

  private change(key: string, values: Partial<Ask>): void {
    const old = this.view.asks.get(key)
    if (old) this.set({ asks: new Map(this.view.asks).set(key, { ...old, ...values }) })
  }

  private set(change: Partial<AsksView>): void {
    this.view = { ...this.view, ...change }
    for (const listener of this.listeners) listener()
  }
}
