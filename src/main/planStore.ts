import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { extname, join, sep } from 'node:path'
import type { ExampleListing, NewPlan, OpenResult, PlanListing, PlanState, SaveRequest, WriteResult } from '../shared/api'
import { blankPlan } from '../shared/blank'
import { doneCount } from '../shared/make'
import { newId } from '../shared/id'
import { parsePlan, type Plan, type PlanParse } from '../shared/plan'
import { whyBrokenJson } from '../shared/unreadable'
import { folderName, hashOf, jsonBytes, writeFileAtomic } from './files'
import { moveTo, pushState, readHistory, stateBytes, type History } from './history'
import { reasonOf } from './problems'

const PLAN_FILE = 'plan.json'
const PICTURE_TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }
const GONE = '기획 파일이 없습니다.'

type Disk = { ok: true; bytes: Buffer; hash: string; plan: Plan } | { ok: false; hash: string | null; reason: string }

/**
 * 기획 폴더들. 기획 하나는 `<root>/<폴더>/plan.json`이고 폴더 이름은 만들 때 정해져 바뀌지 않는다.
 * 파일이 주인이다: 쓸 때마다 디스크의 지금 내용과 화면이 본 내용(revision)이 같은지 먼저 본다.
 */
export class PlanStore {
  /** 화면에 알려 준 파일의 표. 이것과 다르면 밖에서 바뀐 것이다. */
  private readonly known = new Map<string, string>()
  /** 폴더마다 이어지는 고치기의 이름. 앱을 끄면 끊긴다. */
  private readonly groups = new Map<string, string>()

  constructor(private readonly root: string, private readonly examplesDir: string) {
    mkdirSync(root, { recursive: true })
    for (const folder of this.folders()) this.known.set(folder, hashOf(readFileSync(this.file(folder))))
  }

  list(): PlanListing[] {
    const listed = this.folders().map((folder): PlanListing & { at: number } => {
      const disk = this.read(folder)
      if (!disk.ok) return { ok: false, folder, reason: disk.reason, at: 0 }
      const at = statSync(this.file(folder)).mtimeMs
      return { ok: true, folder, ...summary(disk.plan), updatedAt: new Date(at).toISOString(), at }
    })
    return listed.sort((a, b) => b.at - a.at).map(({ at: _at, ...listing }) => listing)
  }

  create(input: NewPlan): OpenResult {
    const plan = blankPlan(input, new Date())
    const folder = this.makeFolder(input.text)
    return this.start(folder, plan)
  }

  examples(): ExampleListing[] {
    return readdirSync(this.examplesDir).filter((id) => existsSync(join(this.examplesDir, id, PLAN_FILE))).map((id) => ({ id, ...summary(this.examplePlan(id)) }))
  }

  createExample(id: string): OpenResult {
    if (!this.examples().some((one) => one.id === id)) return { ok: false, reason: '예시 게임을 찾지 못했습니다.' }
    const plan = this.examplePlan(id)
    const folder = this.makeFolder(plan.title)
    const pictures = join(this.examplesDir, id, 'pictures')
    if (existsSync(pictures)) cpSync(pictures, join(this.root, folder, 'pictures'), { recursive: true })
    return this.start(folder, { ...plan, id: newId('plan'), createdAt: new Date().toISOString() })
  }

  open(folder: string): OpenResult {
    const disk = this.read(folder)
    if (disk.hash !== null) this.known.set(folder, disk.hash)
    if (!disk.ok) return { ok: false, reason: disk.reason }
    return { ok: true, state: stateOf(folder, disk, this.reconcile(folder, disk)) }
  }

  save({ folder, plan, revision, label, group }: SaveRequest): WriteResult {
    return this.write(folder, revision, (disk, history) => {
      const parsed = parsePlan(plan)
      if (!parsed.ok) throw new Error(parsed.reason)
      for (const amount of parsed.plan.make.amounts) {
        if (amount.doneIds) amount.done = doneCount(parsed.plan, amount)
      }
      const bytes = jsonBytes(parsed.plan)
      if (hashOf(bytes) === disk.hash) return null
      const isSameEdit = group !== undefined && this.groups.get(folder) === group && history.at === history.states.length - 1
      const next = pushState(join(this.root, folder), history, bytes, label, isSameEdit)
      if (group === undefined) this.groups.delete(folder)
      else this.groups.set(folder, group)
      return { bytes, plan: parsed.plan, history: next }
    })
  }

  undo(folder: string, revision: string): WriteResult {
    return this.step(folder, revision, -1)
  }

  redo(folder: string, revision: string): WriteResult {
    return this.step(folder, revision, 1)
  }

  private step(folder: string, revision: string, by: 1 | -1): WriteResult {
    return this.write(folder, revision, (_disk, history) => {
      const at = history.at + by
      if (at < 0 || at >= history.states.length) return null
      const bytes = stateBytes(join(this.root, folder), history, at)
      const parsed = parseBytes(bytes)
      if (!parsed.ok) throw new Error(parsed.reason)
      this.groups.delete(folder)
      return { bytes, plan: parsed.plan, history: moveTo(join(this.root, folder), history, at) }
    })
  }

  /** 디스크가 화면이 본 그대로일 때만 `change`가 만든 내용을 쓴다. null이면 바꿀 것이 없다는 뜻이다. */
  private write(
    folder: string,
    revision: string,
    change: (disk: Extract<Disk, { ok: true }>, history: History) => { bytes: Buffer; plan: Plan; history: History } | null
  ): WriteResult {
    try {
      const disk = this.read(folder)
      if (!disk.ok) return { status: 'failed', reason: disk.reason }
      const history = this.reconcile(folder, disk)
      if (disk.hash !== revision) {
        this.known.set(folder, disk.hash)
        return { status: 'conflict', now: stateOf(folder, disk, history) }
      }
      const next = change(disk, history)
      if (!next) return { status: 'ok', state: stateOf(folder, disk, history) }
      // 기록을 먼저 쓴다. 그 사이에 멈추면 reconcile이 기록의 자리를 파일에 맞춘다.
      writeFileAtomic(this.file(folder), next.bytes)
      const hash = hashOf(next.bytes)
      this.known.set(folder, hash)
      return { status: 'ok', state: stateOf(folder, { hash, plan: next.plan }, next.history) }
    } catch (error) {
      return { status: 'failed', reason: reasonOf(error) }
    }
  }

  picture(folder: string, path: string): string | null {
    const type = PICTURE_TYPES[extname(path).toLowerCase()]
    if (!type) return null
    try {
      const base = realpathSync(this.folder(folder))
      const file = realpathSync(join(base, path))
      if (!file.startsWith(base + sep)) return null
      return `data:${type};base64,${readFileSync(file).toString('base64')}`
    } catch {
      return null
    }
  }

  /** 화면이 아는 것과 달라진 기획들. 앱이 스스로 쓴 것은 나오지 않는다. */
  changes(): { folder: string; result: OpenResult }[] {
    const now = new Set(this.folders())
    const gone = [...this.known.keys()].filter((folder) => !now.has(folder))
    for (const folder of gone) this.known.delete(folder)
    const changed = [...now].filter((folder) => hashOf(readFileSync(this.file(folder))) !== this.known.get(folder))
    return [
      ...gone.map((folder) => ({ folder, result: { ok: false as const, reason: GONE } })),
      ...changed.map((folder) => ({ folder, result: this.open(folder) }))
    ]
  }

  private folders(): string[] {
    return readdirSync(this.root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && isFolderName(entry.name) && existsSync(this.file(entry.name)))
      .map((entry) => entry.name)
  }

  private folder(folder: string): string {
    if (!isFolderName(folder)) throw new Error('올바른 기획 폴더 이름이 아닙니다.')
    return join(this.root, folder)
  }

  private file(folder: string): string {
    return join(this.folder(folder), PLAN_FILE)
  }

  private read(folder: string): Disk {
    let bytes: Buffer
    try {
      bytes = readFileSync(this.file(folder))
    } catch (error) {
      const isGone = error instanceof Error && 'code' in error && error.code === 'ENOENT'
      return { ok: false, hash: null, reason: isGone ? GONE : `기획 파일을 읽지 못했습니다. ${reasonOf(error)}` }
    }
    const hash = hashOf(bytes)
    const parsed = parseBytes(bytes)
    return parsed.ok ? { ok: true, bytes, hash, plan: parsed.plan } : { ok: false, hash, reason: parsed.reason }
  }

  /** 되돌리기 기록을 지금 파일에 맞춘다. 밖에서 고친 것은 한 번의 고치기로 쌓는다. */
  private reconcile(folder: string, disk: Extract<Disk, { ok: true }>): History {
    const planFolder = join(this.root, folder)
    const history = readHistory(planFolder)
    if (!history) return pushState(planFolder, null, disk.bytes, '')
    if (history.states[history.at].hash === disk.hash) return history
    this.groups.delete(folder)
    const beside = [history.at - 1, history.at + 1].find((at) => history.states[at]?.hash === disk.hash)
    if (beside !== undefined) return moveTo(planFolder, history, beside)
    return pushState(planFolder, history, disk.bytes, '외부에서 수정')
  }

  private start(folder: string, plan: Plan): OpenResult {
    try {
      writeFileAtomic(this.file(folder), jsonBytes(plan))
      return this.open(folder)
    } catch (error) {
      rmSync(this.folder(folder), { recursive: true, force: true })
      return { ok: false, reason: `기획을 만들지 못했습니다. ${reasonOf(error)}` }
    }
  }

  /** 적은 말에서 폴더 이름을 짓는다. 이미 있으면 번호를 붙인다. */
  private makeFolder(text: string): string {
    const base = folderName(text, '기획')
    for (let i = 1; ; i++) {
      const folder = i === 1 ? base : `${base}-${i}`
      if (existsSync(join(this.root, folder))) continue
      mkdirSync(join(this.root, folder))
      return folder
    }
  }

  private examplePlan(id: string): Plan {
    const parsed = parseBytes(readFileSync(join(this.examplesDir, id, PLAN_FILE)))
    if (!parsed.ok) throw new Error(`예시 게임 「${id}」: ${parsed.reason}`)
    return parsed.plan
  }
}

const isFolderName = (name: string): boolean => name !== '' && !name.startsWith('.') && !/[/\\]/.test(name)

function parseBytes(bytes: Buffer): PlanParse {
  let json: unknown
  try {
    json = JSON.parse(bytes.toString('utf8'))
  } catch (error) {
    return { ok: false, reason: whyBrokenJson(error) }
  }
  const parsed = parsePlan(json)
  if (!parsed.ok) return parsed
  // 옛 앱은 도구별 표시를 모르고 완료 수만 고친다. 마지막에 저장한 수를 따른다.
  for (const amount of parsed.plan.make.amounts) {
    if (!amount.doneIds || amount.done === doneCount(parsed.plan, amount)) continue
    delete amount.doneIds
    delete amount.doneUnnamed
  }
  return parsed
}

function stateOf(folder: string, { hash, plan }: { hash: string; plan: Plan }, { at, states }: History): PlanState {
  return { folder, plan, revision: hash, undo: at > 0 ? states[at].label : null, redo: states[at + 1]?.label ?? null }
}

function summary({ title, genres, level, intro, look }: Plan): Omit<ExampleListing, 'id'> {
  return { title, genres, shape: level.shapes[0], line: [intro.who, intro.does, intro.but].filter(Boolean).join(' '), colors: look.colors, art: look.art }
}
