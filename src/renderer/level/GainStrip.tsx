import { useState } from 'react'
import { addPiece } from '../../shared/edit'
import { firstGains, activeUnits, reachable, reachableWith } from '../../shared/level'
import { active } from '../../shared/pieces'
import { usePlan } from '../plan/context'
import { ConfDot } from '../plan/parts'
import { useGainDrag } from './gainDrag'

/** 얻는 순서 줄. 하나를 누르면 그때까지 얻은 것으로 갈 수 있는 방만 밝아진다. */
export function GainStrip({ reached, onReach }: { reached: number | null; onReach: (count: number | null) => void }) {
  const { plan, edit } = usePlan()
  const { begin } = useGainDrag()
  const [naming, setNaming] = useState(false)
  const units = activeUnits(plan)
  const gainsOf = firstGains(plan)
  const abilities = active(plan.look.actions).filter((action) => action.ability)
  const have = (count: number): Set<string> => new Set(abilities.slice(0, count).map((action) => action.id))
  const count = (reached === null ? reachable(plan) : reachableWith(plan, have(reached))).size

  const make = (name: string): void => {
    setNaming(false)
    if (name.trim()) edit((before) => addPiece(before, 'action', { name: name.trim(), ability: true }).plan, '능력 추가')
  }
  const toggle = (at: number): void => onReach(reached === at ? null : at)

  return (
    <section className="gain-strip" onClick={(event) => event.stopPropagation()}>
      <span className="dim-text">획득 순서</span>
      <button className={`ability ${reached !== null ? 'on' : ''}`} onClick={() => toggle(0)}>처음</button>
      {abilities.map((ability, index) => {
        const home = units.find((unit) => gainsOf(unit).includes(ability.id))
        const canGet = home && reachableWith(plan, have(index)).has(home.id)
        return (
          <span key={ability.id} className="ability-step">
            <i className={canGet ? '' : 'cut'} title={canGet ? undefined : '앞에서 얻은 능력만으로는 갈 수 없는 방에 있음'} />
            <button className={`ability ${reached !== null && index < reached ? 'on' : ''}`} data-drop="gain" data-drop-id={ability.id} onPointerDown={(event) => begin(event, ability.id)} onClick={() => toggle(index + 1)}>
              <ConfDot conf={ability.conf} /><b>{ability.name || '이름 없음'}</b><small>{home ? home.name || '이름 없는 방' : '획득 위치 미정'}</small>
            </button>
          </span>
        )
      })}
      {naming
        ? <input autoFocus className="text-input" placeholder="능력 이름" aria-label="능력 이름" onBlur={(event) => make(event.target.value)} onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') setNaming(false)
          }} />
        : <button className="ability add" onClick={() => setNaming(true)}>능력 추가</button>}
      <span className={count < units.length && reached === null ? 'bad-text reach' : 'reach'}>
        {reached === null ? (count < units.length ? `갈 수 없는 방 ${units.length - count}개` : `방 ${units.length}개 모두 갈 수 있음`) : `이때 갈 수 있는 방 ${count}개 / ${units.length}개`}
      </span>
      {reached !== null && <button className="btn sm" onClick={() => onReach(null)}>모든 방 보기</button>}
    </section>
  )
}
