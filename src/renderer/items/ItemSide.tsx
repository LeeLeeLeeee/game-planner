import { useState, type ReactNode } from 'react'
import { cellName, firstHome, gridAxes, homesOf, pairsOf, setPlace, setTested, toggleHome, togglePair, unitsInOrder } from '../../shared/grid'
import { josa } from '../../shared/korean'
import { moveGain } from '../../shared/level'
import { active, findPiece } from '../../shared/pieces'
import type { Axis, Item, ItemSet } from '../../shared/plan'
import { GLYPHS } from '../art/glyphData'
import { colorChoices } from '../detail/Detail'
import { CheckField, ColorField, Field, GlyphField } from '../detail/fields'
import { usePlan } from '../plan/context'
import { Mark, PieceText } from '../plan/parts'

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
  const [drawing, setDrawing] = useState(false)
  const { unit: word } = plan.words
  const { x, y } = gridAxes(set)
  const shown = [x, y].flatMap((axis) => (axis ? [axis.id] : []))
  const place = cellName(set, Object.fromEntries(shown.flatMap((axis) => (item.at[axis] ? [[axis, item.at[axis]]] : []))))
  const home = firstHome(plan, item.id)
  const units = unitsInOrder(plan)
  const others = active(set.items).filter((other) => other.id !== item.id)
  const actions = active(plan.look.actions).filter((action) => action.name)
  // 격자의 두 기준은 끌어서 바꾸고, 행동으로 나눈 기준은 「시험하는 행동」과 같은 것이라 뺀다.
  const isTestAxis = (axis: Axis): boolean => kind === 'foe' && axis.options.some((option) => actions.some((action) => action.name === option.name))
  return (
    <div className="detail">
      <div className="side-name">
        <button aria-label="그림과 색 고르기" aria-expanded={drawing} title="그림과 색 고르기" onClick={() => setDrawing(!drawing)}><Mark piece={item} size={26} /></button>
        <PieceText still className="h" kind={kind} piece={item} field="name" placeholder="이름" />
      </div>
      {drawing && (
        <>
          <GlyphField names={Object.keys(GLYPHS)} value={item.icon} color={item.color} onChange={(icon) => change(kind, item.id, { icon, picture: '' })} />
          <ColorField value={item.color} options={colorChoices(plan)} onChange={(color) => change(kind, item.id, { color })} />
        </>
      )}
      <Field label="무엇을 하나"><PieceText still kind={kind} piece={item} field="line" placeholder="한 줄로" /></Field>
      <Field label={kind === 'item' ? '대신 잃는 것' : '대하는 법'}><PieceText still kind={kind} piece={item} field="lose" placeholder={kind === 'item' ? '얻는 만큼 무엇이 나빠지나' : '무엇을 하면 되나'} /></Field>
      <Picks label="어울리는 짝" on={pairsOf(set, item.id, connections)} options={others} add="짝 더하기" onToggle={(id) => edit((before) => togglePair(before, item.id, id), '어울리는 짝 바꾸기')} />
      {kind === 'item' && (
        <Picks label={`처음 얻는 ${word}`} on={home ? [home] : []} options={units} add={home ? '다른 곳으로' : `${word} 정하기`} onToggle={(id) => edit((before) => moveGain(before, item.id, id === home?.id ? null : id), `「${nameOf(item)}」 처음 얻는 곳 바꾸기`)} />
      )}
      {kind === 'foe' && <Picks label={`나오는 ${word}`} on={homesOf(plan, item.id)} options={units} add={`${word} 더하기`} empty={`나오는 ${josa(word, '이', '가')} 아직 없음`} onToggle={(id) => edit((before) => toggleHome(before, item.id, id), `「${nameOf(item)}」 나오는 곳 바꾸기`)} />}
      {kind === 'foe' && actions.length > 0 && (
        <OneOf label="시험하는 행동" value={item.tests} options={actions} onPick={(tests) => edit((before) => setTested(before, item.id, tests), `「${nameOf(item)}」 시험하는 행동 바꾸기`)} />
      )}
      {set.axes.filter((axis) => !shown.includes(axis.id) && !isTestAxis(axis)).map((axis) => (
        <OneOf key={axis.id} label={axis.name || '기준'} value={item.at[axis.id] ?? null} options={axis.options} onPick={(option) => edit((before) => setPlace(before, item.id, axis.id, option), `「${nameOf(item)}」 ${axis.name || '기준'} 바꾸기`)} />
      ))}
      {kind === 'foe' && <CheckField label="큰 고비" checked={item.boss} onChange={(boss) => change(kind, item.id, { boss })} />}
      {x && <p className="dim-text side-place">{place ? `지금 자리는 「${place}」` : '아직 자리 없음'}. 카드를 끌거나, 누른 뒤 방향키로 옮깁니다.</p>}
    </div>
  )
}

/** 하나만 고르는 조각들. 고른 것을 다시 누르면 비운다. */
function OneOf({ label, value, options, onPick }: { label: string; value: string | null; options: { id: string; name: string }[]; onPick: (id: string | null) => void }): ReactNode {
  return (
    <Field label={label}>
      <div className="chips" role="group" aria-label={label}>
        {options.map((option) => <button key={option.id} className={`chip ${option.id === value ? 'on' : ''}`} aria-pressed={option.id === value} onClick={() => onPick(option.id === value ? null : option.id)}>{nameOf(option)}</button>)}
      </div>
    </Field>
  )
}

/** 고른 것만 보이고 나머지는 접어 두는 여러 고르기. 고를 것이 마흔 개여도 자리를 덜 쓴다. */
function Picks({ label, on, options, add, empty, onToggle }: { label: string; on: { id: string; name: string }[]; options: { id: string; name: string }[]; add: string; empty?: string; onToggle: (id: string) => void }): ReactNode {
  const left = options.filter((option) => !on.some((one) => one.id === option.id))
  if (!on.length && !left.length && !empty) return null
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
