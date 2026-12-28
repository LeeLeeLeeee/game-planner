import { useState } from 'react'
import { addShape, changeShape, keepShape } from '../../shared/shapes'
import { mainGenre, SHAPE_INFO } from '../../shared/genres'
import { josa, minutesText } from '../../shared/korean'
import { activeUnits, levelMinutes, levelTimeText, reachableWith, saidMinutes, seasonalItems } from '../../shared/level'
import { active, findPiece } from '../../shared/pieces'
import { SHAPES, type Shape } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { AiDock } from '../ai/AiDock'
import { BesideDetail } from '../detail/BesideDetail'
import { usePlan } from '../plan/context'
import { Lead } from '../plan/Lead'
import { ForkCurve } from '../score/ForkCurve'
import { branchFloors } from '../score/forkLayout'
import { ScoreCurve } from '../score/ScoreCurve'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'
import { DaysShape } from './DaysShape'
import { ForkShape } from './ForkShape'
import { FreeShape } from './FreeShape'
import { GainStrip } from './GainStrip'
import { RegionsShape } from './RegionsShape'
import { RoomsShape } from './RoomsShape'
import { StagesShape } from './StagesShape'
import { TimeShape } from './TimeShape'
import { UnitTray } from './UnitTray'

/** 레벨과 난이도: 위는 고른 모양, 아래는 긴장 곡선. 모든 모양이 같은 단위를 함께 쓴다. */
export function LevelScreen() {
  const { plan, selected, linking, addUnit, shape, shapeAt, setShapeAt, select } = usePlan()
  // 얻는 순서에서 몇 개까지 얻었다고 볼지. null이면 모두 밝힌다.
  const [reached, setReached] = useState<number | null>(null)
  const units = activeUnits(plan)
  const showShape = units.length > 0 || (shape === 'days' && seasonalItems(plan).length > 0)
  const branches = branchFloors(plan, shape)
  const said = saidMinutes(plan)
  const made = levelMinutes(plan)
  const isOff = said > 0 && made > 0 && Math.abs(said - made) / said > 0.2
  const abilities = active(plan.look.actions).filter((action) => action.ability)
  const lit = shape === 'rooms' && reached !== null ? reachableWith(plan, new Set(abilities.slice(0, reached).map((action) => action.id))) : null
  const selectedRef = selected ? findPiece(plan, selected) : null

  return (
    <main className={`level ${linking ? 'linking' : ''}`}>
      <Lead />
      <header className="level-head">
        <div className="segments" role="group" aria-label="레벨 구조">
          {plan.level.shapes.map((one, at) => <button key={one} className={at === shapeAt ? 'on' : ''} aria-pressed={at === shapeAt} onClick={() => setShapeAt(at)}><Icon name={one} size={16} />{SHAPE_INFO[one].label}</button>)}
        </div>
        <Popover className="shape-menu" buttonClass="btn sm" label="구조 바꾸기">{(close) => <ShapeMenu close={close} />}</Popover>
        <button className="btn sm" onClick={() => addUnit(selectedRef?.kind === 'unit' ? selected : null)}>{plan.words.unit} 추가</button>
        <AiButton target={{ do: 'add', kind: 'unit', after: selectedRef?.kind === 'unit' ? selected : null, shape }} name={plan.words.unit} />
        <p className={isOff ? 'bad-text' : 'spec'}>{said ? `소개에 적은 시간 ${minutesText(said)}, 현재 ${levelTimeText(plan, made)}` : `${plan.words.unit} ${units.length}개, ${levelTimeText(plan, made)}`}</p>
      </header>
      <AiDock at="level" />
      <div className="level-body" onClick={() => select(null)}>
        <div className="shape-area">
          {branches ? <ForkCurve columns={branches} map /> : showShape ? <ShapeView shape={shape} lit={lit} /> : <NoUnits />}
          {shape === 'rooms' && units.length > 0 && <GainStrip reached={reached} onReach={setReached} />}
        </div>
        {branches ? <div className="fork-side">
          {(selectedRef?.kind === 'unit' || selectedRef?.kind === 'scene') && <BesideDetail docked />}
          <UnitTray />
        </div> : units.length > 0 && <UnitTray />}
      </div>
      {!branches && units.length > 0 && <ScoreCurve shape={shape} lit={lit} />}
      {!branches && selectedRef && selectedRef.kind !== 'unit' && selectedRef.kind !== 'day' && <BesideDetail />}
    </main>
  )
}

function ShapeView({ shape, lit }: { shape: Shape; lit: ReadonlySet<string> | null }) {
  switch (shape) {
    case 'time': return <TimeShape />
    case 'stages': return <StagesShape />
    case 'fork': return <ForkShape />
    case 'regions': return <RegionsShape />
    case 'days': return <DaysShape />
    case 'rooms': return <RoomsShape lit={lit} />
    case 'free': return <FreeShape />
  }
}

function NoUnits() {
  const { plan, shape, addUnit } = usePlan()
  return (
    <div className="no-units">
      <h2>{SHAPE_INFO[shape].label}. {SHAPE_INFO[shape].line}</h2>
      <p>먼저 정할 것</p>
      <ol>{mainGenre(plan).questions.map((question) => <li key={question}>{question}</li>)}</ol>
      <button className="btn pri" onClick={(event) => { event.stopPropagation(); addUnit(null) }}>첫 {josa(plan.words.unit, '을', '를')} 적기</button>
      <p className="dim-text">이름을 적고 Enter를 누르면 다음 항목을 이어서 적을 수 있습니다.</p>
    </div>
  )
}

function ShapeMenu({ close }: { close: () => void }) {
  const { plan, edit, shape, shapeAt, setShapeAt, say } = usePlan()
  const { shapes } = plan.level
  const count = activeUnits(plan).length
  const pick = (next: Shape): void => {
    const already = shapes.indexOf(next)
    close()
    if (already >= 0) {
      setShapeAt(already)
      return
    }
    edit((before) => changeShape(before, shapeAt === 1 ? 1 : 0, next), '레벨 구조 바꾸기')
    say(`「${SHAPE_INFO[next].label}」 구조로 바꿨습니다. ${josa(plan.words.unit, '은', '는')} ${count}개 그대로 있습니다`)
  }
  const useBoth = (): void => {
    const second = SHAPES.find((one) => !shapes.includes(one))
    if (!second) return
    edit((before) => addShape(before, second), '두 구조 함께 쓰기')
    setShapeAt(1)
  }
  const keep = (): void => {
    edit((before) => keepShape(before, shape), '구조 하나만 남기기')
    setShapeAt(0)
  }
  return (
    <>
      <h3>레벨 구조</h3>
      <p className="dim-text">구조를 바꿔도 적어 둔 {plan.words.unit} {count}개는 그대로 남습니다.</p>
      <div className="shape-grid">
        {SHAPES.map((one) => (
          <button key={one} className={one === shape ? 'on' : ''} aria-pressed={one === shape} onClick={() => pick(one)}>
            <Icon name={one} size={30} /><b>{SHAPE_INFO[one].label}</b><span>{SHAPE_INFO[one].line}</span>
            {mainGenre(plan).shape === one && <em>이 장르에 추천</em>}
          </button>
        ))}
      </div>
      {shapes.length < 2 ? <button className="btn sm" onClick={useBoth}>두 구조 함께 쓰기</button> : <button className="btn sm" onClick={keep}>현재 구조만 남기기</button>}
    </>
  )
}
