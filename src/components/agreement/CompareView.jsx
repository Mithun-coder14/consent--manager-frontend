import { useEffect, useMemo, useState } from 'react'
import { diffWords } from 'diff'
import { loadDocument } from '../../docUpload'
import { extractText } from '../../extractText'
import { compareVersions } from '../../groq'
import { friendlyError, formatDate } from '../../lexchain'

const MAX_COMPARE_CHARS = 40000

function CompareView({ agreementId, versions, fromIndex, toIndex, docInvite, onClose }) {
  const [texts, setTexts] = useState(null)
  const [error, setError] = useState(null)
  const [ai, setAi] = useState(null)
  const [aiBusy, setAiBusy] = useState(false)

  const from = versions[fromIndex]
  const to = versions[toIndex]

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [bufA, bufB] = await Promise.all([
          loadDocument(from.ipfsCID, agreementId, docInvite),
          loadDocument(to.ipfsCID, agreementId, docInvite),
        ])
        const [textA, textB] = await Promise.all([extractText(bufA), extractText(bufB)])
        if (!cancelled) {
          setTexts({ a: textA.slice(0, MAX_COMPARE_CHARS), b: textB.slice(0, MAX_COMPARE_CHARS) })
        }
      } catch (err) {
        if (!cancelled) setError(friendlyError(err))
      }
    })()
    return () => { cancelled = true }
  }, [agreementId, from.ipfsCID, to.ipfsCID])

  const parts = useMemo(() => (texts ? diffWords(texts.a, texts.b) : []), [texts])
  const changed = parts.filter(p => p.added || p.removed).length

  const explain = async () => {
    setAiBusy(true)
    try {
      setAi(await compareVersions(texts.a, texts.b))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setAiBusy(false)
    }
  }

  return (
    <div className="card card-glow" style={{ marginTop: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px' }}>
        <p className="section-title" style={{ marginBottom: 0 }}>
          Version {fromIndex + 1} → Version {toIndex + 1}
        </p>
        <button className="btn btn-outline" style={{ padding: '4px 12px', fontSize: '12px' }} onClick={onClose}>Close</button>
      </div>

      {error && <div className="tx-status error" style={{ marginBottom: '12px' }}><span>❌</span><span style={{ fontSize: '12px' }}>{error}</span></div>}
      {!texts && !error && <p className="pulse" style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Decrypting and comparing both versions...</p>}

      {texts && (
        <>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '10px' }}>
            {changed === 0 ? 'No text differences found.' : `${changed} changes · `}
            <span className="diff-del">&nbsp;removed&nbsp;</span> <span className="diff-add">&nbsp;added&nbsp;</span>
          </p>

          <div className="comparison-grid" style={{ marginTop: 0 }}>
            <div>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                VERSION {fromIndex + 1} · {from.note} · {formatDate(from.proposedAt)}
              </p>
              <div className="diff-pane">
                {parts.filter(p => !p.added).map((p, i) => (
                  <span key={i} className={p.removed ? 'diff-del' : ''}>{p.value}</span>
                ))}
              </div>
            </div>
            <div>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px' }}>
                VERSION {toIndex + 1} · {to.note} · {formatDate(to.proposedAt)}
              </p>
              <div className="diff-pane">
                {parts.filter(p => !p.removed).map((p, i) => (
                  <span key={i} className={p.added ? 'diff-add' : ''}>{p.value}</span>
                ))}
              </div>
            </div>
          </div>

          <button className="btn btn-outline" style={{ width: '100%', marginTop: '12px' }} onClick={explain} disabled={aiBusy}>
            {aiBusy ? <span className="pulse">🤖 Analysing changes...</span> : '🤖 Explain what changed'}
          </button>

          {ai && (
            <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', background: 'var(--purple-dim)' }}>
              <p style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: '1.6', marginBottom: '8px' }}>{ai.summary}</p>
              <span className={`badge ${ai.risk_change === 'Increased' ? 'badge-red' : ai.risk_change === 'Decreased' ? 'badge-green' : 'badge-purple'}`}>
                Risk: {ai.risk_change}
              </span>
              {[['Added', ai.added], ['Removed', ai.removed], ['Modified', ai.modified]].map(([label, list]) =>
                list?.length ? (
                  <div key={label} style={{ marginTop: '10px' }}>
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{label.toUpperCase()}</p>
                    {list.map((item, i) => <p key={i} style={{ fontSize: '12px', color: 'var(--text-dim)' }}>• {item}</p>)}
                  </div>
                ) : null
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default CompareView