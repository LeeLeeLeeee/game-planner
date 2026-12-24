import type { FirstIdea, Genre, Plan, Shape } from './plan'

// 화면과 주 프로세스가 주고받는 모양. preload가 읽으므로 여기서는 형식만 가져온다(zod를 싣지 않는다).

export const IPC = {
  list: 'plans:list',
  create: 'plans:create',
  examples: 'plans:examples',
  createExample: 'plans:create-example',
  open: 'plans:open',
  save: 'plans:save',
  undo: 'plans:undo',
  redo: 'plans:redo',
  picture: 'plans:picture',
  changed: 'plans:changed'
} as const

/** 시작 화면의 기획 하나. 못 읽는 파일도 까닭과 함께 보인다. */
export type PlanListing =
  | {
      ok: true
      folder: string
      title: string
      genres: Genre[]
      shape: Shape
      /** 누가 무엇을 하는데. */
      line: string
      colors: [string, string]
      art: string
      /** 마지막으로 고친 때(ISO). */
      updatedAt: string
    }
  | { ok: false; folder: string; reason: string }

/** 디스크에 있는 기획의 지금 상태. */
export interface PlanState {
  /** 기획의 폴더 이름. 제목이 바뀌어도 그대로라 기획을 가리키는 데 쓴다. */
  folder: string
  plan: Plan
  /** 이 상태의 표. 저장, 되돌리기, 다시 하기에 그대로 넘긴다. */
  revision: string
  /** 되돌리거나 다시 할 일의 한 줄. 할 것이 없으면 null. */
  undo: string | null
  redo: string | null
}

export type OpenResult = { ok: true; state: PlanState } | { ok: false; reason: string }

/**
 * 저장, 되돌리기, 다시 하기의 답.
 * - `conflict`: 넘긴 revision 뒤에 파일이 밖에서 바뀌었다. 아무것도 쓰지 않았다. `now`는 지금 디스크의 상태.
 *   내 것으로 덮으려면 `now.revision`으로 다시 저장한다. 밖에서 바뀐 것은 되돌리기에 남아 있다.
 * - `failed`: 못 읽는 파일이거나 쓰지 못했다. 아무것도 바뀌지 않았다.
 */
export type WriteResult =
  | { status: 'ok'; state: PlanState }
  | { status: 'conflict'; now: PlanState }
  | { status: 'failed'; reason: string }

export interface NewPlan {
  first: FirstIdea
  /** 떠오른 것 한 줄. 비어도 된다. */
  text: string
  /** 비면 아직 안 정함. */
  genres: Genre[]
}

export interface SaveRequest {
  folder: string
  plan: Plan
  revision: string
  /** 바꾼 까닭 한 줄. 되돌리기 단추에 보인다. */
  label: string
  /** 이어지는 고치기(글 쓰는 중, 방향키로 올리는 중)의 이름. 바로 앞 저장과 같으면 되돌리기 한 번으로 묶는다. */
  group?: string
}

export interface ExampleListing {
  id: string
  title: string
  genres: Genre[]
  shape: Shape
  line: string
  colors: [string, string]
  art: string
}

/** 밖에서 바뀜(AI 에이전트가 고침). 앱이 스스로 저장한 것은 알리지 않는다. 폴더가 생기거나 없어져도 온다. */
export interface PlanChanged {
  folder: string
  result: OpenResult
}

export interface PlannerApi {
  list(): Promise<PlanListing[]>
  create(input: NewPlan): Promise<OpenResult>
  examples(): Promise<ExampleListing[]>
  /** 보기 게임의 사본을 새 기획으로 만든다. 여러 번 열면 사본도 여럿이다. */
  createExample(id: string): Promise<OpenResult>
  open(folder: string): Promise<OpenResult>
  save(request: SaveRequest): Promise<WriteResult>
  undo(folder: string, revision: string): Promise<WriteResult>
  redo(folder: string, revision: string): Promise<WriteResult>
  /** 기획 폴더 안 그림의 data URL. 없으면 null. */
  picture(folder: string, path: string): Promise<string | null>
  /** 돌려받은 함수를 부르면 그만 듣는다. */
  onChanged(listener: (change: PlanChanged) => void): () => void
}

declare global {
  interface Window {
    planner: PlannerApi
  }
}
