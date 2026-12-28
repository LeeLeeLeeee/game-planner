import { Fragment, useState, type MouseEvent } from 'react'
import { movePiece } from '../../shared/edit'
import { SCENE_KIND_LABELS } from '../../shared/genres'
import { josa, quoted } from '../../shared/korean'
import { activeUnits, playOrder } from '../../shared/level'
import { active, updatePiece } from '../../shared/pieces'
import { SCENE_KINDS, type Scene, type Seed, type Unit } from '../../shared/plan'
import { addPlanter, addSeed, dropSeed, plantIn, seedNeeds, type SeedField, type SeedNeed } from '../../shared/story'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { toggled } from '../detail/fields'
import { ChoiceChips } from '../detail/pickers'
import { usePlan } from '../plan/context'
import { ConfButton, Mark, PieceBox, PieceText } from '../plan/parts'
import { UnitPicture } from '../plan/UnitPicture'
import { useCarry, type Carry, type DropSpot } from '../ui/useCarry'
import { dropBefore } from '../ui/useReorder'

/** 이만큼 많아지면 카드를 좁힌다. */
const MANY = 10
const isBig = (scene: Scene): boolean => scene.kind === 'peak' || scene.kind === 'ending'

/** 장면 카드의 줄과 일어나는 레벨. 카드는 끌어서 차례를 바꾸거나 레벨에 놓는다. */
export function Scenes({ onFold }: { onFold: () => void }) {
  const { plan, add, edit } = usePlan()
  const scenes = active(plan.story.scenes)
  const needs = seedNeeds(plan)
  const words = scenes.reduce((sum, scene) => sum + scene.words, 0)

  const drop = (id: string, spot: DropSpot): void => {
    if (spot.group === 'scene-unit') {
      edit((before) => updatePiece(before, 'scene', id, { unit: spot.id }), '장면 위치 정하기')
      return
    }
    if (spot.group === 'seed-slot') {
      const [before, seed] = spot.id.split('|')
      if (id !== before) edit((now) => plantIn(now, id, before, seed), '복선 장면 정하기')
      return
    }
    const before = dropBefore(scenes.map((scene) => scene.id), id, spot.id)
    if (before !== undefined) edit((now) => movePiece(now, id, before), '순서 바꾸기')
  }
  const carry = useCarry(drop)
  const indexOf = (id: string | null): number => scenes.findIndex((scene) => scene.id === id)
  const markOf = (id: string): string => {
    if (carry.carried === id) return 'dragged'
    if (!carry.isOver('scene', id)) return ''
    return indexOf(carry.carried) < indexOf(id) ? 'drop-after' : 'drop-before'
  }

  return (
    <>
      <section className="scenes">
        <header className="story-head">
          <h2>장면 {scenes.length > 0 && <b>{scenes.length}</b>}</h2>
          <button className={`btn sm ${scenes.length ? '' : 'pri'}`} onClick={(event) => { event.stopPropagation(); add('scene') }}>{scenes.length ? '장면 추가' : '결말부터 적기'}</button>
          <AiButton target={{ do: 'add', kind: 'scene' }} name="이야기" label="후보 3개 보기" className="btn sm ai" />
          <span className="story-side">{words > 0 && <span>대사 총 <b>{words.toLocaleString()}자</b></span>}<button className="text-button" onClick={(event) => { event.stopPropagation(); onFold() }}>배경 한 줄로 접기</button></span>
        </header>
        {!scenes.length && <p className="dim-text scenes-empty">결말이나 클라이맥스를 먼저 적고, 그 전에 알려 줄 내용을 거꾸로 채워 보세요.</p>}
        {scenes.length > 0 && (
          <div className={`scene-line ${scenes.length > MANY ? 'many' : ''}`}>
            {scenes.map((scene) => {
              const mine = needs.get(scene.id) ?? []
              return (
                <div key={scene.id} className="scene-spot">
                  {mine.filter((need) => need.state === 'missing').map(({ seed }) => <SeedSlot key={seed.id} seed={seed} before={scene.id} carry={carry} />)}
                  <SceneCard scene={scene} needs={mine} mark={markOf(scene.id)} carry={carry} />
                </div>
              )
            })}
          </div>
        )}
        <AiDock at="story" />
      </section>
      {activeUnits(plan).length > 0 && <UnitStrip scenes={scenes} carry={carry} />}
      {carry.ghost}
    </>
  )
}

/** 아직 아무 장면도 안 심은 것. 장면을 새로 만들거나 있는 장면을 끌어다 놓는다. */
function SeedSlot({ seed, before, carry }: { seed: Seed; before: string; carry: Carry }) {
  const { create } = usePlan()
  const id = `${before}|${seed.id}`
  return (
    <div className={`seed-slot ${carry.isOver('seed-slot', id) ? 'drop-here' : ''}`} data-drop="seed-slot" data-drop-id={id} onClick={(event) => event.stopPropagation()}>
      <small>앞에 필요한 복선</small>
      <p>{seed.text || '무엇을 미리 알려야 하나요?'}</p>
      <button className="btn sm" onClick={() => create('scene', (plan) => addPlanter(plan, before, seed.id), '복선 장면 만들기')}>복선 장면 만들기</button>
      <small>또는 기존 장면을 끌어다 놓으세요</small>
    </div>
  )
}

function SceneCard({ scene, needs, mark, carry }: { scene: Scene; needs: SeedNeed[]; mark: string; carry: Carry }) {
  const { plan, set, edit, selected } = usePlan()
  const units = activeUnits(plan)
  const people = active(plan.story.people)
  const seeds = active(plan.story.seeds)
  const isOpen = selected === scene.id
  const home = units.find((unit) => unit.id === scene.unit)
  /** 카드 안에 펼친 고르기. */
  const [picking, setPicking] = useState<'kind' | 'unit' | null>(null)
  const toggle = (what: 'kind' | 'unit') => (event: MouseEvent): void => {
    event.stopPropagation()
    setPicking(picking === what ? null : what)
  }
  const putUnit = (unit: string | null): void => {
    setPicking(null)
    set('scene', scene.id, { unit })
  }
  const shownPeople = isOpen ? people : people.filter((person) => scene.people.includes(person.id))
  const late = needs.filter((need) => need.state === 'late')
  const warning = late.length || needs.some((need) => need.route)
  const bringForward = (planter: Scene): void => edit((before) => movePiece(before, planter.id, scene.id), '복선 장면 앞으로 옮기기')

  return (
    <PieceBox id={scene.id} className={`scene-card ${isBig(scene) ? 'big' : ''} ${warning ? 'late' : ''} ${mark}`} data-drop="scene" data-drop-id={scene.id} onPointerDown={(event) => carry.begin(event, scene.id, scene.title || '이름 없음', ['seed-slot', 'scene-unit', 'scene'])}>
      <div className="scene-top">
        <button className="pick-open" aria-label={`장면 종류: ${SCENE_KIND_LABELS[scene.kind]}`} aria-expanded={picking === 'kind'} title="눌러서 종류 고르기" onClick={toggle('kind')}>{SCENE_KIND_LABELS[scene.kind]}</button>
        <span onClick={(event) => event.stopPropagation()}><ConfButton kind="scene" piece={scene} /></span>
      </div>
      {picking === 'kind' && <div onClick={(event) => event.stopPropagation()}><ChoiceChips label="장면 종류" options={SCENE_KINDS.map((value) => ({ value, label: SCENE_KIND_LABELS[value] }))} value={scene.kind} onPick={(kind) => { setPicking(null); set('scene', scene.id, { kind }) }} /></div>}
      <PieceText className="scene-title" kind="scene" piece={scene} field="title" placeholder={scene.kind === 'ending' ? '어떻게 끝나나요?' : '무슨 일이 일어나나요?'} />
      <p><PieceText kind="scene" piece={scene} field="line" placeholder="한 줄 설명" /></p>
      {seeds.filter((seed) => scene.plants.includes(seed.id)).map((seed) => <SeedLine key={seed.id} scene={scene} field="plants" seed={seed} state="ok" />)}
      {needs.map(({ seed, state, route }) => (
        <Fragment key={seed.id}>
          <SeedLine scene={scene} field="needs" seed={seed} state={state} />
          {route && <div className="scene-late scene-route" role="alert" title={route}>{route} 경로에서 놓칠 수 있음</div>}
          {state === 'unplaced' && <small>장면 위치 미정</small>}
        </Fragment>
      ))}
      {late.map(({ seed, planter }) => planter && (
        <div key={seed.id} className="scene-late" role="alert" onClick={(event) => event.stopPropagation()}>
          <span>복선 장면 {quoted(planter.title || '이름 없음', '이', '가')} 이 장면보다 뒤에 있음</span>
          <button className="text-button" onClick={() => bringForward(planter)}>이 장면 앞으로 옮기기</button>
        </div>
      ))}
      {isOpen && <div className="seed-adds"><SeedPick scene={scene} field="plants" /><SeedPick scene={scene} field="needs" /></div>}
      {shownPeople.length > 0 && (
        <div className="scene-people">
          {shownPeople.map((person) => {
            const isIn = scene.people.includes(person.id)
            const picture = <Mark piece={{ ...person, icon: person.icon || 'person' }} size={18} />
            if (!isOpen) return <span key={person.id} title={person.name}>{picture}</span>
            return <button key={person.id} className={isIn ? 'on' : ''} aria-pressed={isIn} aria-label={`${person.name} 등장`} title={person.name} onClick={(event) => { event.stopPropagation(); set('scene', scene.id, { people: toggled(scene.people, person.id) }) }}>{picture}</button>
          })}
        </div>
      )}
      {picking === 'unit' && (
        <div className="unit-places" role="group" aria-label="장면 위치" onClick={(event) => event.stopPropagation()}>
          {units.map((unit) => <button key={unit.id} className={unit.id === scene.unit ? 'on' : ''} aria-pressed={unit.id === scene.unit} onClick={() => putUnit(unit.id)}><UnitPicture unit={unit} /><span>{unit.name || '이름 없음'}</span></button>)}
          <button className={home ? '' : 'on'} aria-pressed={!home} onClick={() => putUnit(null)}>미정</button>
        </div>
      )}
      <div className="scene-foot" onClick={(event) => event.stopPropagation()}>
        {units.length > 0 && (
          <button className={`pick-open ${!home && isBig(scene) ? 'bad-text' : ''}`} aria-label={`장면 위치: ${home ? home.name || '이름 없음' : '미정'}`} aria-expanded={picking === 'unit'} title={`눌러서 고르거나, 카드를 아래 ${josa(plan.words.unit, '으로', '로')} 끌어다 놓기`} onClick={toggle('unit')}>{home ? home.name || '이름 없음' : `${plan.words.unit} 미정`}</button>
        )}
        <label className="scene-words"><input type="number" min={0} step={10} aria-label="대사 분량" value={scene.words} onChange={(event) => {
          const words = event.target.valueAsNumber
          if (words >= 0) set('scene', scene.id, { words }, `words:${scene.id}`)
        }} />자</label>
      </div>
    </PieceBox>
  )
}

function SeedLine({ scene, field, seed, state }: { scene: Scene; field: SeedField; seed: Seed; state: SeedNeed['state'] }) {
  const { edit } = usePlan()
  const label = field === 'plants' ? '복선' : '필요'
  return (
    <div className={`seed-line ${field} ${state}`} onClick={(event) => event.stopPropagation()}>
      <b>{label}</b><PieceText kind="seed" piece={seed} field="text" placeholder="무엇을 알게 되나요?" />
      <button className="cross" aria-label={`${label} 「${seed.text}」 빼기`} title="빼기" onClick={() => edit((before) => dropSeed(before, scene.id, field, seed.id), `「${seed.text}」 빼기`)}>✕</button>
    </div>
  )
}

/** 심는 것이나 필요한 것을 새로 적거나, 이미 적은 것에서 고른다. */
function SeedPick({ scene, field }: { scene: Scene; field: SeedField }) {
  const { plan, edit, create } = usePlan()
  const [open, setOpen] = useState(false)
  const left = active(plan.story.seeds).filter((seed) => seed.text && !scene.plants.includes(seed.id) && !scene.needs.includes(seed.id))
  const label = field === 'plants' ? '복선 추가' : '필요한 정보 추가'
  const write = (): void => create('seed', (before) => addSeed(before, scene.id, field), label, true)
  const press = (event: MouseEvent): void => {
    event.stopPropagation()
    if (left.length) setOpen(!open)
    else write()
  }
  return (
    <>
      <button className="text-button" aria-expanded={left.length ? open : undefined} onClick={press}>+ {label}</button>
      {open && (
        <div className="choice-chips" role="group" aria-label={label} onClick={(event) => event.stopPropagation()}>
          <button className="unit-option on" onClick={() => { setOpen(false); write() }}>새로 적기</button>
          {left.map((seed) => <button key={seed.id} className="unit-option" onClick={() => { setOpen(false); edit((before) => addSeed(before, scene.id, field, seed.id).plan, label) }}>{seed.text}</button>)}
        </div>
      )}
    </>
  )
}

/** 겪는 차례로 늘어놓은 레벨. 장면을 끌어다 놓으면 거기서 일어난다. */
function UnitStrip({ scenes, carry }: { scenes: Scene[]; carry: Carry }) {
  const { plan } = usePlan()
  const { order, stuck } = playOrder(plan)
  const card = (unit: Unit) => {
    const mine = scenes.filter((scene) => scene.unit === unit.id).map((scene) => scene.title || '이름 없음')
    return (
      <PieceBox key={unit.id} id={unit.id} className={`strip-unit ${carry.isOver('scene-unit', unit.id) ? 'drop-here' : ''}`} data-drop="scene-unit" data-drop-id={unit.id} title={mine.join(', ')}>
        <UnitPicture unit={unit} />
        <b>{unit.name || '이름 없음'}</b>
        <small>{mine.length ? mine.slice(0, 2).join(', ') + (mine.length > 2 ? ` 외 ${mine.length - 2}개` : '') : '장면 없음'}</small>
      </PieceBox>
    )
  }
  return (
    <section className="unit-strip" aria-label="장면 배치">
      <p>{plan.words.unit}별 장면<small>장면을 {josa(plan.words.unit, '으로', '로')} 끌어다 놓으세요</small></p>
      <div className="strip-units">{[...order, ...stuck].map(card)}</div>
    </section>
  )
}
