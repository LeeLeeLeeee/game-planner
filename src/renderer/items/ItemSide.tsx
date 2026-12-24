import type { ReactNode } from 'react'
import { firstHome, gridAxes, homesOf, pairsOf, setPlace, setTested, toggleHome, togglePair, unitsInOrder } from '../../shared/grid'
import { josa } from '../../shared/korean'
import { moveGain } from '../../shared/level'
import { active, findPiece } from '../../shared/pieces'
import type { Axis, Item, ItemSet } from '../../shared/plan'
import { GLYPHS } from '../art/glyphData'
import { colorChoices } from '../detail/Detail'
import { CheckField, ColorField, Field, GlyphField, SelectField } from '../detail/fields'
import { usePlan } from '../plan/context'
import { PieceText } from '../plan/parts'

const NOWHERE = { value: '', label: '아직 안 정함' }
const nameOf = (one: { name: string }): string => one.name || '이름 없음'

/** 고른 것의 자세한 칸. 확신, 후보, 빼기는 맨 위 띠에 있다. */
export function ItemSide({ set }: { set: ItemSet }) {
  const { plan, selected } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  if (!ref || (ref.kind !== 'item' && ref.kind !== 'foe')) {
    return <p className="dim-text">하나를 누르면 여기에 자세히 적습니다.{gridAxes(set).x && ' 끌면 칸이 바뀌고, 빈 칸을 누르면 그 칸에 새로 생깁니다.'}</p>
  }
  return <ItemFields key={ref.piece.id} kind={ref.kind} item={ref.piece} set={set} />
}

function ItemFields({ kind, item, set }: { kind: ItemSet['role']; item: Item; set: ItemSet }) {
  const { plan, set: change, edit, connections } = usePlan()
  const { unit: word } = plan.words
  const units = unitsInOrder(plan)
  const others = active(set.items).filter((other) => other.id !== item.id)
  const actions = active(plan.look.actions).filter((action) => action.name)
  // 행동으로 나눈 기준은 「시험하는 행동」과 같은 것이라 한 번만 보인다.
  const isTestAxis = (axis: Axis): boolean => kind === 'foe' && axis.options.some((option) => actions.some((action) => action.name === option.name))
  return (
    <div className="detail">
      <PieceText still className="h" kind={kind} piece={item} field="name" placeholder="이름" />
      <Field label="무엇을 하나"><PieceText still kind={kind} piece={item} field="line" placeholder="한 줄로" /></Field>
      <Field label={kind === 'item' ? '대신 잃는 것' : '대하는 법'}><PieceText still kind={kind} piece={item} field="lose" placeholder={kind === 'item' ? '얻는 만큼 무엇이 나빠지나' : '무엇을 하면 되나'} /></Field>
      <Picks label="어울리는 짝" on={pairsOf(set, item.id, connections)} options={others} add="짝 더하기" onToggle={(id) => edit((before) => togglePair(before, item.id, id), '어울리는 짝 바꾸기')} />
      {kind === 'item' && (
        <SelectField label={`처음 얻는 ${word}`} value={firstHome(plan, item.id)?.id ?? ''} options={[NOWHERE, ...units.map((one) => ({ value: one.id, label: nameOf(one) }))]} onChange={(to) => edit((before) => moveGain(before, item.id, to || null), `「${nameOf(item)}」 처음 얻는 곳 바꾸기`)} />
      )}
      {kind === 'foe' && <Picks label={`나오는 ${word}`} on={homesOf(plan, item.id)} options={units} add={`${word} 더하기`} empty={`나오는 ${josa(word, '이', '가')} 아직 없음`} onToggle={(id) => edit((before) => toggleHome(before, item.id, id), `「${nameOf(item)}」 나오는 곳 바꾸기`)} />}
      {kind === 'foe' && actions.length > 0 && (
        <SelectField label="시험하는 행동" value={item.tests ?? ''} options={[{ value: '', label: '없음' }, ...actions.map((action) => ({ value: action.id, label: action.name }))]} onChange={(tests) => edit((before) => setTested(before, item.id, tests || null), `「${nameOf(item)}」 시험하는 행동 바꾸기`)} />
      )}
      {set.axes.filter((axis) => !isTestAxis(axis)).map((axis) => (
        <SelectField key={axis.id} label={axis.name || '기준'} value={axis.options.some((option) => option.id === item.at[axis.id]) ? item.at[axis.id] : ''} options={[NOWHERE, ...axis.options.map((option) => ({ value: option.id, label: nameOf(option) }))]} onChange={(option) => edit((before) => setPlace(before, item.id, axis.id, option || null), `「${nameOf(item)}」 옮기기`)} />
      ))}
      {kind === 'foe' && <CheckField label="큰 고비" checked={item.boss} onChange={(boss) => change(kind, item.id, { boss })} />}
      <GlyphField names={Object.keys(GLYPHS)} value={item.icon} color={item.color} onChange={(icon) => change(kind, item.id, { icon, picture: '' })} />
      <ColorField value={item.color} options={colorChoices(plan)} onChange={(color) => change(kind, item.id, { color })} />
    </div>
  )
}

/** 고른 것만 보이고 나머지는 접어 두는 여러 고르기. 고를 것이 마흔 개여도 자리를 덜 쓴다. */
function Picks({ label, on, options, add, empty, onToggle }: { label: string; on: { id: string; name: string }[]; options: { id: string; name: string }[]; add: string; empty?: string; onToggle: (id: string) => void }): ReactNode {
  const left = options.filter((option) => !on.some((one) => one.id === option.id))
  return (
    <Field label={label}>
      <div className="chips">
        {!on.length && empty && <span className="dim-text">{empty}</span>}
        {on.map((one) => <button key={one.id} className="chip on" aria-label={`${label}에서 ${nameOf(one)} 빼기`} title="누르면 빠짐" onClick={() => onToggle(one.id)}>{nameOf(one)} ✕</button>)}
        {left.length > 0 && (
          <select className="pick-more" aria-label={add} value="" onChange={(event) => onToggle(event.target.value)}>
            <option value="" disabled>{add}</option>
            {left.map((option) => <option key={option.id} value={option.id}>{nameOf(option)}</option>)}
          </select>
        )}
      </div>
    </Field>
  )
}
