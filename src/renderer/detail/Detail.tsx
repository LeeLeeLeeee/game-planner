import type { ReactNode } from 'react'
import { findPiece, type PieceKind, type PieceRef } from '../../shared/pieces'
import type { Item } from '../../shared/plan'
import type { Screen } from '../../shared/screens'
import { PlaceArt } from '../art/Glyph'
import { PLACES } from '../art/placeData'
import { DeckCount } from '../items/DeckCount'
import { UnitMore } from '../level/UnitCard'
import { usePlan } from '../plan/context'
import { kindLabel, screenLabel } from '../plan/kinds'
import { ConfButton, PieceText, ZoneLink } from '../plan/parts'
import { CheckField, ColorField, Field, pieceColors } from './fields'
import { FacePick, HudShapePick, SystemKindPick } from './pickers'

/** 여기서 덜어 낸 것(위치, 분량, 버튼, 기준 칸 등)을 끌거나 눌러 고치는 화면. */
const MORE: Partial<Record<PieceKind, Screen>> = { scene: 'story', music: 'look', action: 'look', item: 'items', foe: 'items', work: 'amount' }

/** 판의 작은 조각 옆에 뜨는 글과 그림. 각 화면의 카드에서 바로 고치는 것은 여기에 두지 않는다. */
export function Detail() {
  const { plan, selected, remove } = usePlan()
  const ref = selected ? findPiece(plan, selected) : null
  if (!ref) return null
  const more = MORE[ref.kind]
  return (
    <div className="detail" key={ref.piece.id}>
      <div className="detail-head">
        <small>{ref.set?.name || kindLabel(plan, ref.kind)}</small>
        <ConfButton kind={ref.kind} piece={ref.piece} />
      </div>
      <Fields {...ref} />
      {more && <ZoneLink to={more}>{`${screenLabel(plan, more)}에서 더 고치기`}</ZoneLink>}
      {ref.kind !== 'loop' && <button className="text-button" onClick={() => remove(ref.piece.id)}>빼기</button>}
    </div>
  )
}

function Fields(ref: PieceRef): ReactNode {
  const { plan, set } = usePlan()
  const colors = pieceColors(plan)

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
      return (
        <>
          <PieceText still className="h" kind="scene" piece={ref.piece} field="title" placeholder="무슨 일이 일어나나요?" />
          <PieceText still kind="scene" piece={ref.piece} field="line" placeholder="한 줄로 설명해 주세요" />
        </>
      )
    case 'person': {
      const { piece } = ref
      return (
        <>
          <FacePick kind="person" piece={piece}><PieceText still className="h" kind="person" piece={piece} field="name" placeholder="이름" /></FacePick>
          <Field label="원하는 것"><PieceText still kind="person" piece={piece} field="want" placeholder="무엇을 원하나요?" /></Field>
          <Field label="할 수 있는 것"><PieceText still kind="person" piece={piece} field="can" placeholder="무엇을 할 수 있나요?" /></Field>
        </>
      )
    }
    case 'system': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="system" piece={piece} field="name" placeholder="규칙 이름" />
          <PieceText still kind="system" piece={piece} field="line" placeholder="어떻게 작동하나요?" />
          <SystemKindPick system={piece} />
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
      return <ItemFields kind={ref.kind} piece={ref.piece} />
    case 'unit':
      return (
        <>
          <PieceText still className="h" kind="unit" piece={ref.piece} field="name" placeholder={`${plan.words.unit} 이름`} />
          <UnitMore unit={ref.piece} line />
        </>
      )
    case 'action': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="action" piece={piece} field="name" placeholder="행동 이름" />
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
          <HudShapePick hud={piece} />
        </>
      )
    }
    case 'music': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="music" piece={piece} field="name" placeholder="음악 이름" />
          <PieceText still kind="music" piece={piece} field="line" placeholder="어떤 느낌인가요?" />
        </>
      )
    }
    case 'work': {
      const { piece } = ref
      return (
        <>
          <PieceText still className="h" kind="work" piece={piece} field="name" placeholder="작업 이름" />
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

function ItemFields({ kind, piece }: { kind: 'item' | 'foe'; piece: Item }) {
  const { set } = usePlan()
  return (
    <>
      <FacePick kind={kind} piece={piece}><PieceText still className="h" kind={kind} piece={piece} field="name" placeholder="이름" /></FacePick>
      <PieceText still kind={kind} piece={piece} field="line" placeholder="어떤 특징이 있나요?" />
      <DeckCount kind={kind} item={piece} />
      <Field label={kind === 'item' ? '대신 잃는 것' : '대처법'}><PieceText still kind={kind} piece={piece} field="lose" placeholder={kind === 'item' ? '고르면 무엇을 포기하나요?' : '어떻게 상대하나요?'} /></Field>
      {kind === 'foe' && <CheckField label="큰 고비" checked={piece.boss} onChange={(boss) => set(kind, piece.id, { boss })} />}
    </>
  )
}
