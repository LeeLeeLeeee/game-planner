import type { ReactNode } from 'react'
import { SCENE_KIND_LABELS, SYSTEM_KIND_LABELS, tensionLabel } from '../../shared/genres'
import { activeUnits } from '../../shared/level'
import { HUD_LABELS, type Device } from '../../shared/look'
import { active, findPiece, itemsOf, type PieceRef } from '../../shared/pieces'
import { HUD_SHAPES, SCENE_KINDS, SYSTEM_KINDS, type Item, type ItemSet, type Scene, type Unit } from '../../shared/plan'
import { GLYPHS } from '../art/glyphData'
import { PlaceArt } from '../art/Glyph'
import { PLACES } from '../art/placeData'
import { usePlan } from '../plan/context'
import { kindLabel } from '../plan/kinds'
import { ConfButton, PieceText } from '../plan/parts'
import { CheckField, ChipsField, ColorField, Field, GlyphField, NumberField, pieceColors, SelectField, toggled } from './fields'
import { GoalFields } from './GoalFields'
import { ShapeFields } from './ShapeFields'
import { SketchField } from './SketchField'

const NOWHERE = { value: '', label: '미정' }

/** 고른 조각의 자세한 칸. 판에서는 조각 옆에, 레벨 화면에서는 오른쪽에 놓인다. */
export function Detail() {
  const { plan, selected, remove } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  if (!ref) return null
  return (
    <div className="detail" key={ref.piece.id}>
      <div className="detail-head">
        <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>
        <ConfButton kind={ref.kind} piece={ref.piece} />
      </div>
      <Fields {...ref} />
      {ref.kind !== 'loop' && <button className="text-button" onClick={() => remove(ref.piece.id)}>빼기</button>}
    </div>
  )
}

function Fields(ref: PieceRef): ReactNode {
  const { plan, set } = usePlan()
  const colors = pieceColors(plan)
  const units = [NOWHERE, ...activeUnits(plan).map((unit) => ({ value: unit.id, label: unit.name || '이름 없음' }))]

  switch (ref.kind) {
    case 'loop': {
      const { piece } = ref
      return (
        <>
          <Field label="반복 주기"><PieceText still kind="loop" piece={piece} field="tag" placeholder="예: 몇 초, 한 판, 며칠" /></Field>
          <Field label="무엇을 하나요?"><PieceText still kind="loop" piece={piece} field="act" placeholder="플레이어의 행동" /></Field>
          <Field label="무엇을 얻나요?"><PieceText still kind="loop" piece={piece} field="gain" placeholder="얻는 것" /></Field>
          <Field label="무엇이 달라지나요?"><PieceText still kind="loop" piece={piece} field="change" placeholder="달라지는 것" /></Field>
          <Field label="왜 다시 하고 싶을까요?"><PieceText still kind="loop" piece={piece} field="why" placeholder="다시 하고 싶은 이유" /></Field>
        </>
      )
    }
    case 'similar': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="similar" piece={piece} field="name" placeholder="게임 이름" />
          <Field label="비슷한 점"><PieceText still kind="similar" piece={piece} field="same" placeholder="무엇이 비슷한가요?" /></Field>
          <Field label="다른 점"><PieceText still kind="similar" piece={piece} field="different" placeholder="무엇이 다른가요?" /></Field>
        </>
      )
    }
    case 'law': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="law" piece={piece} field="text" placeholder="어떤 규칙이 있나요?" />
          <Field label="이유"><PieceText still kind="law" piece={piece} field="why" placeholder="왜 그런가요?" /></Field>
        </>
      )
    }
    case 'place': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="place" piece={piece} field="name" placeholder="장소 이름" />
          <PieceText still kind="place" piece={piece} field="line" placeholder="어떤 곳인가요?" />
          <Field label="그림">
            <div className="place-pick">
              {Object.keys(PLACES).map((name) => (
                <button key={name} className={name === piece.art ? 'on' : ''} aria-label={`그림 ${name}`} aria-pressed={name === piece.art} onClick={() => set('place', piece.id, { art: name })}><PlaceArt name={name} palette={plan.look.palette} /></button>
              ))}
            </div>
          </Field>
        </>
      )
    }
    case 'side': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="side" piece={piece} field="name" placeholder="세력 이름" />
          <PieceText still kind="side" piece={piece} field="line" placeholder="무엇을 하는 세력인가요?" />
          <ColorField value={piece.color} options={colors} onChange={(color) => set('side', piece.id, { color })} />
        </>
      )
    }
    case 'scene':
      return <SceneFields piece={ref.piece} units={units} />
    case 'person': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="person" piece={piece} field="name" placeholder="이름" />
          <Field label="원하는 것"><PieceText still kind="person" piece={piece} field="want" placeholder="무엇을 원하나요?" /></Field>
          <Field label="할 수 있는 것"><PieceText still kind="person" piece={piece} field="can" placeholder="무엇을 할 수 있나요?" /></Field>
          <GlyphField names={['person', 'cap', 'bun', 'tall', 'small']} value={piece.icon} color={piece.color} onChange={(icon) => set('person', piece.id, { icon, picture: '' })} />
          <ColorField value={piece.color} options={colors} onChange={(color) => set('person', piece.id, { color })} />
        </>
      )
    }
    case 'system': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="system" piece={piece} field="name" placeholder="규칙 이름" />
          <PieceText still kind="system" piece={piece} field="line" placeholder="어떻게 작동하나요?" />
          <SelectField label="종류" value={piece.kind} options={SYSTEM_KINDS.map((value) => ({ value, label: SYSTEM_KIND_LABELS[value] }))} onChange={(kind) => set('system', piece.id, { kind })} />
        </>
      )
    }
    case 'step': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="step" piece={piece} field="name" placeholder="무엇이 성장하나요?" />
          <PieceText still kind="step" piece={piece} field="line" placeholder="무엇이 달라지나요?" />
          <Field label="시점"><PieceText still kind="step" piece={piece} field="at" placeholder="예: 두 번째 보스 뒤" /></Field>
        </>
      )
    }
    case 'item':
    case 'foe':
      return <ItemFields kind={ref.kind} piece={ref.piece} itemSet={ref.set} colors={colors} />
    case 'unit':
      return <UnitFields piece={ref.piece} />
    case 'action': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="action" piece={piece} field="name" placeholder="행동 이름" />
          <Field label="버튼"><KeyText id={piece.id} value={piece.key ?? ''} /></Field>
          <Field label="패드"><KeyText id={piece.id} device="pad" value={piece.pad ?? ''} /></Field>
          <CheckField label="플레이 중 얻는 능력" checked={piece.ability} onChange={(ability) => set('action', piece.id, { ability })} />
        </>
      )
    }
    case 'hud': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="hud" piece={piece} field="name" placeholder="무엇을 표시하나요?" />
          <PieceText still kind="hud" piece={piece} field="line" placeholder="플레이어가 이걸 보고 무엇을 판단하나요?" />
          <SelectField label="표시 방식" value={piece.shape} options={HUD_SHAPES.map((value) => ({ value, label: HUD_LABELS[value] }))} onChange={(shape) => set('hud', piece.id, { shape })} />
        </>
      )
    }
    case 'music': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="music" piece={piece} field="name" placeholder="음악 이름" />
          <PieceText still kind="music" piece={piece} field="line" placeholder="어떤 느낌인가요?" />
          <NumberField label="템포" value={piece.tempo} min={30} max={240} onChange={(tempo) => set('music', piece.id, { tempo }, `tempo:${piece.id}`)} />
          <SelectField label="나오는 곳" value={piece.unit ?? ''} options={units} onChange={(unit) => set('music', piece.id, { unit: unit || null })} />
        </>
      )
    }
    case 'work': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="work" piece={piece} field="name" placeholder="작업 이름" />
          <NumberField label="작업일" unit="일" value={piece.days} step={0.5} onChange={(days) => set('work', piece.id, { days }, `days:${piece.id}`)} />
          <SelectField label="제작 시기" value={piece.when} options={[{ value: 'now', label: '이번 게임' }, { value: 'next', label: '다음 게임' }, { value: 'never', label: '만들지 않음' }]} onChange={(when) => set('work', piece.id, { when })} />
          <CheckField label="기획 원칙과 충돌" checked={piece.clash} onChange={(clash) => set('work', piece.id, { clash })} />
        </>
      )
    }
    case 'past':
    case 'day':
      return (
        <>
          <PieceText still className="h" kind={ref.kind} piece={ref.piece} field="name" placeholder={ref.kind === 'day' ? '시간대' : '사건 이름'} />
          <PieceText still kind={ref.kind} piece={ref.piece} field="line" placeholder={ref.kind === 'day' ? '이때 무엇을 하나요?' : '무슨 일이 있었나요?'} />
        </>
      )
    case 'seed':
      return <PieceText still className="h" kind="seed" piece={ref.piece} field="text" placeholder="어떤 복선인가요?" />
  }
}

function KeyText({ id, value, device = 'key' }: { id: string; value: string; device?: Device }) {
  const { set } = usePlan()
  return <input key={value} className="text-input" defaultValue={value} placeholder={device === 'key' ? '예: Space' : '예: A'} onBlur={(event) => {
    const key = event.target.value.trim()
    if (key !== value) set('action', id, device === 'key' ? { key: key || null } : { pad: key || null })
  }} />
}

function SceneFields({ piece, units }: { piece: Scene; units: { value: string; label: string }[] }) {
  const { plan, set } = usePlan()
  return (
    <>
      <PieceText still className="h" kind="scene" piece={piece} field="title" placeholder="무슨 일이 일어나나요?" />
      <PieceText still kind="scene" piece={piece} field="line" placeholder="한 줄로 설명해 주세요" />
      <SelectField label="장면 종류" value={piece.kind} options={SCENE_KINDS.map((value) => ({ value, label: SCENE_KIND_LABELS[value] }))} onChange={(kind) => set('scene', piece.id, { kind })} />
      <SelectField label="일어나는 곳" value={piece.unit ?? ''} options={units} onChange={(unit) => set('scene', piece.id, { unit: unit || null })} />
      <ChipsField label="나오는 인물" options={active(plan.story.people)} on={piece.people} onToggle={(id) => set('scene', piece.id, { people: toggled(piece.people, id) })} />
      <NumberField label="대사 분량" unit="자" value={piece.words} step={10} onChange={(words) => set('scene', piece.id, { words }, `words:${piece.id}`)} />
    </>
  )
}

function ItemFields({ kind, piece, itemSet, colors }: { kind: 'item' | 'foe'; piece: Item; itemSet: ItemSet | null; colors: string[] }) {
  const { plan, set } = usePlan()
  const actions = active(plan.look.actions)
  return (
    <>
      <PieceText still className="h" kind={kind} piece={piece} field="name" placeholder="이름" />
      <PieceText still kind={kind} piece={piece} field="line" placeholder="어떤 특징이 있나요?" />
      <Field label={kind === 'item' ? '대신 잃는 것' : '대처법'}><PieceText still kind={kind} piece={piece} field="lose" placeholder={kind === 'item' ? '고르면 무엇을 포기하나요?' : '어떻게 상대하나요?'} /></Field>
      {itemSet?.axes.map((axis) => (
        <SelectField
          key={axis.id}
          label={axis.name || '기준'}
          value={piece.at[axis.id] ?? ''}
          options={[NOWHERE, ...axis.options.map((option) => ({ value: option.id, label: option.name || '이름 없음' }))]}
          onChange={(option) => {
            const { [axis.id]: _before, ...rest } = piece.at
            set(kind, piece.id, { at: option ? { ...rest, [axis.id]: option } : rest })
          }}
        />
      ))}
      {kind === 'foe' && actions.length > 0 && (
        <SelectField label="요구하는 행동" value={piece.tests ?? ''} options={[{ value: '', label: '없음' }, ...actions.map((action) => ({ value: action.id, label: action.name || '이름 없음' }))]} onChange={(tests) => set(kind, piece.id, { tests: tests || null })} />
      )}
      {kind === 'foe' && <CheckField label="큰 고비" checked={piece.boss} onChange={(boss) => set(kind, piece.id, { boss })} />}
      <GlyphField names={Object.keys(GLYPHS)} value={piece.icon} color={piece.color} onChange={(icon) => set(kind, piece.id, { icon, picture: '' })} />
      <ColorField value={piece.color} options={colors} onChange={(color) => set(kind, piece.id, { color })} />
    </>
  )
}

function UnitFields({ piece }: { piece: Unit }) {
  const { plan, set, shape } = usePlan()
  const gains = [...itemsOf(plan, 'item'), ...active(plan.look.actions).filter((action) => action.ability), ...active(plan.rules.steps)]
  const places = active(plan.world.places)
  // 시간이나 철로 나눈 단위는 방이 아니다. 이미 적은 것이 있으면 어디서든 보인다.
  const isRoom = shape !== 'time' && shape !== 'days'
  return (
    <>
      <PieceText still className="h" kind="unit" piece={piece} field="name" placeholder={`${plan.words.unit} 이름`} />
      <PieceText still kind="unit" piece={piece} field="line" placeholder="여기서 무슨 일이 일어나나요?" />
      <NumberField label="플레이 시간" unit="분" value={piece.minutes} min={0.5} step={shape === 'time' ? 0.5 : 5} onChange={(minutes) => set('unit', piece.id, { minutes }, `minutes:${piece.id}`)} />
      <Field label="긴장">
        <span className="stepper">
          <button aria-label="긴장 낮추기" disabled={piece.tension <= 1} onClick={() => set('unit', piece.id, { tension: piece.tension - 1 }, `tension:${piece.id}`)}>−</button>
          <b>{tensionLabel(plan, piece.tension)}</b>
          <button aria-label="긴장 높이기" disabled={piece.tension >= 5} onClick={() => set('unit', piece.id, { tension: piece.tension + 1 }, `tension:${piece.id}`)}>+</button>
        </span>
      </Field>
      <ShapeFields unit={piece} shape={shape} />
      {(isRoom || piece.goal) && <GoalFields unit={piece} />}
      {(isRoom || piece.sketch) && <SketchField unit={piece} />}
      <ChipsField label={plan.sets.find((one) => one.role === 'foe')?.name || plan.words.foe} options={itemsOf(plan, 'foe')} on={piece.foes} onToggle={(id) => set('unit', piece.id, { foes: toggled(piece.foes, id) })} />
      <ChipsField label="여기서 처음 얻는 것" options={gains} on={piece.gains} onToggle={(id) => set('unit', piece.id, { gains: toggled(piece.gains, id) })} />
      {gains.length > 0 && <ChipsField label="꼭 필요한 것" options={gains} on={piece.needs} onToggle={(id) => set('unit', piece.id, { needs: toggled(piece.needs, id) })} />}
      {places.length > 0 && <SelectField label="장소" value={piece.place ?? ''} options={[NOWHERE, ...places.map((place) => ({ value: place.id, label: place.name || '이름 없음' }))]} onChange={(place) => set('unit', piece.id, { place: place || null })} />}
      <CheckField label="큰 고비" checked={piece.boss} onChange={(boss) => set('unit', piece.id, { boss })} />
    </>
  )
}
