import { useEffect, useState } from 'react'
import { getAccessToken, usePrivy } from '@privy-io/react-auth'
import Icon from './Icon'

async function callEsign(body, { raw = false } = {}) {
  const token = await getAccessToken()
  const response = await fetch('/api/esign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || 'eSign request failed.')
  }
  return raw ? response.blob() : response.json()
}

// Aadhaar eSign adds a signature recognised under India's IT Act on top of the blockchain record.
// Renders nothing until an eSign provider is configured on the server.
export default function EsignPanel({ agreementId, status }) {
  const { user } = usePrivy()
  const [state, setState] = useState({ loading: true, enabled: false, request: null })
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    callEsign({ action: 'status', agreementId })
      .then(r => !cancelled && setState({ loading: false, enabled: r.enabled, request: r.request || null }))
      .catch(() => !cancelled && setState({ loading: false, enabled: false, request: null }))
    return () => { cancelled = true }
  }, [agreementId])

  if (state.loading || !state.enabled || status > 2) return null

  const run = async (body) => {
    setBusy(true)
    setError(null)
    try {
      const r = await callEsign({ ...body, agreementId })
      setState(s => ({ ...s, request: r.request }))
      setForm(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const download = async () => {
    setBusy(true)
    try {
      const blob = await callEsign({ action: 'download', agreementId }, { raw: true })
      const url = URL.createObjectURL(blob)
      const a = Object.assign(document.createElement('a'), { href: url, download: 'agreement-esigned.pdf' })
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const request = state.request
  const myIdentifier = user?.email?.address || user?.google?.email || ''

  return (
    <div className="card">
      <div className="row-between" style={{ marginBottom: 8 }}>
        <p className="section-title" style={{ marginBottom: 0 }}>Aadhaar eSign</p>
        {request && (
          <span className={`badge ${request.state === 'completed' ? 'badge-green' : request.state === 'pending' ? 'badge-amber' : 'badge-red'}`}>
            {request.state === 'completed' ? 'eSigned' : request.state === 'pending' ? 'In progress' : 'Not completed'}
          </span>
        )}
      </div>
      <p className="small muted" style={{ marginBottom: 14 }}>
        Adds a signature recognised under India's IT Act. Each person verifies with an OTP sent to the mobile linked to their Aadhaar.
      </p>

      {request?.state === 'pending' && (
        <>
          <p className="small">Signing links have been sent. Signed so far: {request.signed.length ? request.signed.join(', ') : 'nobody yet'}.</p>
          <button className="btn btn-outline btn-sm" style={{ marginTop: 10 }} disabled={busy} onClick={() => run({ action: 'refresh' })}>
            {busy ? <span className="spinner" /> : 'Check progress'}
          </button>
        </>
      )}

      {request?.state === 'completed' && request.hasSignedCopy && (
        <button className="btn btn-primary" disabled={busy} onClick={download}>
          <Icon name="file" size={16} /> Download eSigned PDF
        </button>
      )}

      {(!request || ['failed', 'expired'].includes(request.state)) && !form && (
        <button className="btn btn-outline" onClick={() => setForm([
          { name: '', identifier: myIdentifier },
          { name: '', identifier: '' },
        ])}>
          <Icon name="pen" size={16} /> Start Aadhaar eSign
        </button>
      )}

      {form && (
        <>
          {form.map((s, i) => (
            <div key={i} className="grid-2">
              <div className="field">
                <label className="label">{i === 0 ? 'Your name (as on Aadhaar)' : 'Their name (as on Aadhaar)'}</label>
                <input className="input" value={s.name}
                  onChange={e => setForm(f => f.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
              </div>
              <div className="field">
                <label className="label">{i === 0 ? 'Your email or mobile' : 'Their email or mobile'}</label>
                <input className="input" value={s.identifier} placeholder="name@email.com or 98xxxxxxxx"
                  onChange={e => setForm(f => f.map((x, j) => j === i ? { ...x, identifier: e.target.value } : x))} />
              </div>
            </div>
          ))}
          <div className="row" style={{ gap: 10 }}>
            <button className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy} onClick={() => run({ action: 'start', signers: form })}>
              {busy ? <><span className="spinner" /> Sending…</> : 'Send signing links'}
            </button>
          </div>
        </>
      )}

      {error && <div className="notice error"><Icon name="alert" size={17} /><span>{error}</span></div>}
    </div>
  )
}
