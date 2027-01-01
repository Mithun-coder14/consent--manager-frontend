import { useState } from 'react'
import { encodeFunctionData } from 'viem'
import { AGREEMENT_REGISTRY_ADDRESS, AGREEMENT_REGISTRY_ABI } from '../contracts/config'
import { useLexWallet } from '../useLexWallet'
import Icon from './Icon'

function RegisterBusiness() {
  const { address, sendTx, ready } = useLexWallet()
  const [form, setForm] = useState({ name: '', slug: '', logo: '' })
  const [isPending, setIsPending] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [txHash, setTxHash] = useState('')
  const [error, setError] = useState(null)

  const handleSlugChange = (e) => {
    const val = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
    setForm(f => ({ ...f, slug: val }))
  }

  const handleRegister = async () => {
    setError(null)
    if (!form.name || !form.slug) {
      setError('Please fill in name and slug')
      return
    }

    setIsPending(true)
    try {
      const data = encodeFunctionData({
        abi: AGREEMENT_REGISTRY_ABI,
        functionName: 'registerBusiness',
        args: [form.name, form.slug, form.logo || ''],
      })
      const hash = await sendTx({ to: AGREEMENT_REGISTRY_ADDRESS, data })
      setTxHash(hash)
      setIsSuccess(true)
    } catch (err) {
      console.error('Register error:', err)
      setError(err.shortMessage || err.message)
    } finally {
      setIsPending(false)
    }
  }

  if (isSuccess) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '36px' }}>
        <div className="empty-state" style={{ padding: 0 }}><div className="icon"><Icon name="checkCircle" size={28} /></div></div>
        <h1 className="page-title" style={{ fontSize: 24, marginBottom: 8 }}>Business registered</h1>
        <p className="muted" style={{ marginBottom: 12 }}>
          People can now find you on Smarantic as <strong>{form.slug}</strong>.
        </p>
        <a
          href={`https://basescan.org/tx/${txHash}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontSize: '12px', color: 'var(--purple-bright)' }}
        >
          View the blockchain record <Icon name="external" size={12} />
        </a>
      </div>
    )
  }

  return (
    <div>
      <h1 className="page-title">Business profile</h1>
      <p className="page-sub" style={{ marginBottom: 20 }}>
        Register once so customers and partners can find you by name and send you agreements directly.
      </p>
    <div className="card">

      <div className="field">
        <label className="label">Business name</label>
        <input
          className="input"
          placeholder="e.g. NexaTech Solutions"
          value={form.name}
          onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
        />
      </div>

      <div className="field">
        <label className="label">Business ID</label>
        <input
          className="input"
          placeholder="e.g. nexatech2"
          value={form.slug}
          onChange={handleSlugChange}
        />
        <p className="hint">Lowercase letters, numbers and hyphens. People type this to find you.</p>
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 12 }}>
          <Icon name="alert" size={17} />
          <span style={{ overflowWrap: 'anywhere' }}>{error}</span>
        </div>
      )}

      <button
        className="btn btn-primary"
        style={{ width: '100%' }}
        onClick={handleRegister}
        disabled={isPending || !ready}
      >
        {!ready
          ? <><span className="spinner" /> Setting up your account…</>
          : isPending
            ? <><span className="spinner" /> Registering…</>
            : 'Register business — free'}
      </button>

      {address && (
        <p className="tiny muted mono" style={{ marginTop: 12, textAlign: 'center', overflowWrap: 'anywhere' }}>
          Account address: {address}
        </p>
      )}
    </div>
    </div>
  )
}

export default RegisterBusiness