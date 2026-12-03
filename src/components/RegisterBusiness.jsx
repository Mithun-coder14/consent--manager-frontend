import { useState } from 'react'
import { useReadContract } from 'wagmi'
import { encodeFunctionData } from 'viem'
import { LEXCHAIN_ADDRESS, LEXCHAIN_ABI, EXPLORER_URL } from '../contracts/config'
import { useLexWallet, publicClient } from '../useLexWallet'
import { friendlyError, formatDate } from '../lexchain'

function RegisterBusiness() {
  const { address, sendTx, ready } = useLexWallet()
  const { data: business, refetch, isLoading } = useReadContract({
    address: LEXCHAIN_ADDRESS,
    abi: LEXCHAIN_ABI,
    functionName: 'getBusiness',
    args: [address],
    query: { enabled: !!address },
  })

  const [form, setForm] = useState({ name: '', slug: '' })
  const [slugStatus, setSlugStatus] = useState(null) // 'checking' | 'free' | 'taken'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [txHash, setTxHash] = useState('')
  const [copied, setCopied] = useState(false)

  const registered = business && Number(business.registeredAt) > 0

  const checkSlug = async (slug) => {
    if (!slug) return setSlugStatus(null)
    setSlugStatus('checking')
    try {
      await publicClient.readContract({
        address: LEXCHAIN_ADDRESS, abi: LEXCHAIN_ABI, functionName: 'getBusinessBySlug', args: [slug],
      })
      setSlugStatus('taken')
    } catch {
      setSlugStatus('free')
    }
  }

  const register = async () => {
    setError(null)
    if (!form.name.trim() || !form.slug) return setError('Please fill in the name and handle.')
    if (slugStatus === 'taken') return setError('That handle is taken — try another one.')
    setBusy(true)
    try {
      const data = encodeFunctionData({
        abi: LEXCHAIN_ABI,
        functionName: 'registerBusiness',
        args: [form.name.trim(), form.slug, ''],
      })
      const { hash } = await sendTx({ to: LEXCHAIN_ADDRESS, data })
      setTxHash(hash)
      await refetch()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  if (!ready || isLoading) {
    return <div className="empty-state"><p className="pulse">Loading profile...</p></div>
  }

  if (registered) {
    return (
      <div className="card card-glow">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '12px', background: 'var(--purple-dim)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px',
          }}>🏢</div>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontWeight: '700', fontSize: '16px' }}>{business.name}</p>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Registered {formatDate(business.registeredAt)}</p>
          </div>
          <span className="badge badge-green" style={{ marginLeft: 'auto' }}>✓ Verified on-chain</span>
        </div>

        <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginBottom: '8px' }}>
          Others can add you to an agreement by searching for:
        </p>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
          <input className="input" readOnly value={business.slug} style={{ fontFamily: 'monospace' }} />
          <button className="btn btn-outline" onClick={() => {
            navigator.clipboard.writeText(business.slug); setCopied(true); setTimeout(() => setCopied(false), 1500)
          }}>{copied ? 'Copied!' : 'Copy'}</button>
        </div>

        <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          Agreements you create will show <strong>{business.name}</strong> as the party name.
        </p>
        {txHash && (
          <a href={`${EXPLORER_URL}/tx/${txHash}`} target="_blank" rel="noopener noreferrer"
            style={{ fontSize: '11px', color: 'var(--purple-bright)', display: 'block', marginTop: '10px' }}>
            View registration transaction ↗
          </a>
        )}
      </div>
    )
  }

  return (
    <div className="card">
      <p className="section-title">Register your business</p>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '16px' }}>
        Optional. Once registered, people can add you to agreements by name instead of a wallet address,
        and your business name appears on every agreement you create.
      </p>

      <label className="label">Business name</label>
      <input className="input" style={{ marginBottom: '12px' }} placeholder="e.g. NexaTech Solutions"
        value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />

      <label className="label">Short handle</label>
      <input className="input" placeholder="e.g. nexatech" value={form.slug}
        onChange={e => {
          const slug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
          setForm(f => ({ ...f, slug }))
          setSlugStatus(null)
        }}
        onBlur={() => checkSlug(form.slug)} />
      <p style={{
        fontSize: '11px', marginTop: '6px', marginBottom: '16px',
        color: slugStatus === 'taken' ? 'var(--red)' : slugStatus === 'free' ? 'var(--green)' : 'var(--text-muted)',
      }}>
        {slugStatus === 'checking' ? 'Checking...'
          : slugStatus === 'taken' ? '✗ Already taken'
          : slugStatus === 'free' ? '✓ Available'
          : 'Lowercase letters, numbers and hyphens'}
      </p>

      <div className="tx-status pending" style={{ marginBottom: '12px' }}>
        <span>ℹ️</span>
        <span style={{ fontSize: '12px' }}>Your business name and handle are stored publicly on the blockchain and can't be changed later.</span>
      </div>

      {error && (
        <div className="tx-status error" style={{ marginBottom: '12px' }}>
          <span>❌</span><span style={{ fontSize: '12px' }}>{error}</span>
        </div>
      )}

      <button className="btn btn-primary" style={{ width: '100%' }} onClick={register} disabled={busy || slugStatus === 'taken'}>
        {busy ? <span className="pulse">⏳ Registering...</span> : '⚡ Register — free'}
      </button>
    </div>
  )
}

export default RegisterBusiness