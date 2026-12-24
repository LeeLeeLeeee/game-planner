import { active } from '../../shared/pieces'
import { AiDock } from '../ai/AiDock'
import { usePlan } from '../plan/context'
import { useFold } from '../plan/useFold'
import { Workspace } from '../plan/Workspace'
import { EditableText } from '../ui/EditableText'
import { People } from './People'
import { Scenes } from './Scenes'
import './story.css'

/** 이야기와 인물: 장면의 줄, 일어나는 레벨, 인물의 관계. 이야기를 접은 게임은 배경 한 줄과 인물만 보인다. */
export function StoryScreen() {
  const [folded, toggle] = useFold('story')
  return (
    <Workspace className="story">
      {folded ? <Backdrop onOpen={toggle} /> : <Scenes onFold={toggle} />}
      <People />
    </Workspace>
  )
}

function Backdrop({ onOpen }: { onOpen: () => void }) {
  const { plan, edit } = usePlan()
  const count = active(plan.story.scenes).length
  return (
    <section className="story-backdrop">
      <header className="story-head"><h2>배경 한 줄</h2><button className="btn sm" onClick={(event) => { event.stopPropagation(); onOpen() }}>이야기 펴기</button></header>
      <p className="backdrop-text"><EditableText value={plan.story.backdrop} placeholder="왜 이런 일이 벌어지나" onCommit={(backdrop) => edit((before) => ({ ...before, story: { ...before.story, backdrop } }), '배경 한 줄')} /></p>
      <p className="dim-text">{count ? `적어 둔 장면 ${count}개는 접혀 있습니다. 펴면 그대로 나옵니다.` : '한 줄이면 충분한 게임도 많습니다. 장면을 차례로 놓고 싶을 때 펴세요.'}</p>
      <AiDock at="story" />
    </section>
  )
}
