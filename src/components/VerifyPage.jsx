import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAgreementData } from './agreement/useAgreementData'
import { generateContentHash } from '../pinata'
import { downloadCertificate } from '../certificate'
import { LEXCHAIN_ADDRESS, EXPLORER_URL } from '../contracts/config'
import { STATUS, VERSION_STATUS, typeLabel, isZero, formatDate, formatDateTime, friendlyError } from '../lexchain'

const isBytes32 = (v) => /^0x[0-9a-fA-F]{64}$/.test(v || '')

function LookupForm() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const valid = isBytes32(value.trim())
  return (
    <div className="card" style={{ maxWidth: '560px', margin: '0 auto' }}>
      <p style={{ fontSize: '18px', fontWeight: '700', marginBottom: '6px' }}>🔍 Verify an agreement</p>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '14px' }}>
        Paste the agreement ID from a LexChain certificate, or scan its QR code.
      </p>
      <input className="input" placeholder="0x..." value={value} onChange={e => setValue(e.target.value)}
        style={{ fontFamily: 'monospace', marginBottom: '10px' }} />
      <button className="btn btn-primary" style={{ width: '100%' }} disabled={!valid} onClick={() => navigate(`/verify/${value.trim()}`)}>
        Look up
      </button>
    </div>
  )
}

function VerifyResult({ id }) {
  const data = useAgreementData(id)
  const [check, setCheck] = useState(null) // { status: 'checking' | 'match' | 'nomatch', versionIndex, fileName }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (data.notFound) {
    return <div className="empty-state"><div className="icon">🔍</div><p>No agreement with this ID exists on LexChain.</p></div>
  }
  if (data.loading) {
    return <div className="empty-state"><p className="pulse">Reading the blockchain...</p></div>
  }

  const { a, parties, versions, members, sigs, acks } = data
  const status = Number(a.status)
  const currentIndex = Number(a.currentVersion)
  const signedCount = sigs ? sigs.filter(s => Number(s) > 0).length : 0

  const verifyFile = async (file) => {
    if (!file) return
    setError(null)
    setCheck({ status: 'checking', fileName: file.name })
    try {
      const hash = (await generateContentHash(file)).toLowerCase()
      const versionIndex = versions.findIndex(v => v.contentHash.toLowerCase() === hash)
      setCheck({ status: versionIndex >= 0 ? 'match' : 'nomatch', versionIndex, fileName: file.name })
    } catch (err) {
      setError(friendlyError(err))
      setCheck(null)
    }
  }

  const certificate = async () => {
    setBusy(true)
    try { await downloadCertificate({ id, ...data }) } catch (err) { setError(friendlyError(err)) } finally { setBusy(false) }
  }

  const matched = check?.status === 'match' ? versions[check.versionIndex] : null
  const matchedInForce = matched && (Number(matched.status) === 2 || Number(matched.status) === 5)

  return (
    <div style={{ maxWidth: '720px', margin: '0 auto' }}>
      <div className="card card-glow" style={{ marginBottom: '16px' }}>
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '6px' }}>PUBLIC BLOCKCHAIN RECORD</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '10px' }}>
          <p style={{ fontSize: '18px', fontWeight: '700' }}>{a.title}</p>
          <span className={`badge ${STATUS[status]?.badge}`}>{STATUS[status]?.label}</span>
        </div>
        {[
          ['Type', typeLabel(a.agreementType)],
          ['Created', formatDate(a.createdAt)],
          ['In force since', formatDate(a.activatedAt)],
          ['Ends', formatDate(a.endDate)],
          ['Signatures (current version)', `${signedCount} of ${parties.length}`],
          ['Current version', `${currentIndex + 1} of ${versions.length}`],
        ].map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{k}</span>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)', textAlign: 'right' }}>{v}</span>
          </div>
        ))}
        <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" style={{ flex: 1, minWidth: '160px' }} onClick={certificate} disabled={busy}>
            {busy ? <span className="pulse">⏳ Building PDF...</span> : '📜 Download certificate'}
          </button>
          <a className="btn btn-outline" style={{ flex: 1, minWidth: '160px', textDecoration: 'none' }}
            href={`${EXPLORER_URL}/address/${LEXCHAIN_ADDRESS}`} target="_blank" rel="noopener noreferrer">
            View on explorer ↗
          </a>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '16px' }}>
        <p className="section-title">Check a document</p>
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
          Select the document you were given. Its fingerprint is calculated <strong>in your browser</strong> and compared with the blockchain — the file is never uploaded.
        </p>
        <div className="upload-area" onClick={() => document.getElementById('verifyFile').click()}>
          <input id="verifyFile" type="file" style={{ display: 'none' }} onChange={e => verifyFile(e.target.files[0])} />
          <p style={{ fontSize: '28px' }}>📄</p>
          <p style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Click to choose a document</p>
        </div>

        {check?.status === 'checking' && <p className="pulse" style={{ fontSize: '13px', marginTop: '12px' }}>Calculating fingerprint...</p>}

        {check?.status === 'match' && (
          <div className="tx-status success" style={{ marginTop: '12px' }}>
            <span>✅</span>
            <span style={{ fontSize: '13px' }}>
              <strong>Genuine.</strong> "{check.fileName}" exactly matches <strong>version {check.versionIndex + 1}</strong> ({VERSION_STATUS[Number(matched.status)]}).
              {check.versionIndex !== currentIndex && ' Note: this is not the current version.'}
              {!matchedInForce && ' This version was never signed by all parties.'}
            </span>
          </div>
        )}

        {check?.status === 'nomatch' && (
          <div className="tx-status error" style={{ marginTop: '12px' }}>
            <span>⚠️</span>
            <span style={{ fontSize: '13px' }}>
              <strong>No match.</strong> "{check.fileName}" does not match any version of this agreement. It may have been edited, re-saved, or be a different document.
            </span>
          </div>
        )}
        {error && <div className="tx-status error" style={{ marginTop: '12px' }}><span>❌</span><span style={{ fontSize: '12px' }}>{error}</span></div>}
      </div>

      <div className="card" style={{ marginBottom: '16px' }}>
        <p className="section-title">Parties</p>
        {parties.map((p, i) => {
          const signedAt = sigs ? Number(sigs[i]) : 0
          return (
            <div key={i} className="panel-row">
              <div>
                <p style={{ fontSize: '13px', fontWeight: '600' }}>{p.name}{i === 0 ? ' · creator' : ''}</p>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  {isZero(p.wallet) ? 'Invite not accepted' : `${p.wallet.slice(0, 10)}...${p.wallet.slice(-6)}`}
                </p>
              </div>
              <span className={`badge ${signedAt > 0 ? 'badge-green' : 'badge-amber'}`}>
                {signedAt > 0 ? `✓ ${formatDateTime(signedAt)}` : '○ Not signed'}
              </span>
            </div>
          )
        })}
      </div>

      <div className="card">
        <p className="section-title">Version history</p>
        {versions.map((v, i) => ({ v, i })).reverse().map(({ v, i }) => (
          <div key={i} className="panel-row">
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: '13px', fontWeight: '600' }}>Version {i + 1}{i === currentIndex ? ' · current' : ''}</p>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{v.note} · {formatDate(v.proposedAt)}</p>
              <p style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'monospace', wordBreak: 'break-all' }}>{v.contentHash}</p>
            </div>
            <span className="badge badge-purple">{VERSION_STATUS[Number(v.status)]}</span>
          </div>
        ))}
        {members.length > 0 && (
          <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
            {members.filter(m => m.active).length} team member(s) · {acks ? acks.filter(t => Number(t) > 0).length : 0} confirmed the current version
          </p>
        )}
      </div>
    </div>
  )
}

function VerifyPage() {
  const { id } = useParams()
  if (!id) return <LookupForm />
  if (!isBytes32(id)) {
    return <div className="empty-state"><div className="icon">🔍</div><p>That doesn't look like a valid agreement ID.</p></div>
  }
  return <VerifyResult id={id} />
}

export default VerifyPage
