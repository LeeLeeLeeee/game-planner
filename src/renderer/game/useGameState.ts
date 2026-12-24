import { useCallback, useEffect, useMemo, useState } from 'react'
import type { GameLink, GameResult, KnownGame, OpenAppResult } from '../../shared/game'
import { compareGame, gameLinkOf } from '../../shared/match'
import type { Plan } from '../../shared/plan'
import type { GameContextValue } from './context'

const keyOf = ({ folder, id, library }: GameLink): string => JSON.stringify([folder, id, library])
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** 이은 게임을 읽고, 바뀌면 다시 받는다. 견주는 것은 화면에 보이는 기획으로 바로 센다. */
export function useGameState(plan: Plan, say: (text: string) => void): GameContextValue {
  const [games, setGames] = useState<KnownGame[] | null>(null)
  const [read, setRead] = useState<{ key: string; result: GameResult } | null>(null)
  const [turn, setTurn] = useState(0)
  const [opening, setOpening] = useState<GameContextValue['opening']>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    const put = (next: KnownGame[]): void => {
      if (live) setGames(next)
    }
    void window.planner.games().then(put, () => put([]))
    const off = window.planner.onGamesChanged(put)
    return () => {
      live = false
      off()
    }
  }, [])

  const found = gameLinkOf(plan, games ?? [])
  const key = found ? keyOf(found) : ''
  // 기획을 고칠 때마다 새 객체가 오므로, 가리키는 게임이 같으면 같은 것으로 둔다.
  const link = useMemo(() => found, [key])

  useEffect(() => {
    if (!link) return
    let live = true
    const put = (result: GameResult): void => {
      if (live) setRead({ key, result })
    }
    const off = window.planner.onGameChanged((change) => {
      if (keyOf(change.link) === key) put(change.result)
    })
    void window.planner.readGame(link).then(put, (error: unknown) => put({ ok: false, reason: reasonOf(error) }))
    return () => {
      live = false
      off()
    }
  }, [link, key, turn])

  const result = read?.key === key ? read.result : null
  const game = result?.ok ? result.game : null
  const view = useMemo(() => (game ? compareGame(plan, game) : null), [plan, game])

  const run = useCallback(async (app: 'aixel' | 'workbench', call: () => Promise<OpenAppResult>): Promise<boolean> => {
    say('')
    setProblem(null)
    setOpening(app)
    const answer = await call().catch((error: unknown): OpenAppResult => ({ status: 'failed', reason: reasonOf(error) }))
    setOpening(null)
    if (answer.status === 'failed') {
      setProblem(answer.reason)
      return false
    }
    say(answer.message)
    return true
  }, [say])

  return {
    games, link, game, failed: result && !result.ok ? result.reason : null, view, reload: () => setTurn((before) => before + 1), opening, problem, setProblem,
    openAixel: (request) => run('aixel', () => window.planner.openAixel(request)),
    openWorkbench: (request) => run('workbench', () => window.planner.openWorkbench(request))
  }
}
