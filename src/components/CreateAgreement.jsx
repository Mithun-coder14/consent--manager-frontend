import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useReadContract } from 'wagmi'
import { encodeFunctionData, parseEventLogs, isAddress, zeroAddress } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { LEXCHAIN_ADDRESS, LEXCHAIN_ABI, MAX_PARTIES, EXPLORER_URL } from '../contracts/config'
import { prepareDocument } from '../docUpload'
import { MAX_UPLOAD_MB } from '../pinata'
import { extractText } from '../extractText'
import { summarizeTandC } from '../groq'
import { useLexWallet, publicClient } from '../useLexWallet'
import {
  AGREEMENT_TYPES, typeLabel, isZero, sameAddress,
  buildInviteLink, saveInvite, friendlyError,
} from '../lexchain'
import { notify } from '../notify'

const ZERO_BYTES32 = '0x0000000000000000000000000000000000000000000000000000000000000000'
const emptyParty = () => ({ mode: 'invite', name: '', wallet: '', slug: '', found: null })

function CreateAgreement() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const renewId = searchParams.get('renew')
  const { address, sendTx, ready } = useLexWallet()

  const [step, setStep] = useState(1)
  const [agreementType, setAgreementType] = useState('')
  const [form, setForm] = useState({ title: '', description: '', endDate: '', creatorName: '' })
  const [parties, setParties] = useState([emptyParty()])
  const [signNow, setSignNow] = useState(true)
  const [previousId, setPreviousId] = useState(ZERO_BYTES32)

  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploaded, setUploaded] = useState(null) // { cid, hash }
  const [summarizing, setSummarizing] = useState(false)
  const [aiSummary, setAiSummary] = useState(null)

  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState(null)
  const [created, setCreated] = useState(null) // { id, txHash, links: [{ name, link | null }] }
  const [copiedIndex, setCopiedIndex] = useState(null)

  const { data: myBusiness } = useReadContract({
    address: LEXCHAIN_ADDRESS,
    abi: LEXCHAIN_ABI,
    functionName: 'getBusiness',
    args: [address],
    query: { enabled: !!address },
  })
  const hasBusiness = myBusiness && Number(myBusiness.registeredAt) > 0

  // ============ RENEWAL PREFILL ============
  useEffect(() => {
    if (!renewId || !address) return
    let cancelled = false
    ;(async () => {
      try {
        const [old, oldParties] = await Promise.all([
          publicClient.readContract({ address: LEXCHAIN_ADDRESS, abi: LEXCHAIN_ABI, functionName: 'getAgreement', args: [renewId] }),
          publicClient.readContract({ address: LEXCHAIN_ADDRESS, abi: LEXCHAIN_ABI, functionName: 'getParties', args: [renewId] }),
        ])
        if (cancelled) return
        setAgreementType(old.agreementType)
        setForm(f => ({ ...f, title: `${old.title} (Renewal)`, description: old.description }))
        setPreviousId(renewId)
        const others = oldParties
          .filter(p => !sameAddress(p.wallet, address))
          .map(p => isZero(p.wallet)
            ? { ...emptyParty(), name: p.name }
            : { ...emptyParty(), mode: 'wallet', name: p.name, wallet: p.wallet })
        if (others.length) setParties(others)
        setStep(2)
      } catch (err) {
        if (!cancelled) setError('Could not load the agreement to renew: ' + friendlyError(err))
      }
    })()
    return () => { cancelled = true }
  }, [renewId, address])

  // ============ DOCUMENT ============
  const handleFileUpload = async (e) => {
    const selected = e.target.files[0]
    if (!selected) return
    setFile(selected)
    setUploading(true)
    setUploadProgress(0)
    setUploaded(null)
    setAiSummary(null)
    setError(null)
    try {
      setUploaded(await prepareDocument(selected, setUploadProgress))
    } catch (err) {
      setError('Upload failed: ' + friendlyError(err))
      setFile(null)
    } finally {
      setUploading(false)
    }
  }

  const handleSummarize = async () => {
    if (!file) return
    setSummarizing(true)
    try {
      const text = await extractText(await file.arrayBuffer())
      setAiSummary(await summarizeTandC(text))
    } catch (err) {
      setError('AI summary failed: ' + friendlyError(err))
    } finally {
      setSummarizing(false)
    }
  }

  // ============ PARTIES ============
  const updateParty = (i, patch) => setParties(ps => ps.map((p, idx) => (idx === i ? { ...p, ...patch } : p)))
  const addParty = () => parties.length < MAX_PARTIES - 1 && setParties(ps => [...ps, emptyParty()])
  const removeParty = (i) => setParties(ps => ps.filter((_, idx) => idx !== i))

  const findBusiness = async (i) => {
    const slug = parties[i].slug.trim().toLowerCase()
    if (!slug) return
    try {
      const b = await publicClient.readContract({
        address: LEXCHAIN_ADDRESS, abi: LEXCHAIN_ABI, functionName: 'getBusinessBySlug', args: [slug],
      })
      updateParty(i, { found: b, wallet: b.wallet, name: parties[i].name || b.name })
    } catch {
      updateParty(i, { found: false })
    }
  }

  const partiesError = () => {
    if (!hasBusiness && !form.creatorName.trim()) return 'Please enter your own name.'
    if (parties.length === 0) return 'Add at least one other party.'
    const seen = new Set()
    for (const [i, p] of parties.entries()) {
      if (!p.name.trim()) return `Party ${i + 2}: please enter a name.`
      if (p.mode === 'wallet') {
        if (!isAddress(p.wallet.trim())) return `Party ${i + 2}: enter a valid wallet address or find a business.`
        const w = p.wallet.trim().toLowerCase()
        if (sameAddress(w, address)) return `Party ${i + 2}: that's your own wallet.`
        if (seen.has(w)) return `Party ${i + 2}: this wallet is already added.`
        seen.add(w)
      }
    }
    return null
  }

  // ============ CREATE ============
  const handleCreate = async () => {
    setError(null)
    const pErr = partiesError()
    if (pErr) return setError(pErr)
    if (!form.title.trim() || !uploaded) return setError('Please add a title and upload the document.')
    const endTs = Math.floor(new Date(form.endDate).getTime() / 1000)
    if (!form.endDate || endTs <= Math.floor(Date.now() / 1000)) return setError('End date must be in the future.')

    setIsPending(true)
    try {
      // One invite key per invited party
      const inviteKeys = parties.map(p => (p.mode === 'invite' ? generatePrivateKey() : null))
      const partyInputs = parties.map((p, i) => ({
        wallet: p.mode === 'wallet' ? p.wallet.trim() : zeroAddress,
        name: p.name.trim(),
        inviteSigner: inviteKeys[i] ? privateKeyToAccount(inviteKeys[i]).address : zeroAddress,
      }))

      const data = encodeFunctionData({
        abi: LEXCHAIN_ABI,
        functionName: 'createAgreement',
        args: [{
          agreementType,
          title: form.title.trim(),
          description: form.description.trim(),
          ipfsCID: uploaded.cid,
          contentHash: uploaded.hash,
          endDate: BigInt(endTs),
          previousAgreementId: previousId,
          creatorName: form.creatorName.trim(),
          parties: partyInputs,
          signNow,
        }],
      })

      const { hash, receipt } = await sendTx({ to: LEXCHAIN_ADDRESS, data })
      const [event] = parseEventLogs({ abi: LEXCHAIN_ABI, eventName: 'AgreementCreated', logs: receipt.logs })
      const id = event?.args?.id
      if (!id) throw new Error('Agreement created, but its ID could not be read. Check My Agreements.')

      // Party index on-chain: creator = 0, so form row i = party i + 1
      const links = parties.map((p, i) => {
        if (!inviteKeys[i]) return { name: p.name, link: null }
        saveInvite(id, 'party', i + 1, inviteKeys[i])
        return { name: p.name, link: buildInviteLink(id, 'party', i + 1, inviteKeys[i]) }
      })
      notify(id, 'created')
      setCreated({ id, txHash: hash, links })
    } catch (err) {
      console.error('Create error:', err)
      setError(friendlyError(err))
    } finally {
      setIsPending(false)
    }
  }

  const copy = (text, i) => {
    navigator.clipboard.writeText(text)
    setCopiedIndex(i)
    setTimeout(() => setCopiedIndex(null), 2000)
  }

  const whatsapp = (name, link) =>
    `https://wa.me/?text=${encodeURIComponent(`Hi ${name}, please review and sign "${form.title}" on LexChain: ${link}`)}`

  const errorBox = error && (
    <div className="tx-status error" style={{ marginBottom: '12px' }}>
      <span>❌</span><span style={{ fontSize: '12px', wordBreak: 'break-word' }}>{error}</span>
    </div>
  )

  // ============ SUCCESS ============
  if (created) {
    return (
      <div className="card card-glow" style={{ padding: '28px' }}>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <p style={{ fontSize: '44px', marginBottom: '10px' }}>🎉</p>
          <p style={{ fontSize: '18px', fontWeight: '700', marginBottom: '6px' }}>Agreement Created!</p>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            {signNow ? "You've signed it." : "You haven't signed yet — you can sign from the agreement page."}
            {' '}Now send each person their link.
          </p>
        </div>

        {created.links.map((l, i) => (
          <div key={i} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border)', marginBottom: '10px' }}>
            <p style={{ fontSize: '13px', fontWeight: '600', marginBottom: '8px' }}>{l.name}</p>
            {l.link ? (
              <>
                <input className="input" readOnly value={l.link} onFocus={e => e.target.select()}
                  style={{ fontFamily: 'monospace', fontSize: '11px', marginBottom: '8px' }} />
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button className="btn btn-primary" style={{ flex: 1, minWidth: '120px' }} onClick={() => copy(l.link, i)}>
                    {copiedIndex === i ? '✅ Copied!' : '🔗 Copy link'}
                  </button>
                  <a className="btn btn-outline" style={{ flex: 1, minWidth: '120px', textDecoration: 'none' }}
                    href={whatsapp(l.name, l.link)} target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
                </div>
              </>
            ) : (
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Added by wallet — it's already in their My Agreements.
              </p>
            )}
          </div>
        ))}

        {created.links.some(l => l.link) && (
          <div className="tx-status pending" style={{ marginBottom: '16px' }}>
            <span>🔐</span>
            <span style={{ fontSize: '12px' }}>
              Each link works like a key — whoever opens it first joins as that person. Send each link only to the right person.
            </span>
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate(`/agreement/${created.id}`)}>Open agreement</button>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => navigate('/')}>My Agreements</button>
        </div>
        <a href={`${EXPLORER_URL}/tx/${created.txHash}`} target="_blank" rel="noopener noreferrer"
          style={{ fontSize: '11px', color: 'var(--purple-bright)', display: 'block', textAlign: 'center', marginTop: '16px' }}>
          View transaction ↗
        </a>
      </div>
    )
  }

  // ============ STEPS ============
  const stepLabels = ['Type', 'Document', 'Parties', 'Review']

  return (
    <div>
      {renewId && (
        <div className="tx-status pending" style={{ marginBottom: '16px' }}>
          <span>🔁</span><span style={{ fontSize: '12px' }}>Renewing an existing agreement — details have been pre-filled.</span>
        </div>
      )}

      <div style={{ display: 'flex', gap: '6px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {stepLabels.map((label, i) => (
          <span key={label} className={`badge ${step === i + 1 ? 'badge-purple' : ''}`}
            style={{ opacity: step >= i + 1 ? 1 : 0.4, border: '1px solid var(--border)' }}>
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {/* STEP 1 — TYPE */}
      {step === 1 && (
        <div className="card">
          <p className="section-title">What type of agreement?</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '10px', marginBottom: '16px' }}>
            {AGREEMENT_TYPES.map(t => (
              <button key={t.id} onClick={() => setAgreementType(t.id)}
                style={{
                  padding: '14px', borderRadius: '12px', cursor: 'pointer', textAlign: 'left', fontSize: '13px', fontWeight: '500',
                  border: `1px solid ${agreementType === t.id ? 'var(--purple)' : 'var(--border)'}`,
                  background: agreementType === t.id ? 'var(--purple-dim)' : 'transparent',
                  color: agreementType === t.id ? 'var(--purple-bright)' : 'var(--text-muted)',
                }}>
                <div style={{ fontSize: '22px', marginBottom: '6px' }}>{t.icon}</div>{t.label}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setStep(2)} disabled={!agreementType}>Next →</button>
        </div>
      )}

      {/* STEP 2 — DOCUMENT */}
      {step === 2 && (
        <div className="card">
          <p className="section-title">Document</p>

          <label className="label">Title</label>
          <input className="input" style={{ marginBottom: '12px' }} placeholder="e.g. Rental Agreement — 2BHK Koramangala"
            value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          <p style={{ fontSize: '11px', color: 'var(--amber)', marginTop: '-6px', marginBottom: '12px' }}>
            ⚠️ Title, description and party names are public on the blockchain — keep personal details (phone, address, amounts) inside the document instead.
          </p>
          <label className="label">Description (optional)</label>
          <input className="input" style={{ marginBottom: '16px' }} placeholder="Short description"
            value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />

          <div className={`upload-area ${uploaded ? 'success' : ''}`} style={{ marginBottom: '12px' }}
            onClick={() => !uploading && document.getElementById('agreementFile').click()}>
            <input type="file" id="agreementFile" accept=".pdf,.txt,.docx" style={{ display: 'none' }} onChange={handleFileUpload} />
            {uploading ? (
              <div>
                <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  🔐 Encrypting & uploading... {uploadProgress}%
                </p>
                <div style={{ height: '6px', borderRadius: '3px', background: 'var(--border)', overflow: 'hidden' }}>
                  <div style={{ width: `${uploadProgress}%`, height: '100%', background: 'var(--purple)', transition: 'width 0.2s' }} />
                </div>
              </div>
            ) : uploaded ? (
              <div>
                <p style={{ fontSize: '14px', color: 'var(--green)', fontWeight: '600' }}>✅ {file?.name}</p>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>Encrypted — only the parties can open it</p>
              </div>
            ) : (
              <div>
                <p style={{ fontSize: '30px' }}>📄</p>
                <p style={{ fontSize: '14px', color: 'var(--text-dim)' }}>Click to upload the agreement</p>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>PDF, DOCX or TXT · max {MAX_UPLOAD_MB} MB · encrypted before upload</p>
              </div>
            )}
          </div>

          {uploaded && (
            <>
              <button className="btn btn-outline" style={{ width: '100%', marginBottom: '12px' }} onClick={handleSummarize} disabled={summarizing}>
                {summarizing ? <span className="pulse">🤖 Reading the document...</span> : '🤖 Summarize with AI'}
              </button>
              {aiSummary && (
                <div className="card card-glow" style={{ marginBottom: '12px' }}>
                  <p style={{ fontSize: '13px', color: 'var(--text-dim)', lineHeight: '1.6', marginBottom: '8px' }}>{aiSummary.summary}</p>
                  <span className={`badge ${aiSummary.risk_level === 'High' ? 'badge-red' : aiSummary.risk_level === 'Medium' ? 'badge-amber' : 'badge-green'}`}>
                    Risk: {aiSummary.risk_level}
                  </span>
                </div>
              )}
            </>
          )}

          {errorBox}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setStep(1)}>← Back</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => { setError(null); setStep(3) }}
              disabled={!uploaded || !form.title.trim()}>Next →</button>
          </div>
        </div>
      )}

      {/* STEP 3 — PARTIES */}
      {step === 3 && (
        <div className="card">
          <p className="section-title">Who signs this agreement?</p>

          <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--purple-dim)', marginBottom: '14px' }}>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>PARTY 1 · YOU</p>
            {hasBusiness ? (
              <p style={{ fontSize: '13px', fontWeight: '600', marginTop: '4px' }}>{myBusiness.name}</p>
            ) : (
              <input className="input" style={{ marginTop: '6px' }} placeholder="Your full name"
                value={form.creatorName} onChange={e => setForm(f => ({ ...f, creatorName: e.target.value }))} />
            )}
          </div>

          {parties.map((p, i) => (
            <div key={i} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border)', marginBottom: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>PARTY {i + 2}</p>
                {parties.length > 1 && (
                  <button className="btn btn-outline" style={{ padding: '2px 10px', fontSize: '11px' }} onClick={() => removeParty(i)}>Remove</button>
                )}
              </div>

              <input className="input" style={{ marginBottom: '8px' }} placeholder="Full name (e.g. Ram Kumar)"
                value={p.name} onChange={e => updateParty(i, { name: e.target.value })} />

              <div style={{ display: 'flex', gap: '6px', marginBottom: p.mode === 'wallet' ? '8px' : 0 }}>
                {[{ id: 'invite', label: '🔗 Invite link' }, { id: 'wallet', label: '👛 Wallet / business' }].map(m => (
                  <button key={m.id} onClick={() => updateParty(i, { mode: m.id })}
                    style={{
                      flex: 1, padding: '8px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px',
                      border: `1px solid ${p.mode === m.id ? 'var(--purple)' : 'var(--border)'}`,
                      background: p.mode === m.id ? 'var(--purple-dim)' : 'transparent',
                      color: p.mode === m.id ? 'var(--purple-bright)' : 'var(--text-muted)',
                    }}>{m.label}</button>
                ))}
              </div>

              {p.mode === 'wallet' && (
                <>
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                    <input className="input" style={{ flex: 1 }} placeholder="Business slug, e.g. nexatech"
                      value={p.slug} onChange={e => updateParty(i, { slug: e.target.value.toLowerCase(), found: null })} />
                    <button className="btn btn-outline" onClick={() => findBusiness(i)}>Find</button>
                  </div>
                  {p.found && <p style={{ fontSize: '11px', color: 'var(--green)', marginBottom: '6px' }}>✅ Found: {p.found.name}</p>}
                  {p.found === false && <p style={{ fontSize: '11px', color: 'var(--red)', marginBottom: '6px' }}>No business with that slug.</p>}
                  <input className="input" placeholder="or wallet address 0x..."
                    value={p.wallet} onChange={e => updateParty(i, { wallet: e.target.value, found: null })} />
                </>
              )}
            </div>
          ))}

          {parties.length < MAX_PARTIES - 1 && (
            <button className="btn btn-outline" style={{ width: '100%', marginBottom: '14px' }} onClick={addParty}>
              + Add another party ({parties.length + 1}/{MAX_PARTIES})
            </button>
          )}

          {errorBox}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setStep(2)}>← Back</button>
            <button className="btn btn-primary" style={{ flex: 2 }}
              onClick={() => { const e = partiesError(); setError(e); if (!e) setStep(4) }}>Next →</button>
          </div>
        </div>
      )}

      {/* STEP 4 — REVIEW */}
      {step === 4 && (
        <div className="card">
          <p className="section-title">Review & create</p>

          {[
            { label: 'Type', value: typeLabel(agreementType) },
            { label: 'Title', value: form.title },
            { label: 'Document', value: `${file?.name} (encrypted)` },
            { label: 'Parties', value: `${parties.length + 1} — you + ${parties.map(p => p.name).join(', ')}` },
            { label: 'Gas fee', value: 'Free — sponsored by LexChain' },
          ].map(({ label, value }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '10px' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{label}</span>
              <span style={{ fontSize: '13px', color: 'var(--text-dim)', textAlign: 'right' }}>{value}</span>
            </div>
          ))}

          <label className="label" style={{ marginTop: '6px' }}>End date</label>
          <input className="input" type="date" style={{ marginBottom: '14px' }} value={form.endDate}
            min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
            onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} />

          <label style={{
            display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', padding: '12px', borderRadius: '10px', marginBottom: '14px',
            border: `1px solid ${signNow ? 'rgba(139,92,246,0.4)' : 'var(--border)'}`,
            background: signNow ? 'var(--purple-dim)' : 'transparent',
          }}>
            <input type="checkbox" checked={signNow} onChange={e => setSignNow(e.target.checked)} style={{ marginTop: '3px', accentColor: '#8b5cf6' }} />
            <span>
              <span style={{ fontSize: '13px', fontWeight: '600', display: 'block' }}>Sign now</span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Uncheck to send it as a draft and sign later.</span>
            </span>
          </label>

          {errorBox}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setStep(3)} disabled={isPending}>← Back</button>
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={handleCreate} disabled={isPending || !ready || !form.endDate}>
              {!ready ? <span className="pulse">⏳ Preparing wallet...</span>
                : isPending ? <span className="pulse">⏳ Creating...</span>
                : signNow ? '⚡ Create & Sign' : '⚡ Create Agreement'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default CreateAgreement