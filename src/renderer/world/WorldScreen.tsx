import { AiDock } from '../ai/AiDock'
import { Workspace } from '../plan/Workspace'
import './world.css'

/** 세계관. */
export function WorldScreen() {
  return (
    <Workspace className="world">
      <AiDock at="world" />
    </Workspace>
  )
}
