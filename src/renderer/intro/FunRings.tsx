import { putBack, takeOut } from '../../shared/edit'
import { loopLinks, type LoopCell } from '../../shared/intro'
import { removeLink } from '../../shared/links'
import { active, pieceName, type PieceRef } from '../../shared/pieces'
import { LOOP_PARTS, type Loop, type LoopPart } from '../../shared/plan'
import { AiButton } from '../ai/AiButton'
import { arrowOn, centerY, pointOn, ringsFor } from '../board/rings'
import { usePlan } from '../plan/context'
import { RefMark } from '../plan/LinkChips'
import { ConfButton, PieceBox, PieceText } from '../plan/parts'
import type { Carry } from '../ui/useCarry'
import { useSize } from '../ui/useSize'
import { IntroLine, LOOP_ASKS } from './IntroLine'

const RINGS = ringsFor('loop')
const CY = centerY('loop')
/** 칸 아래에 바로 보이는 이은 것의 수. */
const SHOWN = 2

export const cellKey = ({ loop, part }: LoopCell): string => `${part}:${loop}`
export function cellOf(key: string): LoopCell | null {
  const part = LOOP_PARTS.find((one) => key.startsWith(`${one}:`))
  return part ? { part, loop: key.slice(part.length + 1) } : null
}

interface Props { carry: Carry; cell: LoopCell | null; onCell: (cell: LoopCell) => void }

/** 되풀이되는 재미: 몇 초, 한 판, 며칠을 겹친 원. 칸을 끌면 자리가 바뀌고, 오른쪽의 것을 칸에 놓으면 이어진다. */
export function FunRings({ carry, cell, onCell }: Props) {
  const { plan, near } = usePlan()
  const [box, size] = useSize()
  const loops = active(plan.intro.loops).slice(0, RINGS.length)
  const aspect = size.width ? size.height / size.width : 0.6
  return (
    <div className="fun">
      <div className="rings loop" ref={box}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {loops.map((loop, i) => <ellipse key={loop.id} className={`ring r${i} ${loop.conf} ${near(loop.id)}`} cx="50" cy={CY} rx={RINGS[i].rx} ry={RINGS[i].ry} vectorEffect="non-scaling-stroke" />).reverse()}
        </svg>
        <div className="hub"><small>기획 원칙 <AiButton target={{ do: 'pillar' }} name="기획 원칙" /></small><IntroLine field="pillar" placeholder="꼭 지킬 원칙은?" label="기획 원칙" /></div>
        {loops.map((loop, i) => LOOP_PARTS.map((part, at) => {
          const spot = pointOn(RINGS[i], CY, RINGS[i].angles[at])
          const arrow = arrowOn(RINGS[i], CY, RINGS[i].angles[at] + (at === 2 ? 62 : 59), aspect)
          return (
            <div className="ring-part" key={part}>
              <Cell loop={loop} part={part} at={i} style={{ left: `${spot.x}%`, top: `${spot.y}%` }} carry={carry} isOn={cell?.loop === loop.id && cell.part === part} onCell={onCell} />
              <i className={`arrow r${i} ${near(loop.id)}`} style={{ left: `${arrow.x}%`, top: `${arrow.y}%`, transform: `translate(-50%, -50%) rotate(${arrow.turn}deg)` }} />
            </div>
          )
        }))}
      </div>
      <Whys loops={loops} />
    </div>
  )
}

interface CellProps { loop: Loop; part: LoopPart; at: number; style: React.CSSProperties; carry: Carry; isOn: boolean; onCell: (cell: LoopCell) => void }

function Cell({ loop, part, at, style, carry, isOn, onCell }: CellProps) {
  const { plan, connections, select, linking } = usePlan()
  const pick = (): void => {
    onCell({ loop: loop.id, part })
    select(isOn ? null : loop.id)
  }
  const key = cellKey({ loop: loop.id, part })
  const linked = loopLinks(plan, connections, loop.id)[part]
  return (
    <div className={`fun-cell r${at}`} style={style} data-drop="loop-cell" data-drop-id={key}>
      <PieceBox id={loop.id} isOn={!linking && isOn} onPress={linking ? undefined : pick} className={`node ${isOn ? 'on' : ''} ${carry.isOver('loop-cell', key) ? 'drop-here' : ''} ${carry.carried === key ? 'dragged' : ''}`} onPointerDown={(event) => carry.begin(event, key, loop[part] || LOOP_ASKS[part], ['loop-cell'])}>
        <i className="grip" title="끌어서 다른 칸과 바꾸기" aria-hidden="true" />
        {part === 'act' && <small>{loop.tag}</small>}
        <PieceText kind="loop" piece={loop} field={part} placeholder={LOOP_ASKS[part]} />
      </PieceBox>
      {linked.length > 0 && <CellLinks loop={loop.id} refs={linked} />}
    </div>
  )
}

function CellLinks({ loop, refs }: { loop: string; refs: PieceRef[] }) {
  const { edit, press } = usePlan()
  return (
    <div className="cell-links">
      {refs.slice(0, SHOWN).map((ref) => {
        const name = pieceName(ref)
        return (
          <span key={ref.piece.id} className="cell-link">
            <button title={name} onClick={(event) => { event.stopPropagation(); press(ref.piece.id) }}><RefMark item={ref} size={12} /><span>{name}</span></button>
            <button className="cross" aria-label={`${name} 끊기`} title="끊기" onClick={(event) => { event.stopPropagation(); edit((before) => removeLink(before, loop, ref.piece.id), `「${name}」 끊기`) }}>✕</button>
          </span>
        )
      })}
      {refs.length > SHOWN && <span className="cell-more" title={refs.slice(SHOWN).map(pieceName).join(', ')}>+{refs.length - SHOWN}</span>}
    </div>
  )
}

/** 고리마다 해 봤는지와 또 하고 싶은 까닭. 그 아래에 아직 모르는 것을 해 보는 길. */
function Whys({ loops }: { loops: Loop[] }) {
  const { plan, connections, press, edit, select } = usePlan()
  const missing = plan.intro.loops.filter((loop) => loop.out)
  return (
    <div className="whys">
      {loops.map((loop, i) => {
        const { whole } = loopLinks(plan, connections, loop.id)
        return (
          <PieceBox key={loop.id} id={loop.id} className={`why r${i}`}>
            <div className="why-top"><b><PieceText kind="loop" piece={loop} field="tag" placeholder="반복 주기" /></b><button className="text-button" onClick={(event) => { event.stopPropagation(); select(null); edit((before) => takeOut(before, loop.id), `「${loop.tag}」 루프 빼기`) }}>이 루프 빼기</button><ConfButton kind="loop" piece={loop} /></div>
            <p><PieceText kind="loop" piece={loop} field="why" placeholder="왜 다시 하고 싶을까요?" /></p>
            {whole.length > 0 && <p className="why-links">연결 {whole.map((ref) => <button key={ref.piece.id} onClick={(event) => { event.stopPropagation(); press(ref.piece.id) }}>{pieceName(ref)}</button>)}</p>}
          </PieceBox>
        )
      })}
      {missing.map((loop) => (
        <p key={loop.id} className="no-loop"><span>「{loop.tag || '이름 없음'}」 루프는 이 게임에서 뺌</span><button className="text-button" onClick={(event) => { event.stopPropagation(); edit((before) => putBack(before, loop.id), `「${loop.tag}」 루프 되살리기`) }}>되살리기</button></p>
      ))}
      <Trial />
    </div>
  )
}

function Trial() {
  const { plan } = usePlan()
  const { unknown, test, tested } = plan.intro
  return (
    <div className="trial" onClick={(event) => event.stopPropagation()}>
      <header className="zone-head"><h2>테스트로 확인할 것</h2><AiButton target={{ do: 'intro', fields: ['unknown', 'test'] }} name="테스트로 확인할 것" /></header>
      <ol>
        <li className={unknown ? 'has' : ''}><IntroLine field="unknown" placeholder="재미있을지 확신이 안 드는 부분은?" label="가장 걱정되는 점" /></li>
        <li className={test ? 'has' : ''}><small>테스트 방법</small><IntroLine field="test" placeholder="가장 간단하게 확인할 방법은?" label="테스트 방법" /></li>
        <li className={tested ? 'has done' : ''}><small>{tested ? '테스트 결과' : '테스트 전'}</small><IntroLine field="tested" placeholder="테스트한 뒤 결과를 적어 주세요" label="테스트 결과" /></li>
      </ol>
    </div>
  )
}
