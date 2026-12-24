import { useCallback, useState } from 'react'
import type { OpenResult } from '../shared/api'
import { PlanSession } from './plan/session'
import { PlanScreen } from './plan/PlanScreen'
import { StartScreen } from './start/StartScreen'

export function App(): React.JSX.Element {
  const [session, setSession] = useState<PlanSession | null>(null)

  const open = useCallback((result: OpenResult): string | null => {
    if (!result.ok) return result.reason
    setSession(new PlanSession(result.state, window.planner))
    return null
  }, [])

  if (!session) return <StartScreen onOpen={open} />
  return <PlanScreen key={session.folder} session={session} onHome={() => setSession(null)} />
}
