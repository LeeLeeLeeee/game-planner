import { addSet, removeEmptySet, renameSet, type Grid } from '../../shared/grid'
import { active } from '../../shared/pieces'
import type { ItemSet } from '../../shared/plan'
import { deckSummary } from '../../shared/planText'
import { AiButton } from '../ai/AiButton'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'
import { Popover } from '../ui/Popover'
import { AxisMenu } from './AxisMenu'

/** 어느 목록을 보나, 그 이름, 가로와 세로의 기준. */
export function SetHead({ set, grid }: { set: ItemSet; grid: Grid | null }) {
  const { plan, edit, add, select, setOpenSet } = usePlan()
  const empty = grid?.rows.flat().filter((cell) => !cell.items.length).length ?? 0
  const open = (id: string): void => {
    select(null)
    setOpenSet(id)
  }
  return (
    <header className="items-head" onClick={(event) => event.stopPropagation()}>
      <div className="segments" role="group" aria-label="목록">
        {plan.sets.map((one) => <button key={one.id} className={one === set ? 'on' : ''} aria-pressed={one === set} onClick={() => open(one.id)}><span>{one.name || '이름 없는 목록'}</span> {deckSummary(plan, one) || active(one.items).length}</button>)}
      </div>
      <AddSet label="+" current={set} />
      <span className="axis-menu"><small>이름</small><EditableText key={set.id} className="axis-name" value={set.name} placeholder="목록 이름" commitRetyped onCommit={(name) => edit((before) => renameSet(before, set.id, name), '목록 이름 고치기')} /></span>
      {grid && <><AxisMenu set={set} side="x" /><AxisMenu set={set} side="y" /></>}
      <span className="items-tools">
        {grid && <small className="spec">{empty ? `빈칸 ${empty}곳` : '빈칸 없음'}</small>}
        <button className="btn sm" onClick={() => add(set.role, set.id)}>추가</button>
        <AiButton target={{ do: 'add', kind: set.role, setId: set.id }} name={set.name || plan.words[set.role]} />
      </span>
    </header>
  )
}

const NEW_SETS: { role: ItemSet['role']; title: string; line: string }[] = [
  { role: 'item', title: '얻거나 고르는 것', line: '무기, 카드, 작물, 특성' },
  { role: 'foe', title: '마주치는 것', line: '적, 손님, 장치, 위협' }
]

/** 목록을 더한다. 이름을 적고 종류를 누른다. */
export function AddSet({ label, current }: { label: string; current?: ItemSet }) {
  const { edit, select, setOpenSet, plan } = usePlan()
  const make = (role: ItemSet['role'], typed: string, close: () => void): void => {
    let made = ''
    edit((before) => {
      const added = addSet(before, role, typed || before.words[role])
      made = added.id
      return added.plan
    }, '목록 추가')
    close()
    select(null)
    setOpenSet(made)
  }
  return (
    <Popover className="axis-pop" buttonClass={label === '+' ? 'plus' : 'btn pri'} title="목록 추가" label={label}>
      {(close) => (
        <form className="new-set" onSubmit={(event) => event.preventDefault()}>
          <h3>새 목록</h3>
          <input name="name" className="text-input" autoFocus aria-label="새 목록 이름" placeholder={`예: ${plan.words.item}`} onKeyDown={(event) => event.stopPropagation()} />
          {NEW_SETS.map(({ role, title, line }) => (
            <button key={role} type="button" className="axis-row" onClick={(event) => make(role, String(new FormData(event.currentTarget.form ?? undefined).get('name') ?? '').trim(), close)}><b>{title}</b><span>{line}</span></button>
          ))}
          {current && !current.items.length && plan.sets.length > 1 && <button type="button" className="text-button" onClick={() => { edit((before) => removeEmptySet(before, current.id), `빈 목록 「${current.name || '이름 없음'}」 지우기`); close() }}>비어 있는 「{current.name || '이름 없음'}」 목록 지우기</button>}
        </form>
      )}
    </Popover>
  )
}
