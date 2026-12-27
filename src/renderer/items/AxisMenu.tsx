import { addAxis, chooseAxis, gridAxes, removeAxis, renameAxis, type Side } from '../../shared/grid'
import { GENRE_AXES, type AxisIdea } from '../../shared/genres'
import type { ItemSet } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { EditableText } from '../ui/EditableText'
import { Popover } from '../ui/Popover'

/** 어느 게임에나 쓸 만한 기준. 그 장르의 기준 뒤에 권한다. 칸의 이름은 더한 뒤에 고친다. */
const USUAL: Record<ItemSet['role'], AxisIdea[]> = {
  item: [['언제 쓰나', ['처음', '중간', '끝']], ['얼마나 자주 쓰나', ['늘', '가끔', '한 번만']], ['얼마나 귀한가', ['흔함', '가끔', '드묾']]],
  foe: [['언제 나오나', ['처음', '중간', '끝']], ['얼마나 까다로운가', ['쉬움', '보통', '어려움']], ['얼마나 자주 나오나', ['늘', '가끔', '한 번만']]]
}

/** 새 기준을 고른다. 누르면 바로 격자에 놓인다. */
export function AxisChoices({ set, side, onAdded }: { set: ItemSet; side?: Side; onAdded?: () => void }) {
  const { edit, plan } = usePlan()
  const [genre] = plan.genres
  const used = new Set(set.axes.map((axis) => axis.name))
  const ideas = [...(genre ? GENRE_AXES[genre][set.role] : []), ...USUAL[set.role]].filter(([name]) => !used.has(name))
  const put = (name: string, options: string[]): void => {
    edit((before) => addAxis(before, set.id, name, options, side).plan, `기준 ${name ? `「${name}」 ` : ''}추가`)
    onAdded?.()
  }
  return (
    <div className="chips">
      {ideas.map(([name, options]) => <button key={name} className="chip" title={options.join(', ')} onClick={() => put(name, options)}>{name}</button>)}
      <button className="chip" onClick={() => put('', ['적음', '중간', '많음'])}>직접 만들기</button>
    </div>
  )
}

/** 가로나 세로의 기준 이름과, 다른 기준으로 바꾸는 창. */
export function AxisMenu({ set, side }: { set: ItemSet; side: Side }) {
  const { edit, say } = usePlan()
  const axis = gridAxes(set)[side]
  const label = side === 'x' ? '가로' : '세로'
  const rename = (id: string, name: string): void => edit((before) => renameAxis(before, set.id, id, name), '기준 이름 고치기')
  const remove = (id: string, name: string): void => {
    edit((before) => removeAxis(before, set.id, id), `기준 「${name}」 빼기`)
    say('기준을 뺐습니다. 놓을 칸이 없어진 항목은 「미배치」로 옮겼습니다')
  }
  return (
    <span className="axis-menu">
      <small>{label}</small>
      {axis && <EditableText key={axis.id} className="axis-name" value={axis.name} placeholder="기준 이름" onCommit={(name) => rename(axis.id, name)} />}
      <Popover className="axis-pop" buttonClass="btn sm" title={`${label} 기준 고르기`} label={axis ? '바꾸기' : '기준 정하기'}>
        {(close) => (
          <>
            {set.axes.length > 0 && <h3>{label} 기준</h3>}
            {set.axes.map((one) => (
              <div key={one.id} className={`axis-row ${one === axis ? 'on' : ''}`}>
                <button aria-pressed={one === axis} onClick={() => { edit((before) => chooseAxis(before, set.id, side, one.id), `${label} 기준 바꾸기`); close() }}><b>{one.name || '이름 없는 기준'}</b><span>{one.options.map((option) => option.name).filter(Boolean).join(', ')}</span></button>
                <button className="cross" aria-label={`기준 「${one.name || '이름 없음'}」 빼기`} onClick={() => remove(one.id, one.name || '이름 없음')}>✕</button>
              </div>
            ))}
            <h3>새 기준</h3>
            <AxisChoices set={set} side={side} onAdded={close} />
          </>
        )}
      </Popover>
    </span>
  )
}
