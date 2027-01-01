import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useReadContract } from 'wagmi'
import { encodeFunctionData, zeroAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { AGREEMENT_REGISTRY_ADDRESS, AGREEMENT_REGISTRY_ABI } from '../contracts/config'
import { summarizeTandC } from '../groq'
import { useLexWallet, publicClient } from '../useLexWallet'
import { fetchDocument, detectMimeType } from '../pinata'
import { extractText } from '../extractText'
import { typeInfo, STATUS, formatDate } from '../agreementTypes'
import Icon from './Icon'
import AiSummary from './AiSummary'
import EsignPanel from './EsignPanel'
import { announce } from '../notify'

function readInviteFromUrl() {
  const match = window.location.hash.match(/invite=(0x[0-9a-fA-F]{64})/)
  return match ? match[1] : null
}

function readStoredInvite(id) {
  try { return localStorage.getItem(`lexchain-invite-${id}`) } catch { return null }
}

function AgreementView({ agreementId: propId }) {
  const params = useParams()
  const navigate = useNavigate()
  const agreementId = propId || params.id
  const { address, sendTx, ready } = useLexWallet()

  const [inviteKey] = useState(readInviteFromUrl)
  const [storedInvite] = useState(() => readStoredInvite(agreementId))
  const [isPending, setIsPending] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  const [doc, setDoc] = useState(null) // { bytes, verified, encrypted, url }
  const [docLoading, setDocLoading] = useState(false)
  const [docError, setDocError] = useState(null)
  const [summarizing, setSummarizing] = useState(false)
  const [aiSummary, setAiSummary] = useState(null)

  const { data: agreement, refetch } = useReadContract({
    address: AGREEMENT_REGISTRY_ADDRESS,
    abi: AGREEMENT_REGISTRY_ABI,
    functionName: 'getAgreement',
    args: [agreementId],
    query: { enabled: !!agreementId },
  })

  const unclaimed = agreement?.partyB?.toLowerCase() === zeroAddress
  // The invite key also lets its holder read the document before they join
  const viewInviteKey = unclaimed ? inviteKey : null

  const loadDocument = async () => {
    if (doc) return doc
    setDocLoading(true)
    setDocError(null)
    try {
      const result = await fetchDocument(agreementId, viewInviteKey)
      const url = URL.createObjectURL(new Blob([result.bytes], { type: detectMimeType(result.bytes) }))
      const loaded = { ...result, url }
      setDoc(loaded)
      return loaded
    } catch (err) {
      setDocError(err.message)
      return null
    } finally {
      setDocLoading(false)
    }
  }

  const openDocument = async () => {
    // Open the tab during the click so phone browsers don't block it
    const tab = doc ? null : window.open('', '_blank')
    const loaded = await loadDocument()
    if (!loaded) { tab?.close(); return }
    if (tab) tab.location.href = loaded.url
    else window.open(loaded.url, '_blank')
  }

  const handleSummarize = async () => {
    setSummarizing(true)
    try {
      const loaded = await loadDocument()
      if (!loaded) return
      setAiSummary(await summarizeTandC(await extractText(loaded.bytes.slice(0))))
    } catch (err) {
      setDocError('Could not summarise: ' + err.message)
    } finally {
      setSummarizing(false)
    }
  }

  const runAction = async (functionName, successText) => {
    setError(null)
    setMessage(null)
    setIsPending(true)
    try {
      const data = encodeFunctionData({ abi: AGREEMENT_REGISTRY_ABI, functionName, args: [agreementId] })
      await sendTx({ to: AGREEMENT_REGISTRY_ADDRESS, data })
      setMessage(successText)
      if (functionName === 'signAgreement') announce('signed', agreementId)
      if (functionName === 'declineAgreement') announce('declined', agreementId)
      await refetch()
    } catch (err) {
      console.error(`${functionName} error:`, err)
      setError(err.shortMessage || err.message)
    } finally {
      setIsPending(false)
    }
  }

  const handleClaimAndSign = async () => {
    setError(null)
    setMessage(null)
    setIsPending(true)
    try {
      // The invite key authorises this account as the second party, then claim + sign go in one free transaction
      const digest = await publicClient.readContract({
        address: AGREEMENT_REGISTRY_ADDRESS,
        abi: AGREEMENT_REGISTRY_ABI,
        functionName: 'getInviteDigest',
        args: [agreementId, address],
      })
      const inviteSignature = await privateKeyToAccount(inviteKey).signMessage({ message: { raw: digest } })
      const data = encodeFunctionData({
        abi: AGREEMENT_REGISTRY_ABI,
        functionName: 'claimAndSign',
        args: [agreementId, inviteSignature],
      })
      await sendTx({ to: AGREEMENT_REGISTRY_ADDRESS, data })
      window.history.replaceState(null, '', window.location.pathname)
      setMessage('You have signed. It is recorded on the blockchain.')
      announce('signed', agreementId)
      await refetch()
    } catch (err) {
      console.error('claimAndSign error:', err)
      setError(err.shortMessage || err.message)
    } finally {
      setIsPending(false)
    }
  }

  const backButton = (
    <button className="btn btn-ghost btn-sm" style={{ marginBottom: 14, marginLeft: -12 }} onClick={() => navigate('/')}>
      <Icon name="arrowLeft" size={16} /> Your agreements
    </button>
  )

  if (!agreement) return (
    <div>
      {backButton}
      <div className="empty-state"><p className="pulse">Loading agreement…</p></div>
    </div>
  )

  if (agreement.partyA === zeroAddress) return (
    <div>
      {backButton}
      <div className="card empty-state">
        <div className="icon"><Icon name="alert" size={26} /></div>
        <p style={{ fontWeight: 600, color: 'var(--text)' }}>Agreement not found</p>
        <p>Check that you opened the full link you were sent.</p>
      </div>
    </div>
  )

  const status = Number(agreement.status)
  const pending = status === 1
  const me = address?.toLowerCase()
  const isPartyA = agreement.partyA?.toLowerCase() === me
  const isPartyB = !unclaimed && agreement.partyB?.toLowerCase() === me
  const isParty = isPartyA || isPartyB

  const canSignA = pending && isPartyA && !agreement.signedByA
  const canSignB = pending && isPartyB && !agreement.signedByB
  const canClaim = pending && unclaimed && !!inviteKey && !isPartyA
  const canDecline = pending && isPartyB && !agreement.signedByB
  const canCancel = pending && isPartyA
  const canReadDocument = isParty || (unclaimed && !!inviteKey)

  const shareLink = isPartyA && unclaimed && storedInvite
    ? `${window.location.origin}/agreement/${agreementId}#invite=${storedInvite}`
    : `${window.location.origin}/agreement/${agreementId}`

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const type = typeInfo(agreement.agreementType)
  const parties = [
    { role: isPartyA ? 'You' : 'Sent by', name: agreement.partyAName, signed: agreement.signedByA },
    {
      role: isPartyB ? 'You' : canClaim ? 'You (invited)' : 'Signing with',
      name: agreement.partyBName || 'Invited person',
      signed: agreement.signedByB,
      note: unclaimed && pending ? 'Hasn\'t opened the invite yet' : '',
    },
  ]

  return (
    <div>
      {backButton}

      {/* Title */}
      <div className="row" style={{ alignItems: 'flex-start', marginBottom: 18, gap: 14 }}>
        <div className="type-tile" style={{ width: 48, height: 48 }}><Icon name={type.icon} size={22} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="page-title" style={{ fontSize: 26, overflowWrap: 'anywhere' }}>{agreement.title}</h1>
          <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <span className={`badge ${STATUS[status]?.badge}`}>{STATUS[status]?.label}</span>
            <span className="small muted">{type.label}</span>
          </div>
          {agreement.description && <p className="small muted" style={{ marginTop: 8 }}>{agreement.description}</p>}
        </div>
      </div>

      {/* Parties + actions */}
      <div className="card">
        <div className="party-grid">
          {parties.map(p => (
            <div key={p.role + p.name} className={`party ${p.signed ? 'signed' : ''}`}>
              <div className="party-role">{p.role}</div>
              <div className="party-name">{p.name}</div>
              <div className="party-state" style={{ color: p.signed ? 'var(--green)' : 'var(--amber)' }}>
                <Icon name={p.signed ? 'check' : 'clock'} size={14} /> {p.signed ? 'Signed' : 'Not signed yet'}
              </div>
              {p.note && <div className="tiny muted" style={{ marginTop: 2 }}>{p.note}</div>}
            </div>
          ))}
        </div>

        {(canClaim || canSignA || canSignB || canDecline) && <div className="divider" />}

        {canClaim && (
          <>
            <p className="small muted" style={{ marginBottom: 12 }}>
              {agreement.partyAName} has asked you to sign this agreement. Read the document below first.
            </p>
            <button className="btn btn-primary btn-lg btn-block" disabled={isPending || !ready || !address} onClick={handleClaimAndSign}>
              {!ready ? <><span className="spinner" /> Setting up your account…</>
                : isPending ? <><span className="spinner" /> Signing…</>
                : <><Icon name="pen" size={17} /> Sign as {agreement.partyBName || 'the invited person'}</>}
            </button>
          </>
        )}

        {(canSignA || canSignB || canDecline) && (
          <div className="row" style={{ gap: 10 }}>
            {canDecline && (
              <button className="btn btn-danger" disabled={isPending || !ready}
                onClick={() => { if (confirm('Decline this agreement?')) runAction('declineAgreement', 'You declined this agreement.') }}>
                Decline
              </button>
            )}
            {(canSignA || canSignB) && (
              <button className="btn btn-primary btn-lg" style={{ flex: 1 }} disabled={isPending || !ready}
                onClick={() => runAction('signAgreement', 'You have signed. It is recorded on the blockchain.')}>
                {!ready ? <><span className="spinner" /> Setting up your account…</>
                  : isPending ? <><span className="spinner" /> Signing…</>
                  : <><Icon name="pen" size={17} /> Sign agreement</>}
              </button>
            )}
          </div>
        )}

        {pending && isPartyA && agreement.signedByA && (
          <div className="notice success"><Icon name="checkCircle" size={17} />
            <span>{unclaimed ? 'You have signed. Send the invite link to the other person.' : 'You have signed. Waiting for the other person.'}</span>
          </div>
        )}
        {pending && isPartyB && agreement.signedByB && (
          <div className="notice success"><Icon name="checkCircle" size={17} /><span>You have signed. Waiting for {agreement.partyAName}.</span></div>
        )}
        {status === 2 && (
          <div className="notice success"><Icon name="shield" size={17} />
            <span>Both of you have signed. The signatures and document fingerprint are on the blockchain and can't be changed.</span>
          </div>
        )}
        {pending && unclaimed && !inviteKey && !isPartyA && (
          <div className="notice info"><Icon name="info" size={17} /><span>This agreement is waiting for its invited person. Open the exact link you were sent.</span></div>
        )}
        {pending && !unclaimed && !isParty && address && (
          <div className="notice neutral"><Icon name="info" size={17} /><span>You're viewing this agreement, but you're not one of the people signing it.</span></div>
        )}
        {message && <div className="notice success"><Icon name="checkCircle" size={17} /><span>{message}</span></div>}
        {error && <div className="notice error"><Icon name="alert" size={17} /><span style={{ overflowWrap: 'anywhere' }}>{error}</span></div>}

        {canCancel && (
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 10, marginLeft: -12, color: 'var(--red)' }} disabled={isPending || !ready}
            onClick={() => { if (confirm('Cancel this agreement? This cannot be undone.')) runAction('cancelAgreement', 'Agreement cancelled.') }}>
            Cancel this agreement
          </button>
        )}
      </div>

      {/* Share */}
      {isPartyA && pending && (
        <div className="card">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div>
              <p style={{ fontWeight: 600 }}>{unclaimed ? 'Invite link' : 'Agreement link'}</p>
              <p className="small muted">
                {unclaimed && storedInvite ? `Only send this to ${agreement.partyBName} — it lets them read and sign.`
                  : unclaimed ? 'The invite link was created on another device. Use the link you saved then.'
                  : 'Share this so the other person can find it quickly.'}
              </p>
            </div>
            {(!unclaimed || storedInvite) && (
              <div className="row" style={{ gap: 8 }}>
                <button className="btn btn-outline btn-sm" onClick={copyShareLink}>
                  <Icon name={copied ? 'check' : 'copy'} size={15} /> {copied ? 'Copied' : 'Copy'}
                </button>
                <a className="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer"
                  href={`https://wa.me/?text=${encodeURIComponent(`Please review and sign "${agreement.title}" on Smarantic: ${shareLink}`)}`}>
                  <Icon name="whatsapp" size={15} /> WhatsApp
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Document */}
      <div className="card">
        <p className="section-title">Document</p>
        {canReadDocument ? (
          <>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-outline" onClick={openDocument} disabled={docLoading}>
                {docLoading ? <><span className="spinner" /> Opening…</> : <><Icon name="eye" size={16} /> Open document</>}
              </button>
              <button className="btn btn-outline" onClick={handleSummarize} disabled={summarizing || docLoading}>
                {summarizing ? <><span className="spinner" /> Reading…</> : <><Icon name="sparkle" size={16} /> Explain in plain English</>}
              </button>
              {doc && (
                <a className="btn btn-ghost" href={doc.url} download={`${agreement.title.replace(/[^a-z0-9]+/gi, '-')}`}>
                  Download
                </a>
              )}
            </div>

            {doc && (doc.verified ? (
              <div className="notice success"><Icon name="shield" size={17} />
                <span>This file matches the fingerprint recorded on the blockchain — it hasn't been changed since it was created.</span>
              </div>
            ) : (
              <div className="notice error"><Icon name="alert" size={17} />
                <span>This file does not match the fingerprint recorded on the blockchain. Don't rely on it until you've checked with the other person.</span>
              </div>
            ))}
            {doc && !doc.encrypted && (
              <p className="hint">This document was stored before encryption was added, so its file on IPFS is not encrypted.</p>
            )}
            {docError && <div className="notice error"><Icon name="alert" size={17} /><span>{docError}</span></div>}
            <div style={{ marginTop: aiSummary ? 16 : 0 }}><AiSummary summary={aiSummary} /></div>
          </>
        ) : (
          <div className="notice neutral" style={{ marginTop: 0 }}><Icon name="lock" size={17} />
            <span>The document is encrypted. Only the two people signing it can open it.</span>
          </div>
        )}
      </div>

      {isParty && <EsignPanel agreementId={agreementId} status={status} />}

      {/* Record */}
      <div className="card">
        <p className="section-title">Blockchain record</p>
        <dl>
          <div className="kv"><dt>Created</dt><dd>{formatDate(agreement.createdAt)}</dd></div>
          {Number(agreement.signedAt) > 0 && <div className="kv"><dt>Fully signed</dt><dd>{formatDate(agreement.signedAt)}</dd></div>}
          <div className="kv"><dt>Ends</dt><dd>{formatDate(agreement.endDate)}</dd></div>
          <div className="kv"><dt>Document fingerprint</dt><dd className="mono tiny" title={agreement.contentHash}>{agreement.contentHash.slice(0, 14)}…{agreement.contentHash.slice(-8)}</dd></div>
          <div className="kv"><dt>Record</dt><dd>
            <a href={`https://basescan.org/address/${AGREEMENT_REGISTRY_ADDRESS}`} target="_blank" rel="noopener noreferrer">
              View on Basescan <Icon name="external" size={12} />
            </a>
          </dd></div>
        </dl>
      </div>
    </div>
  )
}

export default AgreementView
