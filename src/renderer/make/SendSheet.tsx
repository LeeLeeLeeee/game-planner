import type { HandoffSummary, SummaryRow } from '../../shared/handoffSummary'
import { Sheet } from '../ui/Sheet'

/** 보내면 그대로 적용할 것, Workbench에서 고를 것, 직접 만들어야 하는 것. */
export function SummaryList({ summary: { apply, choose, stay } }: { summary: HandoffSummary }) {
  return (
    <div className="send-list">
      <Group title="그대로 적용할 값" rows={apply} />
      <Group title="Workbench에서 고를 값" rows={choose} />
      <Group title="아직 자동으로 만들 수 없는 것" rows={stay} />
    </div>
  )
}

function Group({ title, rows }: { title: string; rows: SummaryRow[] }) {
  if (!rows.length) return null
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <dl>{rows.map(({ what, detail }, i) => <div key={i}><dt>{what}</dt><dd>{detail}</dd></div>)}</dl>
    </section>
  )
}

export function SendSheet({ summary, onClose, onSend }: { summary: HandoffSummary; onClose: () => void; onSend: () => void }) {
  return (
    <Sheet title="제작으로 보내기" onClose={onClose}>
      <SummaryList summary={summary} />
      <footer className="sheet-foot">
        <span className="dim-text">Workbench에서 한 번 더 확인한 뒤 적용합니다.</span>
        <button className="btn" onClick={onClose}>취소</button>
        <button className="btn pri" onClick={onSend}>제작으로 보내기</button>
      </footer>
    </Sheet>
  )
}
