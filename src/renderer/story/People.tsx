import { useState } from 'react'
import { addLink, removeLink } from '../../shared/links'
import { overlapped, PERSON_CARD as CARD, SMALLEST, spreadPeople, TIE_NOTE } from '../../shared/peoplePlace'
import { active, updatePiece } from '../../shared/pieces'
import type { Person } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { FacePick } from '../detail/pickers'
import { MadeTag } from '../game/GameArt'
import { usePlan } from '../plan/context'
import { Mark, PieceText } from '../plan/parts'
import { EditableText } from '../ui/EditableText'
import { NodeCanvas } from '../ui/NodeCanvas'
import { useSize } from '../ui/useSize'

/** 스크롤 막대가 들어갈 자리(px). */
const BAR = 8
/** 가장 아래 카드 밑에 남길 틈(px). */
const BELOW = 24

/** 인물과 그 사이. 카드를 끌어 옮기고, 가장자리의 점을 다른 인물에게 끌면 관계가 생긴다. */
export function People() {
  const { plan, add } = usePlan()
  const people = active(plan.story.people)
  return (
    <section className={`people ${people.length ? '' : 'none'}`}>
      <header className="story-head">
        <h2>인물 {people.length > 0 && <b>{people.length}</b>}</h2>
        <button className="btn sm" onClick={(event) => { event.stopPropagation(); add('person') }}>인물 추가</button>
        <AiButton target={{ do: 'add', kind: 'person' }} name="인물" label="후보 3개 보기" className="btn sm ai" />
        <span className="story-side dim-text">{people.length > 1 ? '카드 가장자리의 점을 다른 인물에게 끌면 관계가 생깁니다' : !people.length && '인물은 필요할 때만 추가하세요'}</span>
      </header>
      <AiDock at="people" />
      {people.length > 0 && <PeopleMap />}
    </section>
  )
}

function PeopleMap() {
  const { plan, edit, selected, linking } = usePlan()
  const [box, room] = useSize()
  /** 막 이은 사이. 어떤 사이인지 바로 적게 한다. */
  const [made, setMade] = useState({ id: '', token: 0 })
  const people = active(plan.story.people)
  const byId = new Map(people.map((person) => [person.id, person]))
  const picked = selected && !linking ? byId.get(selected) : undefined
  const ties = plan.links.filter((link) => byId.has(link.a) && byId.has(link.b))

  // 백분율의 바탕. 창이 작아도 카드가 겹치지 않을 만큼은 둔다.
  const base = { width: Math.max(SMALLEST.width, room.width - BAR), height: Math.max(SMALLEST.height, room.height - BAR) }
  const lowest = Math.max(...people.map((person) => (person.y / 100) * base.height + CARD.height / 2))
  // 바탕 안에 드는 카드는 바탕을 넓히지 않는다. 넘친 것이 있을 때만 아래로 넓어진다.
  const field = { width: base.width, height: lowest > base.height ? lowest + BELOW : base.height }
  const crowded = overlapped(plan, base).size > 0
  const within = (at: number, size: number, all: number): number => Math.max(0, Math.min(at, all - size))
  const nodes = people.map(({ id, x, y }) => ({ id, x: within((x / 100) * base.width - CARD.width / 2, CARD.width, field.width), y: within((y / 100) * base.height - CARD.height / 2, CARD.height, field.height) }))
  const percent = (at: number, size: number, all: number, whole: number): number => Math.round(((within(at, size, all) + size / 2) / whole) * 1000) / 10

  const link = (a: string, b: string): void => {
    let id = ''
    edit((before) => {
      const next = addLink(before, a, b)
      id = next.links.find((one) => (one.a === a && one.b === b) || (one.a === b && one.b === a))?.id ?? ''
      return next
    }, '인물 연결')
    setMade((before) => ({ id, token: before.token + 1 }))
  }
  const note = (id: string, text: string): void => edit((before) => ({ ...before, links: before.links.map((one) => (one.id === id ? { ...one, note: text } : one)) }), '관계 적기')

  return (
    <div className="people-body" ref={box}>
      <div className="people-map">
        {room.width > 0 && (
          <NodeCanvas
            nodes={nodes}
            wires={ties.map(({ id, a, b }) => ({ id, a, b, className: a === selected || b === selected ? 'near' : '' }))}
            card={CARD}
            field={field}
            drop="person"
            markSize={TIE_NOTE}
            grown={picked ? { id: picked.id, content: <PersonCard key={picked.id} person={picked} /> } : null}
            onMove={(id, x, y) => edit((before) => updatePiece(before, 'person', id, { x: percent(x, CARD.width, field.width, base.width), y: percent(y, CARD.height, field.height, base.height) }), '위치 옮기기')}
            onLink={link}
            wireMark={(id) => {
              const tie = ties.find((one) => one.id === id)
              return tie && (
                <span className="tie" onClick={(event) => event.stopPropagation()}>
                  <EditableText value={tie.note} placeholder="어떤 사이인가요?" focusToken={made.id === id ? made.token : 0} onCommit={(text) => note(id, text)} />
                  <button className="cross" aria-label={`${tie.note || '이름 없는 관계'} 끊기`} title="끊기" onClick={() => edit((before) => removeLink(before, tie.a, tie.b), '관계 끊기')}>✕</button>
                </span>
              )
            }}
          >
            {(id) => {
              const person = byId.get(id)
              return person && (
                <div className="person-card">
                  <Mark piece={{ ...person, icon: person.icon || 'person' }} size={34} />
                  <div><b><PieceText kind="person" piece={person} field="name" placeholder="이름" /> <MadeTag id={person.id} /></b><p><PieceText kind="person" piece={person} field="want" placeholder="무엇을 원하나요?" /></p></div>
                </div>
              )
            }}
          </NodeCanvas>
        )}
      </div>
      {crowded && <button className="btn sm people-spread" onClick={(event) => { event.stopPropagation(); edit(spreadPeople, '겹친 카드 펼치기') }}>겹친 카드 펼치기</button>}
    </div>
  )
}

/** 고른 인물을 크게 펼친 카드. 그림을 누르면 모양과 색을 고른다. */
function PersonCard({ person }: { person: Person }) {
  const { select } = usePlan()
  return (
    <div className="unit-card">
      <FacePick kind="person" piece={person}>
        <b><PieceText kind="person" piece={person} field="name" placeholder="이름" /> <MadeTag id={person.id} /></b>
        <button className="cross" aria-label="카드 접기" title="카드 접기" onClick={(event) => { event.stopPropagation(); select(null) }}>✕</button>
      </FacePick>
      <div className="unit-more named" onClick={(event) => event.stopPropagation()}>
        <p><small>원하는 것</small><PieceText kind="person" piece={person} field="want" placeholder="무엇을 원하나요?" /></p>
        <p><small>할 수 있는 것</small><PieceText kind="person" piece={person} field="can" placeholder="무엇을 할 수 있나요?" /></p>
      </div>
    </div>
  )
}
