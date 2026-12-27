import { useMemo, useState } from 'react'
import { nameChanges } from '../../shared/personName'
import { usePlan } from './context'
import { kindLabel } from './kinds'

export function NameChanges({ from, to, close }: { from: string; to: string; close: () => void }) {
  const { plan, edit } = usePlan()
  const [index, setIndex] = useState(0)
  const [chosen, setChosen] = useState(new Set<string>())
  const { hits } = useMemo(() => nameChanges(plan, from, to), [plan, from, to])
  const at = Math.min(index, hits.length - 1)
  const hit = hits[at]
  if (!hit) return null
  const where = hit.where === '소개' || hit.where === '배경' || hit.where === '첫 장면' || hit.where === '관계' ? hit.where : kindLabel(plan, hit.where)
  const count = hits.filter((one) => chosen.has(one.key)).length
  const toggle = (): void => {
    const next = new Set(chosen)
    if (next.has(hit.key)) next.delete(hit.key)
    else next.add(hit.key)
    setChosen(next)
  }
  const apply = (): void => {
    edit((before) => nameChanges(before, from, to, chosen).next, '고른 문장의 인물 이름 바꾸기')
    close()
  }
  return (
    <aside className="name-changes" aria-label="예전 이름이 남은 문장">
      <b title={`${from} → ${to}`}>{from} → {to}</b>
      <button className="btn sm" aria-label="이전 문장" disabled={!at} onClick={() => setIndex(at - 1)}>‹</button>
      <span>{at + 1} / {hits.length}</span>
      <button className="btn sm" aria-label="다음 문장" disabled={at === hits.length - 1} onClick={() => setIndex(at + 1)}>›</button>
      <button className="sentence-choice" aria-pressed={chosen.has(hit.key)} onClick={toggle} title={`${hit.before} → ${hit.after}`}>
        <span>{chosen.has(hit.key) ? '✓ 선택함' : '선택'} · {where}</span>
        <span>{hit.before}<br />→ {hit.after}</span>
      </button>
      <button className="btn sm" onClick={() => setChosen(new Set(count === hits.length ? [] : hits.map((one) => one.key)))}>{count === hits.length ? '전체 해제' : '전체 선택'}</button>
      <button className="btn sm pri" disabled={!count} onClick={apply}>{count}개 바꾸기</button>
      <button className="cross" aria-label="문장 바꾸기 닫기" onClick={close}>✕</button>
    </aside>
  )
}
