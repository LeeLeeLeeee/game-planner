import { useState } from 'react'
import { addLink, removeLink } from '../../shared/links'
import { active, updatePiece } from '../../shared/pieces'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { Detail } from '../detail/Detail'
import { usePlan } from '../plan/context'
import { Mark, PieceText } from '../plan/parts'
import { EditableText } from '../ui/EditableText'
import { NodeCanvas } from '../ui/NodeCanvas'
import { useSize } from '../ui/useSize'

const CARD = { width: 220, height: 58 }
/** 이보다 많으면 판을 넓게 보고 줄여 그린다. */
const ROOMY = 9

/** 인물과 그 사이. 카드를 끌어 옮기고, 가장자리의 점을 다른 인물에게 끌면 관계가 생긴다. */
export function People() {
  const { plan, add, selected } = usePlan()
  const people = active(plan.story.people)
  const picked = people.some((person) => person.id === selected)
  return (
    <section className={`people ${people.length ? '' : 'none'}`}>
      <header className="story-head">
        <h2>인물 {people.length > 0 && <b>{people.length}</b>}</h2>
        <button className="btn sm" onClick={(event) => { event.stopPropagation(); add('person') }}>인물 더하기</button>
        <AiButton target={{ do: 'add', kind: 'person' }} name="인물" label="후보 셋 보기" className="btn sm ai" />
        <span className="story-side dim-text">{people.length > 1 ? '카드 가장자리의 점을 다른 인물에게 끌면 사이가 생깁니다' : !people.length && '인물이 없는 게임도 됩니다'}</span>
      </header>
      <AiDock at="people" />
      {people.length > 0 && (
        <div className="people-body">
          <PeopleMap />
          {picked && <aside className="side" onClick={(event) => event.stopPropagation()}><Detail /></aside>}
        </div>
      )}
    </section>
  )
}

function PeopleMap() {
  const { plan, edit, selected } = usePlan()
  const [box, room] = useSize()
  /** 막 이은 사이. 어떤 사이인지 바로 적게 한다. */
  const [made, setMade] = useState({ id: '', token: 0 })
  const people = active(plan.story.people)
  const byId = new Map(people.map((person) => [person.id, person]))
  const ties = plan.links.filter((link) => byId.has(link.a) && byId.has(link.b))

  const grow = Math.max(1, Math.sqrt(people.length / ROOMY), (CARD.width * 2) / Math.max(1, room.width))
  const field = { width: room.width * grow, height: room.height * grow }
  const within = (at: number, size: number, all: number): number => Math.max(0, Math.min(at, all - size))
  const nodes = people.map(({ id, x, y }) => ({ id, x: within((x / 100) * field.width - CARD.width / 2, CARD.width, field.width), y: within((y / 100) * field.height - CARD.height / 2, CARD.height, field.height) }))
  const percent = (at: number, size: number, all: number): number => Math.round(((within(at, size, all) + size / 2) / all) * 1000) / 10

  const link = (a: string, b: string): void => {
    let id = ''
    edit((before) => {
      const next = addLink(before, a, b)
      id = next.links.find((one) => (one.a === a && one.b === b) || (one.a === b && one.b === a))?.id ?? ''
      return next
    }, '인물 잇기')
    setMade((before) => ({ id, token: before.token + 1 }))
  }
  const note = (id: string, text: string): void => edit((before) => ({ ...before, links: before.links.map((one) => (one.id === id ? { ...one, note: text } : one)) }), '사이 적기')

  return (
    <div className="people-map" ref={box}>
      {room.width > 0 && (
        <NodeCanvas
          nodes={nodes}
          wires={ties.map(({ id, a, b }) => ({ id, a, b, className: a === selected || b === selected ? 'near' : '' }))}
          card={CARD}
          field={field}
          drop="person"
          markSize={{ width: 150, height: 28 }}
          onMove={(id, x, y) => edit((before) => updatePiece(before, 'person', id, { x: percent(x, CARD.width, field.width), y: percent(y, CARD.height, field.height) }), '자리 옮기기')}
          onLink={link}
          wireMark={(id) => {
            const tie = ties.find((one) => one.id === id)
            return tie && (
              <span className="tie" onClick={(event) => event.stopPropagation()}>
                <EditableText value={tie.note} placeholder="어떤 사이인가" focusToken={made.id === id ? made.token : 0} onCommit={(text) => note(id, text)} />
                <button className="cross" aria-label={`${tie.note || '이름 없는 사이'} 끊기`} title="끊기" onClick={() => edit((before) => removeLink(before, tie.a, tie.b), '사이 끊기')}>✕</button>
              </span>
            )
          }}
        >
          {(id) => {
            const person = byId.get(id)
            return person && (
              <div className="person-card">
                <Mark piece={{ ...person, icon: person.icon || 'person' }} size={34} />
                <div><b><PieceText kind="person" piece={person} field="name" placeholder="이름" /></b><p><PieceText kind="person" piece={person} field="want" placeholder="무엇을 원하나" /></p></div>
              </div>
            )
          }}
        </NodeCanvas>
      )}
    </div>
  )
}
