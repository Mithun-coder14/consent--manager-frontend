import Icon from './Icon'

const RISK_BADGE = { High: 'badge-red', Medium: 'badge-amber', Low: 'badge-green' }

export default function AiSummary({ summary }) {
  if (!summary) return null
  const concerns = (summary.key_concerns || []).filter(Boolean)

  return (
    <div className="card" style={{ background: 'var(--surface-sunk)', boxShadow: 'none', marginBottom: 16 }}>
      <div className="row-between" style={{ marginBottom: 10 }}>
        <span className="row small" style={{ gap: 6, fontWeight: 600 }}><Icon name="sparkle" size={16} /> In plain English</span>
        {summary.risk_level && (
          <span className={`badge ${RISK_BADGE[summary.risk_level] || 'badge-grey'}`}>{summary.risk_level} risk</span>
        )}
      </div>
      <p style={{ fontSize: 14.5, color: 'var(--text-dim)' }}>{summary.summary}</p>
      {concerns.length > 0 && (
        <>
          <p className="small" style={{ fontWeight: 600, marginTop: 12, marginBottom: 6 }}>Worth a closer look</p>
          <ul style={{ paddingLeft: 18, fontSize: 14, color: 'var(--text-dim)' }} className="stack-8">
            {concerns.map(c => <li key={c}>{c}</li>)}
          </ul>
        </>
      )}
      <p className="tiny muted" style={{ marginTop: 12 }}>AI can make mistakes. Always read the full document.</p>
    </div>
  )
}
