import { useState } from 'react'
import { prepareDocument } from '../../docUpload'
import { S, VERSION_STATUS, sameAddress, formatDate, friendlyError } from '../../lexchain'
import CompareView from './CompareView'

function VersionsPanel({ id, a, parties, versions, pendingIndex, pendingSigs, myParty, status, busy, run, onView, docInvite, setError }) {
  const [proposal, setProposal] = useState(null) // { file, note, endDate }
  const [compare, setCompare] = useState(null)   // { from, to }

  const currentIndex = Number(a.currentVersion)
  const pending = pendingIndex !== null ? versions[pendingIndex] : null
  const iSignedPending = myParty >= 0 && pendingSigs && Number(pendingSigs[myParty]) > 0
  const pendingSignedCount = pendingSigs ? pendingSigs.filter(s => Number(s) > 0).length : 0
  const proposerName = (v) => parties.find(p => sameAddress(p.wallet, v.proposedBy))?.name || 'A party'

  const canPropose = status === S.ACTIVE && myParty >= 0 && pendingIndex === null

  const submitProposal = async () => {
    if (!proposal?.file) return setError('Choose the new version of the document.')
    if (!proposal.note.trim()) return setError('Briefly describe what changed.')
    try {
      const { cid, hash } = await prepareDocument(proposal.file)
      const endTs = proposal.endDate ? BigInt(Math.floor(new Date(proposal.endDate).getTime() / 1000)) : 0n
      const ok = await run('propose', 'proposeAmendment',
        [id, BigInt(myParty), cid, hash, proposal.note.trim(), endTs],
        'Amendment proposed — the other parties need to sign it.', 'amendment_proposed')
      if (ok) setProposal(null)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <div className="card" style={{ marginBottom: '16px' }}>
      <p className="section-title">Versions & amendments</p>

      {/* ---------- Pending amendment ---------- */}
      {pending && (
        <div style={{ padding: '12px', borderRadius: '10px', border: '1px solid rgba(245,158,11,0.4)', background: 'var(--amber-dim)', marginBottom: '14px' }}>
          <p style={{ fontSize: '13px', fontWeight: '600', marginBottom: '4px' }}>
            📝 Amendment proposed by {proposerName(pending)}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '4px' }}>"{pending.note}"</p>
          {Number(pending.newEndDate) > 0 && (
            <p style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '4px' }}>New end date: {formatDate(pending.newEndDate)}</p>
          )}
          <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>
            {pendingSignedCount}/{parties.length} parties have signed. It takes effect when everyone signs.
          </p>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn btn-outline" style={{ flex: 1, minWidth: '120px' }} onClick={() => onView(pending.ipfsCID)}>📄 View</button>
            <button className="btn btn-outline" style={{ flex: 1, minWidth: '120px' }}
              onClick={() => setCompare({ from: currentIndex, to: pendingIndex })}>🔍 Compare with current</button>
          </div>

          {myParty >= 0 && !iSignedPending && (
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <button className="btn btn-danger" style={{ flex: 1 }} disabled={!!busy}
                onClick={() => run('reject', 'rejectAmendment', [id, BigInt(myParty)], 'Amendment rejected.', 'amendment_rejected')}>
                Reject
              </button>
              <button className="btn btn-primary" style={{ flex: 2 }} disabled={!!busy}
                onClick={() => run('sign-amendment', 'signAmendment', [id, BigInt(myParty)], 'Amendment signed — free!', 'amendment_signed')}>
                {busy === 'sign-amendment' ? <span className="pulse">⏳ Signing...</span> : '✍️ Sign amendment'}
              </button>
            </div>
          )}

          {sameAddress(pending.proposedBy, parties[myParty]?.wallet) && (
            <button className="btn btn-outline" style={{ width: '100%', marginTop: '8px' }} disabled={!!busy}
              onClick={() => run('withdraw', 'withdrawAmendment', [id], 'Amendment withdrawn.', 'amendment_withdrawn')}>
              Withdraw proposal
            </button>
          )}
        </div>
      )}

      {/* ---------- History ---------- */}
      {[...versions].map((v, i) => ({ v, i })).reverse().map(({ v, i }) => (
        <div key={i} className="panel-row">
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: '13px', fontWeight: '600' }}>
              Version {i + 1}{i === currentIndex ? ' · current' : ''}
            </p>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {v.note} · by {proposerName(v)} · {formatDate(v.proposedAt)}
              {Number(v.activatedAt) > 0 ? ` · in force from ${formatDate(v.activatedAt)}` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge badge-purple">{VERSION_STATUS[Number(v.status)]}</span>
            <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '11px' }} onClick={() => onView(v.ipfsCID)}>View</button>
            {i > 0 && (
              <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '11px' }}
                onClick={() => setCompare({ from: i - 1, to: i })}>Compare</button>
            )}
          </div>
        </div>
      ))}

      {compare && (
        <CompareView agreementId={id} versions={versions} fromIndex={compare.from} toIndex={compare.to}
          docInvite={docInvite} onClose={() => setCompare(null)} />
      )}

      {/* ---------- Propose amendment ---------- */}
      {canPropose && !proposal && (
        <button className="btn btn-outline" style={{ width: '100%', marginTop: '8px' }}
          onClick={() => setProposal({ file: null, note: '', endDate: '' })}>
          + Propose an amendment
        </button>
      )}

      {canPropose && proposal && (
        <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <p style={{ fontSize: '13px', fontWeight: '600', marginBottom: '10px' }}>Propose an amendment</p>

          <label className="label">Updated document</label>
          <input type="file" accept=".pdf,.docx,.txt" className="input" style={{ marginBottom: '10px' }}
            onChange={e => setProposal(p => ({ ...p, file: e.target.files[0] || null }))} />

          <label className="label">What changed?</label>
          <textarea className="input" style={{ marginBottom: '10px' }} placeholder="e.g. Rent revised to ₹28,000 from April"
            value={proposal.note} onChange={e => setProposal(p => ({ ...p, note: e.target.value }))} />

          <label className="label">New end date (optional)</label>
          <input type="date" className="input" style={{ marginBottom: '12px' }}
            min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
            value={proposal.endDate} onChange={e => setProposal(p => ({ ...p, endDate: e.target.value }))} />

          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setProposal(null)} disabled={!!busy}>Cancel</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={submitProposal} disabled={!!busy}>
              {busy === 'propose' ? <span className="pulse">⏳ Proposing...</span> : 'Propose & sign'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default VersionsPanel