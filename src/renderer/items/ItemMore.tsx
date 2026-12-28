import { gainVerb } from '../../shared/gains'
import { firstHome, gridAxes, homesOf, pairsOf, setPlace, setTested, toggleHome, togglePair, unitsInOrder } from '../../shared/grid'
import { moveGain } from '../../shared/level'
import { active, activePieces, type PieceRef } from '../../shared/pieces'
import type { Axis, Item, ItemSet, Plan } from '../../shared/plan'
import { itemSeasonLabel } from '../../shared/planText'
import { FacePick, ChipPick } from '../detail/pickers'
import { DeckCount } from './DeckCount'
import { usePlan } from '../plan/context'
import { ConfDot, PieceText } from '../plan/parts'

export const nameOf = (one: { name: string }): string => one.name || '이름 없음'

/** 아이템을 처음 얻는 곳은 하나이고, 적이 나오는 곳은 여럿이다. */
export function putHome(plan: Plan, kind: ItemSet['role'], id: string, unit: string): Plan {
  if (kind === 'foe') return toggleHome(plan, id, unit)
  return moveGain(plan, id, firstHome(plan, id)?.id === unit ? null : unit)
}

/** 고른 카드 안에서 바로 고치는 것. 확정, 후보, 빼기는 맨 위 줄에 있다. */
export function ItemMore({ kind, item, set }: { kind: ItemSet['role']; item: Item; set: ItemSet }) {
  const { plan, set: change, edit, connections } = usePlan()
  const { x, y } = gridAxes(set)
  const shown = [x, y].flatMap((axis) => (axis ? [axis.id] : []))
  const pieces = activePieces(plan)
  const refs = (list: { id: string }[]): PieceRef[] => list.flatMap(({ id }) => pieces.get(id) ?? [])
  const actions = active(plan.look.actions).filter((action) => action.name)
  // 격자의 두 기준은 끌어서 바꾸고, 행동으로 나눈 기준은 「요구하는 행동」과 같은 것이라 뺀다.
  const isTestAxis = (axis: Axis): boolean => kind === 'foe' && axis.options.some((option) => actions.some((action) => action.name === option.name))
  const seasons = kind === 'item' && plan.level.shapes.includes('days') ? plan.level.seasons : []
  const home = firstHome(plan, item.id)
  const homes = kind === 'foe' ? homesOf(plan, item.id) : home ? [home] : []
  const drop = { kind: 'item', id: item.id }
  return (
    <div className="item-more unit-more">
      <FacePick kind={kind} piece={item}><b><ConfDot conf={item.conf} /><PieceText kind={kind} piece={item} field="name" placeholder="이름" /></b></FacePick>
      <div className="unit-more" onClick={(event) => event.stopPropagation()}>
        <p><PieceText kind={kind} piece={item} field="line" placeholder="무엇을 하나요?" /></p>
        <DeckCount kind={kind} item={item} />
        {seasons.length > 0 && (
          <div className="unit-refs" role="group" aria-label={itemSeasonLabel(plan)}>
            <small>{itemSeasonLabel(plan)}</small>
            <div>{seasons.map((season) => {
              const on = item.seasonIds?.includes(season.id) ?? false
              const toggle = (): void => {
                const ids = seasons.filter(({ id }) => id === season.id ? !on : item.seasonIds?.includes(id)).map(({ id }) => id)
                change(kind, item.id, { seasonIds: ids.length ? ids : undefined })
              }
              return <button key={season.id} className={`unit-option ${on ? 'on' : ''}`} aria-pressed={on} onClick={toggle}>{nameOf(season)}</button>
            })}</div>
          </div>
        )}
        <p><small>{kind === 'item' ? '대신 잃는 것' : '대처법'}</small> <PieceText kind={kind} piece={item} field="lose" placeholder={kind === 'item' ? '얻는 대신 무엇을 잃나요?' : '어떻게 대처하나요?'} /></p>
        <ChipPick label="어울리는 조합" options={refs(active(set.items).filter((other) => other.id !== item.id))} on={pairsOf(set, item.id, connections).map((one) => one.id)} onToggle={(id) => edit((before) => togglePair(before, item.id, id), '어울리는 조합 바꾸기')} />
        <ChipPick label={kind === 'item' ? `${gainVerb(plan, item.id)} ${plan.words.unit}` : '등장 위치'} empty="미정" drop={drop} options={refs(unitsInOrder(plan))} on={homes.map((one) => one.id)} onToggle={(id) => edit((before) => putHome(before, kind, item.id, id), `「${nameOf(item)}」 ${kind === 'item' ? `${gainVerb(plan, item.id)} 곳` : '등장 위치'} 바꾸기`)} />
        {kind === 'foe' && <ChipPick label="요구하는 행동" empty="미정" drop={drop} options={refs(actions)} on={item.tests ? [item.tests] : []} onToggle={(id) => edit((before) => setTested(before, item.id, id === item.tests ? null : id), `「${nameOf(item)}」 요구하는 행동 바꾸기`)} />}
        {set.axes.filter((axis) => !shown.includes(axis.id) && !isTestAxis(axis)).map((axis) => (
          <div key={axis.id} className="unit-refs" role="group" aria-label={axis.name || '기준'}>
            <small>{axis.name || '기준'}</small>
            <div>{axis.options.map((option) => {
              const isOn = item.at[axis.id] === option.id
              return <button key={option.id} className={`unit-option ${isOn ? 'on' : ''}`} aria-pressed={isOn} onClick={() => edit((before) => setPlace(before, item.id, axis.id, isOn ? null : option.id), `「${nameOf(item)}」 ${axis.name || '기준'} 바꾸기`)}>{nameOf(option)}</button>
            })}</div>
          </div>
        ))}
        {kind === 'foe' && <button className={`unit-boss ${item.boss ? 'on' : ''}`} aria-pressed={item.boss} onClick={() => change(kind, item.id, { boss: !item.boss })}>큰 고비</button>}
      </div>
    </div>
  )
}
