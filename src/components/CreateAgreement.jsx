import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useReadContract } from 'wagmi'
import { encodeFunctionData, parseEventLogs, zeroAddress } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { AGREEMENT_REGISTRY_ADDRESS, AGREEMENT_REGISTRY_ABI } from '../contracts/config'
import { uploadDocument, generateContentHash, MAX_DOCUMENT_BYTES } from '../pinata'
import { summarizeTandC } from '../groq'
import { useLexWallet, publicClient } from '../useLexWallet'
import { AGREEMENT_TYPES, typeInfo } from '../agreementTypes'
import { TEMPLATES, emptyValues, validateValues } from '../templates'
import Icon from './Icon'
import AiSummary from './AiSummary'
import { emailEnabled, emailInvite } from '../notify'

const ZERO_BYTES32 = '0x0000000000000000000000000000000000000000000000000000000000000000'
const STEP_LABELS = ['Type', 'Document', 'Other person', 'Review']

// Which template field holds each party's name: [first party, second party]
const TEMPLATE_PARTIES = {
  'freelance-service': [['clientName', 'Client'], ['freelancerName', 'Freelancer']],
  'mutual-nda': [['partyAName', 'First party'], ['partyBName', 'Second party']],
  'personal-loan': [['lenderName', 'Lender'], ['borrowerName', 'Borrower']],
  'pg-stay': [['ownerName', 'Owner'], ['residentName', 'Resident']],
}

const tomorrowISO = () => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const fileSlug = (s) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'agreement'

function Stepper({ step }) {
  return (
    <div className="stepper">
      {STEP_LABELS.map((label, i) => (
        <div key={label} className={`step ${i + 1 < step ? 'done' : ''} ${i + 1 === step ? 'current' : ''}`}>
          <div className="step-bar" />
          <div className="step-label">{label}</div>
        </div>
      ))}
    </div>
  )
}

function Field({ field, value, onChange }) {
  const common = {
    className: 'input', value, placeholder: field.placeholder,
    onChange: e => onChange(e.target.value),
  }
  return (
    <div className="field">
      <label className="label">{field.label}</label>
      {field.type === 'textarea' ? <textarea rows={3} {...common} />
        : field.type === 'select' ? (
          <select {...common}>
            {field.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        )
        : <input type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
            min={field.type === 'number' ? 0 : undefined} max={field.max} {...common} />}
    </div>
  )
}

function CreateAgreement() {
  const navigate = useNavigate()
  const { address, sendTx, ready } = useLexWallet()
  const [minDate] = useState(tomorrowISO)
  const [step, setStep] = useState(1)
  const [agreementType, setAgreementType] = useState('')

  // Document
  const [docMode, setDocMode] = useState('template') // 'template' | 'upload'
  const [templateValues, setTemplateValues] = useState({})
  const [myRole, setMyRole] = useState(1) // index into TEMPLATE_PARTIES
  const [templateError, setTemplateError] = useState(null)
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadedCID, setUploadedCID] = useState('')
  const [uploadedHash, setUploadedHash] = useState('')
  const [summarizing, setSummarizing] = useState(false)
  const [aiSummary, setAiSummary] = useState(null)

  // Agreement details
  const [form, setForm] = useState({ title: '', description: '', partyBAddress: '', partyBName: '', endDate: '' })
  const [partyMode, setPartyMode] = useState('invite') // 'invite' | 'wallet'
  const [signNow, setSignNow] = useState(true)

  const [searchSlug, setSearchSlug] = useState('')
  const [foundBusiness, setFoundBusiness] = useState(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(null)

  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState(null)
  const [created, setCreated] = useState(null) // { id, link, isInvite, txHash }
  const [linkCopied, setLinkCopied] = useState(false)
  const [canEmail, setCanEmail] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [emailState, setEmailState] = useState({ sending: false, sent: false, error: null })

  useEffect(() => {
    let active = true
    emailEnabled().then(on => active && setCanEmail(on))
    return () => { active = false }
  }, [])

  const sendInviteEmail = async () => {
    setEmailState({ sending: true, sent: false, error: null })
    try {
      await emailInvite(created.id, inviteEmail.trim(), created.link)
      setEmailState({ sending: false, sent: true, error: null })
    } catch (err) {
      setEmailState({ sending: false, sent: false, error: err.message })
    }
  }

  const template = TEMPLATES.find(t => t.agreementType === agreementType)
  const usingTemplate = !!template && docMode === 'template'
  const documentReady = !!uploadedCID && !!uploadedHash

  const { refetch: searchBusiness } = useReadContract({
    address: AGREEMENT_REGISTRY_ADDRESS,
    abi: AGREEMENT_REGISTRY_ABI,
    functionName: 'getBusinessBySlug',
    args: [searchSlug],
    query: { enabled: false },
  })

  const chooseType = (id) => {
    setAgreementType(id)
    const t = TEMPLATES.find(x => x.agreementType === id)
    setDocMode(t ? 'template' : 'upload')
    setTemplateValues(t ? emptyValues(t) : {})
    resetDocument()
  }

  const resetDocument = () => {
    setFile(null)
    setUploadedCID('')
    setUploadedHash('')
    setAiSummary(null)
  }

  // Hash the original file, then send it to the server, which encrypts it before storing on IPFS
  const storeDocument = async (selected) => {
    setUploading(true)
    setAiSummary(null)
    setError(null)
    try {
      setFile(selected)
      setUploadedHash(await generateContentHash(selected))
      const { cid } = await uploadDocument(selected)
      setUploadedCID(cid)
      return true
    } catch (err) {
      resetDocument()
      setError(err.message)
      return false
    } finally {
      setUploading(false)
    }
  }

  const handleFileUpload = async (e) => {
    const selected = e.target.files[0]
    e.target.value = ''
    if (!selected) return
    if (selected.size > MAX_DOCUMENT_BYTES) {
      setError('This file is larger than 4 MB. Please compress the PDF and try again.')
      return
    }
    if (await storeDocument(selected) && !form.title) {
      setForm(f => ({ ...f, title: selected.name.replace(/\.[^.]+$/, '') }))
    }
  }

  const handleGenerate = async () => {
    setTemplateError(null)
    const problem = validateValues(template, templateValues)
    if (problem) { setTemplateError(problem); return }

    const parties = TEMPLATE_PARTIES[template.id]
    const otherName = templateValues[parties[myRole === 0 ? 1 : 0][0]]
    const title = template.title(templateValues)
    const { makeAgreementPdf } = await import('../makePdf')
    const pdf = await makeAgreementPdf(template.build(templateValues), `${fileSlug(title)}.pdf`)

    if (await storeDocument(pdf)) {
      setForm(f => ({
        ...f,
        title,
        partyBName: otherName,
        endDate: template.endDate(templateValues) || f.endDate,
      }))
    }
  }

  const handleSummarize = async () => {
    if (!file) return
    setSummarizing(true)
    try {
      const text = await (await import('../extractText')).extractText(await file.arrayBuffer())
      setAiSummary(await summarizeTandC(text))
    } catch (err) {
      setError('AI summary failed: ' + err.message)
    } finally {
      setSummarizing(false)
    }
  }

  const previewFile = () => {
    if (!file) return
    const url = URL.createObjectURL(file)
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const handleSearchBusiness = async () => {
    if (!searchSlug) return
    setSearching(true)
    setFoundBusiness(null)
    setSearchError(null)
    try {
      const result = await searchBusiness()
      if (result.data && result.data.wallet !== zeroAddress) {
        setFoundBusiness(result.data)
        setForm(f => ({ ...f, partyBAddress: result.data.wallet, partyBName: result.data.name }))
      } else {
        setSearchError('No business found with that name.')
      }
    } catch {
      setSearchError('No business found with that name.')
    }
    setSearching(false)
  }

  const handleCreate = async () => {
    setError(null)

    if (!form.title || !uploadedCID || !form.endDate) {
      setError('Please complete all the steps first.')
      return
    }
    if (partyMode === 'invite' && !form.partyBName.trim()) {
      setError("Please enter the other person's name.")
      return
    }
    if (partyMode === 'wallet') {
      if (!/^0x[0-9a-fA-F]{40}$/.test(form.partyBAddress.trim())) {
        setError('That wallet address does not look right.')
        return
      }
      if (address && address.toLowerCase() === form.partyBAddress.trim().toLowerCase()) {
        setError("The other person can't be you.")
        return
      }
    }
    const endDateTimestamp = Math.floor(new Date(`${form.endDate}T23:59:59`).getTime() / 1000)
    if (endDateTimestamp <= Math.floor(Date.now() / 1000)) {
      setError('The end date must be in the future.')
      return
    }

    setIsPending(true)
    try {
      let inviteKey = null
      let inviteSigner = zeroAddress
      let partyB = zeroAddress

      if (partyMode === 'invite') {
        inviteKey = generatePrivateKey()
        inviteSigner = privateKeyToAccount(inviteKey).address
      } else {
        partyB = form.partyBAddress.trim()
      }

      const data = encodeFunctionData({
        abi: AGREEMENT_REGISTRY_ABI,
        functionName: 'createAgreement',
        args: [
          agreementType, form.title, form.description, uploadedCID, uploadedHash,
          partyB, form.partyBName, BigInt(endDateTimestamp), ZERO_BYTES32, inviteSigner, signNow,
        ],
      })

      const hash = await sendTx({ to: AGREEMENT_REGISTRY_ADDRESS, data })

      const receipt = await publicClient.getTransactionReceipt({ hash })
      const events = parseEventLogs({ abi: AGREEMENT_REGISTRY_ABI, eventName: 'AgreementCreated', logs: receipt.logs })
      const id = events[0]?.args?.id
      if (!id) throw new Error('The agreement was created, but its ID could not be read. Check Your agreements.')

      const baseLink = `${window.location.origin}/agreement/${id}`
      const link = inviteKey ? `${baseLink}#invite=${inviteKey}` : baseLink
      if (inviteKey) {
        try { localStorage.setItem(`lexchain-invite-${id}`, inviteKey) } catch { /* storage unavailable */ }
      }

      setCreated({ id, link, isInvite: !!inviteKey, txHash: hash })
    } catch (err) {
      console.error('Create error:', err)
      setError(err.shortMessage || err.message)
    } finally {
      setIsPending(false)
    }
  }

  const copyLink = () => {
    navigator.clipboard.writeText(created.link)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2000)
  }

  const errorBox = error && (
    <div className="notice error" style={{ marginBottom: 14 }}><Icon name="alert" size={17} /><span>{error}</span></div>
  )

  // ============ SUCCESS ============
  if (created) {
    const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Hi ${form.partyBName}, please review and sign "${form.title}" on Smarantic: ${created.link}`)}`
    return (
      <div className="card" style={{ padding: 30 }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div className="empty-state" style={{ padding: 0 }}><div className="icon"><Icon name="checkCircle" size={28} /></div></div>
          <h1 className="page-title" style={{ fontSize: 26 }}>Agreement created</h1>
          <p className="muted" style={{ marginTop: 6 }}>
            {signNow ? 'You have signed it. ' : "You haven't signed yet — you can sign from the agreement page. "}
            {created.isInvite ? `Now send the link to ${form.partyBName}.` : 'The other party will see it in their agreements.'}
          </p>
        </div>

        <label className="label">{created.isInvite ? `Invite link for ${form.partyBName}` : 'Agreement link'}</label>
        <input className="input mono" readOnly value={created.link} onFocus={e => e.target.select()} style={{ fontSize: 12, marginBottom: 10 }} />

        <div className="grid-2" style={{ gap: 10, marginBottom: 12 }}>
          <button className="btn btn-primary" onClick={copyLink}>
            <Icon name={linkCopied ? 'check' : 'copy'} size={16} /> {linkCopied ? 'Copied' : 'Copy link'}
          </button>
          <a className="btn btn-outline" href={whatsapp} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={16} /> Send on WhatsApp
          </a>
        </div>

        {created.isInvite && canEmail && (
          <div className="field">
            <label className="label">Or email it to {form.partyBName}</label>
            <div className="row" style={{ gap: 8 }}>
              <input className="input" type="email" placeholder="their@email.com" value={inviteEmail}
                onChange={e => { setInviteEmail(e.target.value); setEmailState({ sending: false, sent: false, error: null }) }} />
              <button className="btn btn-outline" onClick={sendInviteEmail} disabled={!inviteEmail.trim() || emailState.sending || emailState.sent}>
                {emailState.sending ? <span className="spinner" /> : emailState.sent ? <><Icon name="check" size={15} /> Sent</> : 'Send'}
              </button>
            </div>
            {emailState.error && <div className="notice error"><Icon name="alert" size={17} /><span>{emailState.error}</span></div>}
          </div>
        )}

        {created.isInvite && (
          <div className="notice info" style={{ marginBottom: 18 }}>
            <Icon name="lock" size={17} />
            <span>This link works like a key: whoever opens it first can read and sign as {form.partyBName}. Send it only to them.</span>
          </div>
        )}

        <div className="grid-2" style={{ gap: 10 }}>
          <button className="btn btn-outline" onClick={() => navigate(`/agreement/${created.id}`)}>Open agreement</button>
          <button className="btn btn-ghost" onClick={() => navigate('/')}>Back to your agreements</button>
        </div>

        <a href={`https://basescan.org/tx/${created.txHash}`} target="_blank" rel="noopener noreferrer"
          className="tiny" style={{ display: 'block', textAlign: 'center', marginTop: 18 }}>
          View the blockchain record <Icon name="external" size={12} />
        </a>
      </div>
    )
  }

  // ============ STEPS ============
  return (
    <div>
      <h1 className="page-title" style={{ marginBottom: 18 }}>New agreement</h1>
      <Stepper step={step} />

      {step === 1 && (
        <div className="card">
          <p className="section-title">What kind of agreement?</p>
          <div className="choice-grid" style={{ marginBottom: 18 }}>
            {AGREEMENT_TYPES.map(type => {
              const hasTemplate = TEMPLATES.some(t => t.agreementType === type.id)
              return (
                <button key={type.id} className={`choice ${agreementType === type.id ? 'selected' : ''}`}
                  onClick={() => chooseType(type.id)}>
                  <div className="type-tile" style={{ width: 36, height: 36 }}><Icon name={type.icon} size={17} /></div>
                  <div>
                    <div className="choice-title">{type.label}</div>
                    <div className="choice-sub">{hasTemplate ? 'Ready-made template' : type.hint}</div>
                  </div>
                </button>
              )
            })}
          </div>
          <button className="btn btn-primary btn-block" onClick={() => setStep(2)} disabled={!agreementType}>
            Continue <Icon name="arrowRight" size={16} />
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <p className="section-title">{typeInfo(agreementType).label}</p>

          {template && (
            <div className="segmented" role="tablist">
              <button className={`segment ${docMode === 'template' ? 'active' : ''}`}
                onClick={() => { setDocMode('template'); resetDocument() }}>Fill in a template</button>
              <button className={`segment ${docMode === 'upload' ? 'active' : ''}`}
                onClick={() => { setDocMode('upload'); resetDocument() }}>Upload my own file</button>
            </div>
          )}

          {usingTemplate && !documentReady && (
            <>
              <p className="small muted" style={{ marginBottom: 16 }}>{template.tagline}</p>

              <div className="field">
                <label className="label">You are the</label>
                <div className="segmented" style={{ marginBottom: 0 }}>
                  {TEMPLATE_PARTIES[template.id].map(([, role], i) => (
                    <button key={role} className={`segment ${myRole === i ? 'active' : ''}`} onClick={() => setMyRole(i)}>
                      {role}
                    </button>
                  ))}
                </div>
              </div>

              {template.fields
                .filter(f => !(f.key === 'instalment' && templateValues.repayment !== 'monthly'))
                .map(f => (
                  <Field key={f.key} field={f} value={templateValues[f.key] ?? ''}
                    onChange={v => setTemplateValues(vals => ({ ...vals, [f.key]: v }))} />
                ))}

              {template.note && (
                <div className="notice neutral" style={{ marginBottom: 14 }}><Icon name="info" size={17} /><span>{template.note}</span></div>
              )}
              {templateError && (
                <div className="notice error" style={{ marginBottom: 14 }}><Icon name="alert" size={17} /><span>{templateError}</span></div>
              )}
              {errorBox}

              <button className="btn btn-primary btn-block" onClick={handleGenerate} disabled={uploading}>
                {uploading ? <><span className="spinner" /> Creating and encrypting the document…</> : <><Icon name="file" size={16} /> Create the document</>}
              </button>
              <p className="hint" style={{ textAlign: 'center' }}>A template is a starting point, not legal advice. Read it before you sign.</p>
            </>
          )}

          {!usingTemplate && !documentReady && (
            <>
              <div className="upload-area" onClick={() => !uploading && document.getElementById('agreementFile').click()}>
                <input type="file" accept=".pdf,.txt,.docx" onChange={handleFileUpload} style={{ display: 'none' }} id="agreementFile" />
                {uploading ? (
                  <p className="muted"><span className="spinner" /> Encrypting and uploading…</p>
                ) : (
                  <>
                    <div className="row" style={{ justifyContent: 'center', color: 'var(--accent)', marginBottom: 8 }}><Icon name="upload" size={26} /></div>
                    <p style={{ fontWeight: 600 }}>Choose a file</p>
                    <p className="small muted" style={{ marginTop: 4 }}>PDF, Word (.docx) or text · up to 4 MB</p>
                  </>
                )}
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                <Icon name="lock" size={12} /> The file is encrypted before it is stored. Only you and the other person can open it.
              </p>
              {errorBox}
            </>
          )}

          {documentReady && (
            <>
              <div className="notice success" style={{ marginTop: 0, marginBottom: 16 }}>
                <Icon name="checkCircle" size={18} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{file?.name}</div>
                  <div className="tiny">Encrypted and stored. Its fingerprint will be recorded when you create the agreement.</div>
                </div>
              </div>

              <div className="row" style={{ gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                <button className="btn btn-outline btn-sm" onClick={previewFile}><Icon name="eye" size={15} /> Preview</button>
                <button className="btn btn-outline btn-sm" onClick={handleSummarize} disabled={summarizing}>
                  {summarizing ? <><span className="spinner" /> Reading…</> : <><Icon name="sparkle" size={15} /> Explain in plain English</>}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={resetDocument}>
                  {usingTemplate ? 'Edit details' : 'Use a different file'}
                </button>
              </div>

              <AiSummary summary={aiSummary} />

              <div className="field">
                <label className="label">Title</label>
                <input className="input" value={form.title} placeholder="e.g. Website redesign for Bright Pixel"
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Short note (optional)</label>
                <input className="input" value={form.description} placeholder="Anything the other person should know"
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
                <p className="hint">The title and note are saved publicly on the blockchain, so keep personal details out of them.</p>
              </div>
              {errorBox}
            </>
          )}

          <div className="row" style={{ gap: 10, marginTop: 8 }}>
            <button className="btn btn-outline" onClick={() => setStep(1)} disabled={uploading}><Icon name="arrowLeft" size={16} /> Back</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => { setError(null); setStep(3) }}
              disabled={!documentReady || !form.title.trim()}>
              Continue <Icon name="arrowRight" size={16} />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <p className="section-title">Who signs with you?</p>

          <div className="segmented">
            <button className={`segment ${partyMode === 'invite' ? 'active' : ''}`} onClick={() => setPartyMode('invite')}>Send a link</button>
            <button className={`segment ${partyMode === 'wallet' ? 'active' : ''}`} onClick={() => setPartyMode('wallet')}>Registered business</button>
          </div>

          {partyMode === 'invite' ? (
            <div className="field">
              <label className="label">Their name</label>
              <input className="input" placeholder="e.g. Ram Kumar" value={form.partyBName}
                onChange={e => setForm(f => ({ ...f, partyBName: e.target.value }))} />
              <p className="hint">You'll get a link to send on WhatsApp or email. They sign in with Google or email — no crypto needed.</p>
            </div>
          ) : (
            <>
              <div className="field">
                <label className="label">Find a business on Smarantic</label>
                <div className="row" style={{ gap: 8 }}>
                  <input className="input" placeholder="Business ID, e.g. nexatech" value={searchSlug}
                    onChange={e => setSearchSlug(e.target.value.toLowerCase())}
                    onKeyDown={e => e.key === 'Enter' && handleSearchBusiness()} />
                  <button className="btn btn-outline" onClick={handleSearchBusiness} disabled={searching || !searchSlug}>
                    {searching ? <span className="spinner" /> : 'Find'}
                  </button>
                </div>
                {foundBusiness && <div className="notice success"><Icon name="checkCircle" size={17} /><span>Found {foundBusiness.name}</span></div>}
                {searchError && <div className="notice error"><Icon name="alert" size={17} /><span>{searchError}</span></div>}
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="label">Name</label>
                  <input className="input" placeholder="e.g. NexaTech Solutions" value={form.partyBName}
                    onChange={e => setForm(f => ({ ...f, partyBName: e.target.value }))} />
                </div>
                <div className="field">
                  <label className="label">Account address</label>
                  <input className="input mono" placeholder="0x…" value={form.partyBAddress}
                    onChange={e => setForm(f => ({ ...f, partyBAddress: e.target.value }))} />
                </div>
              </div>
            </>
          )}

          <div className="field">
            <label className="label">Agreement ends on</label>
            <input className="input" type="date" value={form.endDate} min={minDate}
              onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} />
            {usingTemplate && form.endDate && <p className="hint">Suggested from the template — change it if you need to.</p>}
          </div>

          <div className="row" style={{ gap: 10 }}>
            <button className="btn btn-outline" onClick={() => setStep(2)}><Icon name="arrowLeft" size={16} /> Back</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setStep(4)}
              disabled={!form.endDate || (partyMode === 'invite' ? !form.partyBName.trim() : !form.partyBAddress.trim())}>
              Continue <Icon name="arrowRight" size={16} />
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="card">
          <p className="section-title">Check and create</p>
          <dl style={{ marginBottom: 18 }}>
            {[
              ['Agreement', form.title],
              ['Type', typeInfo(agreementType).label],
              ['Document', `${file?.name} · encrypted`],
              ['Signing with', form.partyBName || form.partyBAddress],
              ['How they join', partyMode === 'invite' ? 'Link you send them' : 'Their Smarantic account'],
              ['Ends on', form.endDate && new Date(`${form.endDate}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })],
              ['Cost', 'Free'],
            ].map(([k, v]) => (
              <div key={k} className="kv"><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>

          <label className={`check-row ${signNow ? 'on' : ''}`} style={{ marginBottom: 16 }}>
            <input type="checkbox" checked={signNow} onChange={e => setSignNow(e.target.checked)} />
            <span>
              <span style={{ fontWeight: 600, display: 'block' }}>Sign it now</span>
              <span className="small muted">Untick to send it for review first. You can sign later from the agreement page.</span>
            </span>
          </label>

          {errorBox}

          <div className="row" style={{ gap: 10 }}>
            <button className="btn btn-outline" onClick={() => setStep(3)} disabled={isPending}><Icon name="arrowLeft" size={16} /> Back</button>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleCreate} disabled={isPending || !ready}>
              {!ready ? <><span className="spinner" /> Setting up your account…</>
                : isPending ? <><span className="spinner" /> Recording on the blockchain…</>
                : signNow ? <><Icon name="pen" size={16} /> Create and sign</> : 'Create agreement'}
            </button>
          </div>
          <p className="hint" style={{ textAlign: 'center' }}>Network fees are covered by Smarantic.</p>
        </div>
      )}
    </div>
  )
}

export default CreateAgreement
