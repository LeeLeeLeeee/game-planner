import type { PlanChanged, PlannerApi, PlanState, WriteResult } from '../../shared/api'
import type { Plan } from '../../shared/plan'

/** 열어 둔 기획 하나의 화면 상태. */
export interface SessionView {
  /** 화면에 보이는 기획. 저장을 기다리는 것까지 들어 있다. */
  plan: Plan
  undo: string | null
  redo: string | null
  saving: boolean
  /** 저장하지 못한 까닭. 고친 것은 화면에 남아 있다. */
  error: string | null
  /** 저장하지 않은 것이 있는데 밖에서 파일이 바뀌었다. 사람이 고를 때까지 쓰지 않는다. */
  conflict: PlanState | null
  /** 밖에서 바뀐 파일을 읽을 수 없는 까닭. */
  unreadable: string | null
}

type Files = Pick<PlannerApi, 'save' | 'undo' | 'redo'>
interface Job {
  plan: Plan
  label: string
  group?: string
}

/**
 * 고친 것을 바로 화면에 보이고 차례대로 하나씩 저장한다. 앞의 저장이 끝나야 다음 revision을 알 수 있어서 겹쳐 보내지 않는다.
 * React를 모르므로 단위 시험에서 그대로 돌린다.
 */
export class PlanSession {
  readonly folder: string
  private readonly files: Files
  private revision: string
  private view: SessionView
  private queue: Job[] = []
  private running: Promise<void> | null = null
  private readonly listeners = new Set<() => void>()

  constructor(state: PlanState, files: Files) {
    this.folder = state.folder
    this.files = files
    this.revision = state.revision
    this.view = { plan: state.plan, undo: state.undo, redo: state.redo, saving: false, error: null, conflict: null, unreadable: null }
  }

  getView = (): SessionView => this.view

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** 기획을 고친다. `change`가 받은 기획을 그대로 돌려주면 아무 일도 없다. */
  edit(change: (plan: Plan) => Plan, label: string, group?: string): void {
    const plan = change(this.view.plan)
    if (plan === this.view.plan) return
    const last = this.queue.at(-1)
    const waitingIndex = this.queue.length - 1
    // 맨 앞의 것은 이미 보내는 중일 수 있으므로 그 뒤에서 기다리는 것만 합친다.
    if (group && last?.group === group && (waitingIndex > 0 || !this.running)) this.queue[waitingIndex] = { plan, label, group }
    else this.queue.push({ plan, label, group })
    this.set({ plan })
    void this.flush()
  }

  /** 기다리는 저장을 모두 끝낸다. 충돌했거나 실패하면 멈춘다. */
  flush(): Promise<void> {
    if (this.running) return this.running
    if (!this.queue.length || this.view.conflict) return Promise.resolve()
    this.running = this.drain().finally(() => {
      this.running = null
      this.set({ saving: false })
    })
    return this.running
  }

  async undo(): Promise<void> {
    await this.step('undo')
  }

  async redo(): Promise<void> {
    await this.step('redo')
  }

  /** 밖에서 바뀐 것을 받는다. 저장하지 않은 것이 있으면 덮지 않고 사람에게 묻는다. */
  receive({ folder, result }: PlanChanged): void {
    if (folder !== this.folder) return
    if (!result.ok) {
      this.set({ unreadable: result.reason })
      return
    }
    if (result.state.revision === this.revision) {
      this.set({ unreadable: null })
      return
    }
    if (this.queue.length) {
      this.set({ conflict: result.state, unreadable: null })
      return
    }
    this.adopt(result.state)
  }

  /** 밖에서 바뀐 것을 쓰고, 저장하지 않은 내 것은 버린다. */
  takeTheirs(): void {
    if (!this.view.conflict) return
    this.queue = []
    this.adopt(this.view.conflict)
  }

  /** 내 것으로 덮는다. 밖에서 바뀐 것은 되돌리기에 남는다. */
  async keepMine(): Promise<void> {
    if (!this.view.conflict) return
    await this.running
    this.revision = this.view.conflict.revision
    // 기다리던 여럿은 이미 지금 화면에 모두 들어 있으므로 하나로 쓴다.
    this.queue = [{ plan: this.view.plan, label: '밖에서 바뀐 것을 내 것으로 덮음' }]
    this.set({ conflict: null })
    await this.flush()
  }

  private async drain(): Promise<void> {
    this.set({ saving: true, error: null })
    while (this.queue.length && !this.view.conflict) {
      const job = this.queue[0]
      const result = await this.ask(() => this.files.save({ folder: this.folder, revision: this.revision, ...job }))
      if (result.status === 'conflict') {
        this.set({ conflict: result.now })
        return
      }
      if (result.status === 'failed') {
        this.set({ error: result.reason })
        return
      }
      this.queue.shift()
      this.revision = result.state.revision
      this.set({ undo: result.state.undo, redo: result.state.redo })
    }
  }

  private async step(kind: 'undo' | 'redo'): Promise<void> {
    await this.flush()
    if (this.queue.length || this.view.conflict) return
    const result = await this.ask(() => this.files[kind](this.folder, this.revision))
    if (result.status === 'failed') {
      this.set({ error: result.reason })
      return
    }
    const state = result.status === 'ok' ? result.state : result.now
    // 답을 기다리는 사이에 고친 것이 있으면 덮지 않는다.
    if (this.queue.length) this.set({ conflict: state })
    else this.adopt(state)
  }

  private async ask(call: () => Promise<WriteResult>): Promise<WriteResult> {
    try {
      return await call()
    } catch (error) {
      return { status: 'failed', reason: error instanceof Error ? error.message : String(error) }
    }
  }

  private adopt(state: PlanState): void {
    this.revision = state.revision
    this.set({ plan: state.plan, undo: state.undo, redo: state.redo, conflict: null, error: null, unreadable: null })
  }

  private set(change: Partial<SessionView>): void {
    this.view = { ...this.view, ...change }
    for (const listener of this.listeners) listener()
  }
}
