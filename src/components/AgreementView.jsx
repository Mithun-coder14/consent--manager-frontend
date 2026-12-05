import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { encodeFunctionData } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { LEXCHAIN_ADDRESS, LEXCHAIN_ABI, EXPLORER_URL } from '../contracts/config'
import { useLexWallet, publicClient } from '../useLexWallet'
import { useAgreementData } from './agreement/useAgreementData'
import TeamPanel from './agreement/TeamPanel'
import VersionsPanel from './agreement/VersionsPanel'
import { loadDocument, prepareDocument, openDocumentInNewTab } from '../docUpload'
import { extractText } from '../extractText'
import { summarizeTandC } from '../groq'
import { notify } from '../notify'
import { downloadCertificate } from '../certificate'
import {
  STATUS, S, typeIcon, typeLabel, isZero, sameAddress, formatDate, formatDateTime,
  parseInviteFromHash, clearInviteFromUrl, loadInvites, buildInviteLink, friendlyError,
} from '../lexchain'

const ZERO_BYTES32 = '0x0000000000000000000000000000000000000000000000000000000000000000'

function AgreementView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { address, sendTx, ready } = useLexWallet()
  const data = useAgreementData(id)

  const [invite, setInvite] = useState(parseInviteFromHash)
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const [docBusy, setDocBusy] = useState(null)
  const [aiSummary, setAiSummary] = useState(null)
  const [copied, setCopied] = useState(null)
  const [requestNote, setRequestNote] = useState(null)   // string while the form is open
  const [revision, setRevision] = useState(null)         // { file, note, endDate, signNow }
  const [certBusy, setCertBusy] = useState(false)

  /** Sends a sponsored transaction, refreshes data, optionally notifies. Returns { hash, receipt } or null. */
  const run = async (label, functionName, args, successText, notifyEvent) => {
    setBusy(label)
    setError(null)
    setMessage(null)
    try {
      const txData = encodeFunctionData({ abi: LEXCHAIN_ABI, functionName, args })
      const result = await sendTx({ to: LEXCHAIN_ADDRESS, data: txData })
      await data.refetch()
      setMessage(successText)
      if (notifyEvent) notify(id, notifyEvent)
      return result
    } catch (err) {
      console.error(`${functionName} error:`, err)
      setError(friendlyError(err))
      return null
    } finally {
      setBusy(null)
    }
  }

  const backButton = (
    <button className="btn btn-outline" style={{ marginBottom: '16px', padding: '6px 14px', fontSize: '12px' }} onClick={() => navigate('/')}>
      ← Back to dashboard
    </button>
  )

  if (data.notFound) {
    return <div>{backButton}<div className="empty-state"><div className="icon">🔍</div><p>This agreement doesn't exist. Please check the link.</p></div></div>
  }
  if (data.loading) {
    return <div>{backButton}<div className="empty-state"><p className="pulse">Loading agreement...</p></div></div>
  }

  const { a, parties, versions, members, sigs, pendingSigs, pendingIndex, acks } = data
  const status = Number(a.status)
  const currentIndex = Number(a.currentVersion)
  const current = versions[currentIndex]
  const isOpen = status === S.PENDING || status === S.CHANGES_REQUESTED

  const myParty = parties.findIndex(p => sameAddress(p.wallet, address))
  const myMember = members.findIndex(m => m.active && sameAddress(m.wallet, address))
  const isCreator = myParty === 0
  const isParty = myParty >= 0
  const iSigned = isParty && sigs && Number(sigs[myParty]) > 0
  const signedCount = sigs ? sigs.filter(s => Number(s) > 0).length : 0
  const pastEndDate = Number(a.endDate) * 1000 < Date.now()

  // ---------- Invite in the URL ----------
  const slot = invite ? (invite.kind === 'party' ? parties[invite.index] : members[invite.index]) : null
  const inviteUsable = !!(
    invite && slot && isZero(slot.wallet) && !isZero(slot.inviteSigner) && !isParty && myMember < 0 &&
    (invite.kind === 'party' ? isOpen : slot.active && status !== S.CANCELLED && status !== S.DECLINED)
  )
  const docInvite = inviteUsable ? invite : undefined
  const canRead = isParty || myMember >= 0 || inviteUsable

  const joinAsParty = async (signNow) => {
    setError(null)
    try {
      const digest = await publicClient.readContract({
        address: LEXCHAIN_ADDRESS, abi: LEXCHAIN_ABI, functionName: 'getPartyInviteDigest',
        args: [id, BigInt(invite.index), address],
      })
      const signature = await privateKeyToAccount(invite.privateKey).signMessage({ message: { raw: digest } })
      const ok = await run(signNow ? 'join-sign' : 'join', 'claimPartyInvite',
        [id, BigInt(invite.index), signature, signNow && status === S.PENDING],
        signNow ? 'You joined and signed — free!' : 'You joined this agreement.',
        signNow ? 'signed' : 'joined')
      if (ok) { clearInviteFromUrl(); setInvite(null) }
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const joinAsMember = async () => {
    setError(null)
    try {
      const digest = await publicClient.readContract({
        address: LEXCHAIN_ADDRESS, abi: LEXCHAIN_ABI, functionName: 'getMemberInviteDigest',
        args: [id, BigInt(invite.index), address],
      })
      const signature = await privateKeyToAccount(invite.privateKey).signMessage({ message: { raw: digest } })
      const ok = await run('join-member', 'claimMemberInvite', [id, BigInt(invite.index), signature],
        'You joined the team.', 'member_joined')
      if (ok) { clearInviteFromUrl(); setInvite(null) }
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  // ---------- Document ----------
  const viewDocument = async (cid) => {
    setDocBusy('view')
    setError(null)
    try {
      await openDocumentInNewTab(cid, id, docInvite)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setDocBusy(null)
    }
  }

  const explain = async () => {
    setDocBusy('ai')
    setError(null)
    try {
      const buffer = await loadDocument(current.ipfsCID, id, docInvite)
      setAiSummary(await summarizeTandC(await extractText(buffer)))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setDocBusy(null)
    }
  }

  // ---------- Revision (creator) ----------
  const submitRevision = async () => {
    if (!revision?.file) return setError('Choose the revised document.')
    setError(null)
    setBusy('revise')
    try {
      const { cid, hash } = await prepareDocument(revision.file)
      const endTs = revision.endDate ? BigInt(Math.floor(new Date(revision.endDate).getTime() / 1000)) : 0n
      const ok = await run('revise', 'reviseDraft',
        [id, cid, hash, revision.note.trim() || 'Revised draft', endTs, revision.signNow],
        'Revised version sent — everyone needs to sign again.', 'revised')
      if (ok) setRevision(null)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(null)
    }
  }

  const copy = (text, key) => {
    navigator.clipboard.writeText(text)
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  const storedInvites = loadInvites(id)
  const myRole = isCreator ? 'Creator (Party 1)'
    : isParty ? `Party ${myParty + 1}`
    : myMember >= 0 ? `${members[myMember].role || 'Team member'} · ${parties[Number(members[myMember].partyIndex)]?.name}'s team`
    : inviteUsable ? `Invited as ${slot.name}`
    : 'Viewer'

  return (
    <div>
      {backButton}

      {/* ================= HEADER ================= */}
      <div className="card card-glow" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <span style={{ fontSize: '32px' }}>{typeIcon(a.agreementType)}</span>
            <div style={{ minWidth: 0 }}>
              <p style={{ fontWeight: '700', fontSize: '18px' }}>{a.title}</p>
              {a.description && <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>{a.description}</p>}
            </div>
          </div>
          <span className={`badge ${STATUS[status]?.badge}`}>{STATUS[status]?.label}</span>
        </div>

        {[
          ['Type', typeLabel(a.agreementType)],
          ['You', myRole],
          ['Created', formatDate(a.createdAt)],
          ['In force since', formatDate(a.activatedAt)],
          ['Ends', formatDate(a.endDate)],
          ['Current version', `${currentIndex + 1} of ${versions.length}`],
        ].map(([label, value]) => (
          <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{label}</span>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)', textAlign: 'right' }}>{value}</span>
          </div>
        ))}

        {a.previousAgreementId !== ZERO_BYTES32 && (
          <p style={{ fontSize: '12px', marginTop: '6px' }}>
            🔁 Renewal of <a style={{ color: 'var(--purple-bright)', cursor: 'pointer' }} onClick={() => navigate(`/agreement/${a.previousAgreementId}`)}>a previous agreement</a>
          </p>
        )}

        <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" style={{ flex: 1, minWidth: '150px' }} disabled={certBusy}
            onClick={async () => {
              setCertBusy(true)
              try { await downloadCertificate({ id, ...data }) } catch (err) { setError(friendlyError(err)) } finally { setCertBusy(false) }
            }}>
            {certBusy ? <span className="pulse">⏳ Building PDF...</span> : '📜 Download certificate'}
          </button>
          <button className="btn btn-outline" style={{ flex: 1, minWidth: '150px' }}
            onClick={() => copy(`${window.location.origin}/verify/${id}`, 'verify')}>
            {copied === 'verify' ? '✅ Copied!' : '🔍 Copy verification link'}
          </button>
        </div>
        <a href={`${EXPLORER_URL}/address/${LEXCHAIN_ADDRESS}`} target="_blank" rel="noopener noreferrer"
          style={{ fontSize: '11px', color: 'var(--purple-bright)', display: 'block', marginTop: '8px' }}>
          Blockchain record ↗
        </a>

        {status === S.CHANGES_REQUESTED && (
          <div className="tx-status pending" style={{ marginTop: '12px' }}>
            <span>✏️</span>
            <span style={{ fontSize: '12px' }}>
              {parties.find(p => sameAddress(p.wallet, a.changeRequestedBy))?.name || 'A party'} requested changes:
              {' '}"{a.changeRequestNote}"
            </span>
          </div>
        )}
      </div>

      {/* ================= INVITE BANNER ================= */}
      {inviteUsable && (
        <div className="card card-glow" style={{ marginBottom: '16px' }}>
          <p style={{ fontSize: '15px', fontWeight: '700', marginBottom: '6px' }}>
            {invite.kind === 'party' ? `You've been invited to sign as ${slot.name}` : `You've been added to ${parties[Number(slot.partyIndex)]?.name}'s team as ${slot.role || 'a team member'}`}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            Read the document below first. Joining is free — no crypto needed.
          </p>
          {invite.kind === 'party' ? (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button className="btn btn-outline" style={{ flex: 1, minWidth: '130px' }} disabled={!!busy || !ready} onClick={() => joinAsParty(false)}>
                {busy === 'join' ? <span className="pulse">⏳ Joining...</span> : 'Join without signing'}
              </button>
              {status === S.PENDING && (
                <button className="btn btn-primary" style={{ flex: 2, minWidth: '160px' }} disabled={!!busy || !ready} onClick={() => joinAsParty(true)}>
                  {!ready ? <span className="pulse">⏳ Preparing wallet...</span>
                    : busy === 'join-sign' ? <span className="pulse">⏳ Signing...</span>
                    : `✍️ Join & sign as ${slot.name}`}
                </button>
              )}
            </div>
          ) : (
            <button className="btn btn-primary" style={{ width: '100%' }} disabled={!!busy || !ready} onClick={joinAsMember}>
              {busy === 'join-member' ? <span className="pulse">⏳ Joining...</span> : '👥 Join the team'}
            </button>
          )}
        </div>
      )}

      {/* ================= MESSAGES ================= */}
      {message && <div className="tx-status success" style={{ marginBottom: '12px' }}><span>✅</span><span>{message}</span></div>}
      {error && <div className="tx-status error" style={{ marginBottom: '12px' }}><span>❌</span><span style={{ fontSize: '12px', wordBreak: 'break-word' }}>{error}</span></div>}

      {/* ================= DOCUMENT ================= */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <p className="section-title">Document · version {currentIndex + 1}</p>
        {canRead ? (
          <>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button className="btn btn-outline" style={{ flex: 1, minWidth: '140px' }} disabled={!!docBusy} onClick={() => viewDocument(current.ipfsCID)}>
                {docBusy === 'view' ? <span className="pulse">🔐 Decrypting...</span> : '📄 Open document'}
              </button>
              <button className="btn btn-outline" style={{ flex: 1, minWidth: '140px' }} disabled={!!docBusy} onClick={explain}>
                {docBusy === 'ai' ? <span className="pulse">🤖 Reading...</span> : '🤖 Explain in plain English'}
              </button>
            </div>
            {aiSummary && (
              <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', background: 'var(--purple-dim)' }}>
                <p style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: '1.6', marginBottom: '8px' }}>{aiSummary.summary}</p>
                <span className={`badge ${aiSummary.risk_level === 'High' ? 'badge-red' : aiSummary.risk_level === 'Medium' ? 'badge-amber' : 'badge-green'}`}>
                  Risk: {aiSummary.risk_level}
                </span>
                {aiSummary.key_concerns?.length > 0 && (
                  <div style={{ marginTop: '8px' }}>
                    {aiSummary.key_concerns.map((c, i) => <p key={i} style={{ fontSize: '12px', color: 'var(--amber)' }}>⚠️ {c}</p>)}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            🔐 This document is encrypted. Only the parties and their team members can open it.
          </p>
        )}
        <p style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '10px', fontFamily: 'monospace', wordBreak: 'break-all' }}>
          Fingerprint: {current.contentHash}
        </p>
      </div>

      {/* ================= PARTIES ================= */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <p className="section-title">
          Parties · {status === S.PENDING ? `${signedCount}/${parties.length} signed` : `${parties.length} total`}
        </p>

        {parties.map((p, i) => {
          const joined = !isZero(p.wallet)
          const signedAt = sigs ? Number(sigs[i]) : 0
          const stored = storedInvites[`party:${i}`]
          return (
            <div key={i} className="panel-row">
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: '13px', fontWeight: '600' }}>
                  {p.name}{i === 0 ? ' · creator' : ''}{i === myParty ? ' · YOU' : ''}
                </p>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: joined ? 'monospace' : 'inherit' }}>
                  {joined ? `${p.wallet.slice(0, 8)}...${p.wallet.slice(-6)}` : 'Invite not opened yet'}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className={`badge ${signedAt > 0 ? 'badge-green' : 'badge-amber'}`}>
                  {signedAt > 0 ? `✓ Signed ${formatDateTime(signedAt)}` : '○ Not signed'}
                </span>
                {isCreator && !joined && stored && isOpen && (
                  <button className="btn btn-outline" style={{ padding: '4px 10px', fontSize: '11px' }}
                    onClick={() => copy(buildInviteLink(id, 'party', i, stored), `p${i}`)}>
                    {copied === `p${i}` ? 'Copied!' : 'Copy invite'}
                  </button>
                )}
              </div>
            </div>
          )
        })}

        {/* ----- Actions ----- */}
        {isParty && status === S.PENDING && !iSigned && (
          <button className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }} disabled={!!busy || !ready}
            onClick={() => run('sign', 'signAgreement', [id, BigInt(myParty)], 'Signed — free!', 'signed')}>
            {busy === 'sign' ? <span className="pulse">⏳ Signing...</span> : `✍️ Sign version ${currentIndex + 1} — free`}
          </button>
        )}

        {isParty && !isCreator && status === S.PENDING && requestNote === null && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} disabled={!!busy} onClick={() => setRequestNote('')}>✏️ Request changes</button>
            <button className="btn btn-danger" style={{ flex: 1 }} disabled={!!busy}
              onClick={() => { if (confirm('Decline this agreement? This cannot be undone.')) run('decline', 'declineAgreement', [id, BigInt(myParty)], 'Agreement declined.', 'declined') }}>
              Decline
            </button>
          </div>
        )}

        {requestNote !== null && (
          <div style={{ marginTop: '10px' }}>
            <textarea className="input" placeholder="What should be changed? e.g. Please make the deposit 2 months instead of 3."
              value={requestNote} onChange={e => setRequestNote(e.target.value)} />
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setRequestNote(null)} disabled={!!busy}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 2 }} disabled={!!busy || !requestNote.trim()}
                onClick={async () => { if (await run('request', 'requestChanges', [id, BigInt(myParty), requestNote.trim()], 'Change request sent to the creator.', 'changes_requested')) setRequestNote(null) }}>
                {busy === 'request' ? <span className="pulse">⏳ Sending...</span> : 'Send request'}
              </button>
            </div>
          </div>
        )}

        {isCreator && isOpen && !revision && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} disabled={!!busy}
              onClick={() => setRevision({ file: null, note: '', endDate: '', signNow: true })}>📝 Upload revised version</button>
            <button className="btn btn-danger" style={{ flex: 1 }} disabled={!!busy}
              onClick={() => { if (confirm('Cancel this agreement for everyone? This cannot be undone.')) run('cancel', 'cancelAgreement', [id], 'Agreement cancelled.', 'cancelled') }}>
              Cancel agreement
            </button>
          </div>
        )}

        {isCreator && isOpen && revision && (
          <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', border: '1px solid var(--border)' }}>
            <p style={{ fontSize: '13px', fontWeight: '600', marginBottom: '4px' }}>Upload a revised version</p>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '10px' }}>Everyone's signatures reset and they'll need to sign the new version.</p>
            <input type="file" className="input" accept=".pdf,.docx,.txt" style={{ marginBottom: '8px' }}
              onChange={e => setRevision(r => ({ ...r, file: e.target.files[0] || null }))} />
            <textarea className="input" style={{ marginBottom: '8px' }} placeholder="What changed? (shown to everyone)"
              value={revision.note} onChange={e => setRevision(r => ({ ...r, note: e.target.value }))} />
            <label className="label">New end date (optional)</label>
            <input type="date" className="input" style={{ marginBottom: '8px' }}
              min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
              value={revision.endDate} onChange={e => setRevision(r => ({ ...r, endDate: e.target.value }))} />
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', marginBottom: '10px', cursor: 'pointer' }}>
              <input type="checkbox" checked={revision.signNow} style={{ accentColor: '#8b5cf6' }}
                onChange={e => setRevision(r => ({ ...r, signNow: e.target.checked }))} />
              Sign the revised version now
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setRevision(null)} disabled={!!busy}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 2 }} onClick={submitRevision} disabled={!!busy}>
                {busy === 'revise' ? <span className="pulse">🔐 Encrypting & sending...</span> : 'Send revised version'}
              </button>
            </div>
          </div>
        )}

        {status === S.ACTIVE && pastEndDate && pendingIndex === null && (
          <button className="btn btn-outline" style={{ width: '100%', marginTop: '8px' }} disabled={!!busy}
            onClick={() => run('expire', 'markExpired', [id], 'Marked as expired.', 'expired')}>
            Mark as expired
          </button>
        )}

        {isParty && (status === S.ACTIVE || status === S.EXPIRED) && (
          <button className="btn btn-outline" style={{ width: '100%', marginTop: '8px' }} onClick={() => navigate(`/create?renew=${id}`)}>
            🔁 Renew this agreement
          </button>
        )}

        {status === S.ACTIVE && (
          <div className="tx-status success" style={{ marginTop: '10px' }}>
            <span>✅</span><span>All parties have signed. This agreement is in force and recorded on the blockchain.</span>
          </div>
        )}
      </div>

      {/* ================= VERSIONS ================= */}
      <VersionsPanel
        id={id} a={a} parties={parties} versions={versions}
        pendingIndex={pendingIndex} pendingSigs={pendingSigs}
        myParty={myParty} status={status} busy={busy} run={run}
        onView={viewDocument} docInvite={docInvite} setError={setError}
      />

      {/* ================= TEAM ================= */}
      <TeamPanel
        id={id} parties={parties} members={members} acks={acks}
        myParty={myParty} myMember={myMember} status={status}
        busy={busy} run={run} setError={setError}
        currentVersionNumber={currentIndex + 1}
      />
    </div>
  )
}

export default AgreementView