import { AiDock } from '../ai/AiDock'
import { Workspace } from '../plan/Workspace'
import './story.css'

/** 이야기와 인물. */
export function StoryScreen() {
  return (
    <Workspace className="story">
      <AiDock at="story" />
    </Workspace>
  )
}
