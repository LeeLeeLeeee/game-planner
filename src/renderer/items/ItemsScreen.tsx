import { AiDock } from '../ai/AiDock'
import { Workspace } from '../plan/Workspace'
import './items.css'

/** 아이템과 적. */
export function ItemsScreen() {
  return (
    <Workspace className="items">
      <AiDock at="items" />
    </Workspace>
  )
}
